import { AnnotationMode, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist';
export type Zone = { x: number; y: number; w: number; h: number };
export type Correction = {
  zone: Zone;
  mode: string;
  color: string;
  match: boolean;
  ink: string;
  tolerance: number;
};

export function parsePages(input: string, count: number) {
  const selected = new Set<number>();
  for (const token of input.split(',')) {
    const parts = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token.trim());
    if (!parts) throw Error('Indiquez les pages, par exemple 1, 3-5.');
    const first = Number(parts[1]),
      last = Number(parts[2] ?? first);
    if (first < 1 || last > count || last < first) throw Error('Vérifiez les numéros de pages.');
    if (last - first >= 150) throw Error('Maximum de 150 pages par export.');
    for (let n = first; n <= last; n++) selected.add(n);
    if (selected.size > 150) throw Error('Maximum de 150 pages par export.');
  }
  return [...selected].sort((a, b) => a - b);
}

export async function renderPage(p: PDFPageProxy) {
  const unit = p.getViewport({ scale: 1 });
  const viewport = p.getViewport({ scale: Math.min(2.5, 2800 / Math.max(unit.width, unit.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await p.render({ canvas, viewport, background: 'white', annotationMode: AnnotationMode.DISABLE }).promise;
    return { canvas, viewport };
  } finally {
    p.cleanup();
  }
}
type View = Awaited<ReturnType<typeof renderPage>>;
function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
export function makePatch(view: View, options: Correction) {
  const { zone, mode, color, match, ink, tolerance } = options;
  const { canvas, viewport } = view;
  const x = Math.floor(zone.x * viewport.width),
    y = Math.floor(zone.y * viewport.height);
  const w = Math.min(canvas.width, Math.ceil((zone.x + zone.w) * viewport.width)) - x;
  const h = Math.min(canvas.height, Math.ceil((zone.y + zone.h) * viewport.height)) - y;
  const patch = document.createElement('canvas');
  patch.width = w;
  patch.height = h;
  const ctx = patch.getContext('2d')!;
  if (!match && mode === 'solid') {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    return { patch, x, y, w, h };
  }
  const left = x > 0 ? 1 : 0,
    top = y > 0 ? 1 : 0,
    right = x + w < canvas.width ? 1 : 0,
    bottom = y + h < canvas.height ? 1 : 0;
  if (mode === 'mix' && !(left || right || top || bottom))
    throw Error('Laissez au moins un bord libre pour interpoler les couleurs.');
  const stride = w + left + right;
  const data = canvas.getContext('2d')!.getImageData(x - left, y - top, stride, h + top + bottom).data;
  const result = ctx.createImageData(w, h);
  const target = rgb(ink),
    fill = rgb(color);
  // Sample the nearest available pixel beyond each edge. Weight by inverse distance.
  for (let j = 0; j < h; j++) {
    const row = (j + top) * stride;
    const A = top / (j + 1),
      B = bottom / (h - j);
    for (let i = 0; i < w; i++) {
      const column = i + left,
        offset = (row + column) * 4,
        dst = (j * w + i) * 4;
      if (
        match &&
        Math.max(
          Math.abs(data[offset] - target[0]),
          Math.abs(data[offset + 1] - target[1]),
          Math.abs(data[offset + 2] - target[2]),
        ) > tolerance
      )
        continue;
      const C = left / (i + 1),
        D = right / (w - i);
      for (let k = 0; k < 3; k++) {
        result.data[dst + k] =
          mode === 'solid'
            ? fill[k]
            : (A * data[column * 4 + k] +
                B * data[((h + top + bottom - 1) * stride + column) * 4 + k] +
                C * data[row * 4 + k] +
                D * data[(row + stride - 1) * 4 + k]) /
              (A + B + C + D);
      }
      result.data[dst + 3] = 255;
    }
  }
  ctx.putImageData(result, 0, 0);
  return { patch, x, y, w, h };
}

export async function restore(
  doc: PDFDocumentProxy,
  pages: number[],
  options: Correction,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const { PDFDocument, PDFDict, PDFName, degrees } = await import('pdf-lib');
  const output = await PDFDocument.load(await doc.getData(), { updateMetadata: false });
  if (
    output.context
      .enumerateIndirectObjects()
      .some(([, o]) => o instanceof PDFDict && o.has(PDFName.of('ByteRange')))
  )
    throw Error('Document signé numériquement. Export annulé.');
  let budget = 0;
  for (const n of pages) {
    signal.throwIfAborted();
    progress(n);
    const original = await doc.getPage(n);
    const view = await renderPage(original);
    try {
      const { x, y, w, h, patch } = makePatch(view, options);
      budget += w * h;
      if (budget > 64000000)
        throw Error('Limite de 64 mégapixels de retouche. Réduisez la zone ou le nombre de pages.');
      const png = await new Promise<Blob>((resolve, reject) =>
        patch.toBlob((b) => (b ? resolve(b) : reject(Error('Encodage PNG impossible.')))),
      );
      const image = await output.embedPng(await png.arrayBuffer());
      // Bottom left in displayed coordinates, mapped back through rotation and crop.
      const [px, py] = view.viewport.convertToPdfPoint(x, y + h);
      const [rx, ry] = view.viewport.convertToPdfPoint(x + w, y + h);
      const [tx, ty] = view.viewport.convertToPdfPoint(x, y);
      output.getPage(n - 1).drawImage(image, {
        x: px,
        y: py,
        width: Math.hypot(rx - px, ry - py),
        height: Math.hypot(tx - px, ty - py),
        rotate: degrees(original.rotate),
      });
    } finally {
      view.canvas.width = 0;
    }
  }
  signal.throwIfAborted();
  const data = await output.save({ updateFieldAppearances: false });
  signal.throwIfAborted();
  return new Blob([new Uint8Array(data)], { type: 'application/pdf' });
}
