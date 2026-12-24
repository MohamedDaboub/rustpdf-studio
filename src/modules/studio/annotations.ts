import type { PDFDocumentProxy } from 'pdfjs-dist';
export type Point = { x: number; y: number };
export type Mark = {
  page: number;
  points: Point[];
  kind: string;
  color: string;
  size: number;
  label: string;
};

export function paint(target: HTMLCanvasElement, items: Mark[], w: number, h: number) {
  const ctx = target.getContext('2d')!;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.save();
  ctx.scale(target.width / w, target.height / h);
  for (const mark of items) {
    const first = mark.points[0];
    ctx.fillStyle = ctx.strokeStyle = mark.color;
    if (mark.kind === 'Texte') {
      ctx.font = mark.size + 'px "IBM Plex Sans"';
      ctx.fillText(mark.label, first.x * w, first.y * h);
    } else if (mark.kind === 'Surligner') {
      const last = mark.points.at(-1)!;
      ctx.globalAlpha = 0.32;
      ctx.fillRect(first.x * w, first.y * h, (last.x - first.x) * w, (last.y - first.y) * h);
      ctx.globalAlpha = 1;
    } else {
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.lineWidth = mark.size / 6;
      ctx.beginPath();
      ctx.moveTo(first.x * w, first.y * h);
      for (const p of mark.points) ctx.lineTo(p.x * w, p.y * h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export async function annotate(doc: PDFDocumentProxy, marks: Mark[]) {
  const lib = await import('pdf-lib');
  const out = await lib.PDFDocument.load(await doc.getData(), { updateMetadata: false });
  if (
    out.context
      .enumerateIndirectObjects()
      .some(([, o]) => o instanceof lib.PDFDict && o.has(lib.PDFName.of('ByteRange')))
  )
    throw Error('Ce document est signé numériquement.');
  for (const number of new Set(marks.map((m) => m.page))) {
    const original = await doc.getPage(number);
    const { width: w, height: h } = original.getViewport({ scale: 1 });
    const scale = Math.min(2.5, 4200 / Math.max(w, h));
    const sheet = document.createElement('canvas');
    sheet.width = Math.ceil(w * scale);
    sheet.height = Math.ceil(h * scale);
    paint(
      sheet,
      marks.filter((m) => m.page === number),
      w,
      h,
    );
    const png = await out.embedPng(sheet.toDataURL('image/png'));
    const pdfPage = out.getPage(number - 1);
    const [x, y, right, top] = original.view;
    const angle = original.rotate;
    const sideways = angle % 180 !== 0;
    pdfPage.drawImage(png, {
      x: [90, 180].includes(angle) ? right : x,
      y: [180, 270].includes(angle) ? top : y,
      width: sideways ? top - y : right - x,
      height: sideways ? right - x : top - y,
      rotate: lib.degrees(angle),
    });
  }
  return new Blob([new Uint8Array(await out.save({ updateFieldAppearances: false }))], {
    type: 'application/pdf',
  });
}
