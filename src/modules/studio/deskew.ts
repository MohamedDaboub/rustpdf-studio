import type { Action } from './types';

// In screen coordinates a positive slope descends to the right.
// Horizontal lines maximize the energy of the projected row histogram.
function detect(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas;
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const points: number[] = [];
  for (let y = Math.floor(h * 0.035); y < h * 0.965; y++) {
    for (let x = Math.floor(w * 0.035); x < w * 0.965; x++) {
      const p = (y * w + x) * 4;
      if (pixels[p] + 2 * pixels[p + 1] + pixels[p + 2] < 4 * 165) points.push(y * w + x);
    }
  }
  if (points.length < Math.max(250, w * h * 0.001) || points.length > w * h * 0.35) return 0;
  const bins = new Uint32Array(h + w + 4);
  const interval = Math.max(1, Math.ceil(points.length / 45000));
  function energy(angle: number) {
    const slope = Math.tan((angle * Math.PI) / 180);
    bins.fill(0);
    for (let i = 0; i < points.length; i += interval) {
      const x = points[i] % w,
        y = Math.floor(points[i] / w);
      bins[Math.round(y + (w / 2 - x) * slope) + Math.ceil(w / 2)]++;
    }
    let total = 0;
    for (const count of bins) total += count * count;
    return total;
  }
  const baseline = energy(0);
  let best = baseline,
    tilt = 0;
  function probe(angle: number) {
    const score = energy(angle);
    if (score > best) {
      best = score;
      tilt = angle;
    }
  }
  for (let q = -32; q <= 32; q++) probe(q * 0.25);
  const approx = tilt;
  for (let q = -4; q <= 4; q++) probe(approx + q * 0.05);
  return Math.abs(tilt) < 0.25 || Math.abs(tilt) > 7.95 || best < baseline * 1.08 ? 0 : tilt;
}
export const deskew: Action = {
  family: 'PDF',
  name: 'Redresser les scans PDF',
  files: '.pdf',
  noText: true,
  hint: 'Détection automatique des lignes foncées sur fond clair entre −8° et +8°. La page est légèrement réduite pour préserver les bords. Texte existant conservé. Pages annotées ignorées. Vérifiez le résultat sur les photos ou tableaux.',
  async run(_, __, [file]) {
    if (file.size > 96 * 1024 * 1024) throw Error('Traitez un PDF de moins de 96 Mo.');
    const { PDFDocument, PDFDict, PDFName, concatTransformationMatrix, pushGraphicsState, popGraphicsState } =
      await import('pdf-lib');
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes.slice(0), { updateMetadata: false });
    const key = PDFName.of;
    if (
      doc.context
        .enumerateIndirectObjects()
        .some(
          ([, obj]) =>
            obj instanceof PDFDict &&
            (obj.has(key('ByteRange')) ||
              obj.lookup(key('Type')) === key('Sig') ||
              obj.lookup(key('FT')) === key('Sig')),
        )
    )
      throw Error('PDF signé ou contenant une zone de signature. Modification désactivée.');
    const pages = doc.getPages();
    if (pages.length > 150) throw Error('Divisez le document en groupes de 150 pages au maximum.');
    const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
    GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
    const task = getDocument({ data: bytes, useSystemFonts: true, useWasm: false });
    const canvas = document.createElement('canvas');
    let modified = 0;
    const rows: string[] = [];
    try {
      const reader = await task.promise;
      if (reader.numPages !== pages.length) throw Error('Nombre de pages incohérent.');
      for (const [index, page] of pages.entries()) {
        const label = 'Page ' + (index + 1) + ' · ';
        if (page.node.Annots()?.size()) {
          rows.push(label + 'annotations présentes, page ignorée');
          continue;
        }
        const src = await reader.getPage(index + 1);
        const unit = src.getViewport({ scale: 1 });
        const viewport = src.getViewport({ scale: Math.min(3, 1200 / Math.max(unit.width, unit.height)) });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        await src.render({ canvas, viewport, background: 'white' }).promise;
        src.cleanup();
        const angle = detect(canvas);
        if (!angle) {
          rows.push(label + 'aucune inclinaison fiable');
          continue;
        }
        const t = (angle * Math.PI) / 180,
          c = Math.cos(t),
          s = Math.sin(t);
        const { x, y, width: w, height: h } = page.getCropBox();
        if (w <= 0 || h <= 0) throw Error('Dimensions de page invalides.');
        const k = 1 / (c + Math.abs(s) * Math.max(h / w, w / h));
        const cx = x + w / 2,
          cy = y + h / 2;
        const a = c * k,
          b = s * k;
        // Rotate existing page streams around their centre. The bitmap is only used for analysis.
        page.node.normalize();
        const op = concatTransformationMatrix(a, b, -b, a, cx - a * cx + b * cy, cy - b * cx - a * cy);
        const ctx = doc.context;
        const before = ctx.register(ctx.contentStream([pushGraphicsState(), op]));
        const after = ctx.register(ctx.contentStream([popGraphicsState()]));
        if (!page.node.wrapContentStreams(before, after)) throw Error('Flux PDF incompatible.');
        rows.push(label + 'inclinaison détectée ' + angle.toFixed(2) + '°');
        modified++;
      }
    } finally {
      canvas.width = canvas.height = 0;
      await task.destroy();
    }
    const text = modified + ' page(s) redressée(s) sur ' + pages.length + '\n' + rows.join('\n');
    if (!modified) return text;
    return {
      text,
      filename: 'scans-redresses.pdf',
      blob: new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
    };
  },
};
