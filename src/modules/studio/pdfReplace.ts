import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { PDFPageProxy, PDFDocumentProxy } from 'pdfjs-dist';
import { renderPage } from './pdfRestore';

export type Line = {
  page: number;
  index: number;
  text: string;
  x: number;
  y: number;
  size: number;
  angle: number;
  width: number;
  up: number;
  down: number;
};
export type Edit = { line: Line; value: string; size: number; ink: string; paper: string };

export async function inspectPage(p: PDFPageProxy) {
  const content = await p.getTextContent();
  const lines: Line[] = [];
  let join = false;
  for (const item of content.items) {
    if (!('str' in item)) continue;
    const [a, b, c, d, x, y] = item.transform;
    const style = content.styles[item.fontName];
    const size = Math.hypot(c, d),
      angle = Math.atan2(b, a);
    if (!item.str.trim()) {
      if (item.hasEOL) join = false;
      continue;
    }
    if (style?.vertical || !Number.isFinite(size) || size <= 0 || item.width <= 0) {
      join = false;
      continue;
    }
    const up = size * Math.min(1.3, Math.max(0.85, style?.ascent || 0.95));
    const down = size * Math.min(0.48, Math.max(0.22, -style?.descent || 0.25));
    const last = lines.at(-1);
    if (join && last && Math.abs(last.angle - angle) < 0.001) {
      const dx = x - last.x,
        dy = y - last.y;
      const gap = dx * Math.cos(angle) + dy * Math.sin(angle) - last.width;
      const baseline = -dx * Math.sin(angle) + dy * Math.cos(angle);
      if (Math.abs(baseline) < size * 0.06 && gap > -0.2 * size && gap < size * 1.35) {
        last.text += (gap > 0.15 * size ? ' ' : '') + item.str;
        last.width += gap + item.width;
        last.up = Math.max(last.up, up);
        last.down = Math.max(last.down, down);
        join = !item.hasEOL;
        continue;
      }
    }
    lines.push({
      page: p.pageNumber,
      index: lines.length,
      text: item.str,
      x,
      y,
      size,
      angle,
      width: item.width,
      up,
      down,
    });
    join = !item.hasEOL;
  }
  return { ...(await renderPage(p)), lines };
}
export type PageView = Awaited<ReturnType<typeof inspectPage>>;
export function location(line: Line, x: number, y: number) {
  const s = Math.sin(line.angle),
    c = Math.cos(line.angle);
  return { x: line.x + x * c - y * s, y: line.y + x * s + y * c };
}
export function lineAt(view: PageView, u: number, v: number) {
  const [x, y] = view.viewport.convertToPdfPoint(u * view.canvas.width, v * view.canvas.height);
  return view.lines.find((line) => {
    const s = Math.sin(line.angle),
      c = Math.cos(line.angle);
    const a = (x - line.x) * c + (y - line.y) * s,
      b = -(x - line.x) * s + (y - line.y) * c;
    return a >= -1 && a <= line.width + 1 && b >= -line.down && b <= line.up;
  });
}
function swatch(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return rgb(r, g, b);
}
function raster(edit: Edit) {
  const { line, value, ink, size } = edit;
  const image = document.createElement('canvas');
  const h = 2 * size;
  const scale = Math.min(5, 4096 / line.width, 2048 / h);
  image.width = Math.max(1, Math.ceil(line.width * scale));
  image.height = Math.max(1, Math.ceil(h * scale));
  const ctx = image.getContext('2d')!;
  ctx.scale(image.width / line.width, image.height / h);
  ctx.font = size + 'px Arial, sans-serif';
  ctx.fillStyle = ink;
  const rtl = /^[\u0590-\u08ff]/.test(value.trim());
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.fillText(value, rtl ? line.width : 0, size * 1.4, line.width);
  return image;
}
export function preview(canvas: HTMLCanvasElement, view: PageView, edits: Edit[], active?: Line) {
  canvas.width = view.canvas.width;
  canvas.height = view.canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(view.canvas, 0, 0);
  const [a, b, c, d, e, f] = view.viewport.transform;
  ctx.setTransform(a, b, c, d, e, f);
  for (const edit of edits) {
    const { line } = edit;
    ctx.save();
    ctx.translate(line.x, line.y);
    ctx.rotate(line.angle);
    ctx.scale(1, -1);
    ctx.fillStyle = edit.paper;
    ctx.fillRect(-0.5, -line.up, line.width + 1, line.up + line.down);
    if (edit.value) ctx.drawImage(raster(edit), 0, -edit.size * 1.4, line.width, 2 * edit.size);
    ctx.restore();
  }
  if (active) {
    ctx.translate(active.x, active.y);
    ctx.rotate(active.angle);
    ctx.strokeStyle = '#e65326';
    ctx.lineWidth = 1 / view.viewport.scale;
    ctx.strokeRect(-1, -active.down, active.width + 2, active.up + active.down);
  }
}
export async function replaceLines(doc: PDFDocumentProxy, edits: Edit[]) {
  const out = await PDFDocument.load(await doc.getData(), { updateMetadata: false });
  if (
    out.context
      .enumerateIndirectObjects()
      .some(([, o]) => o instanceof PDFDict && o.has(PDFName.of('ByteRange')))
  )
    throw Error('Document signé numériquement. Export annulé.');
  const font = await out.embedFont(StandardFonts.Helvetica);
  for (const edit of edits) {
    const { line, value, paper, ink, size } = edit;
    const page = out.getPage(line.page - 1);
    const rotate = degrees((line.angle * 180) / Math.PI);
    page.drawRectangle({
      ...location(line, -0.5, -line.down),
      width: line.width + 1,
      height: line.up + line.down,
      color: swatch(paper),
      rotate,
    });
    if (!value) continue;
    let width = Infinity;
    try {
      width = font.widthOfTextAtSize(value, size);
    } catch {
      /* Scripts hors WinAnsi */
    }
    if (width <= line.width) {
      page.drawText(value, { font, size, color: swatch(ink), x: line.x, y: line.y, rotate });
    } else {
      const img = await out.embedPng(raster(edit).toDataURL());
      page.drawImage(img, { ...location(line, 0, -0.6 * size), width: line.width, height: size * 2, rotate });
    }
  }
  return new Blob([new Uint8Array(await out.save({ updateFieldAppearances: false }))], {
    type: 'application/pdf',
  });
}
