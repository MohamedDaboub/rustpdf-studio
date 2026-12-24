import { invoke } from '@tauri-apps/api/core';
import { getDocument, GlobalWorkerOptions, type PDFPageProxy, AnnotationMode } from 'pdfjs-dist';
import { PDFDocument, PDFDict, PDFName, degrees } from 'pdf-lib';
GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;

type Recognize = (data: ArrayBuffer, lang: string, dpi: number) => Promise<ArrayBuffer>;
const recognize: Recognize = (data, lang, dpi) =>
  invoke<ArrayBuffer>('ocr_page', data, { headers: { 'x-ocr-lang': lang, 'x-ocr-dpi': String(dpi) } });

export async function readText(page: PDFPageProxy) {
  const content = await page.getTextContent();
  return content.items
    .map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : ''))
    .join('')
    .trim();
}

async function render(page: PDFPageProxy, dpi: number) {
  const canvas = document.createElement('canvas');
  try {
    const size = page.getViewport({ scale: 1 });
    const scale = Math.min(
      dpi / 72,
      7900 / Math.max(size.width, size.height),
      Math.sqrt(19e6 / (size.width * size.height)),
    );
    const viewport = page.getViewport({ scale });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport, annotationMode: AnnotationMode.DISABLE, background: 'white' })
      .promise;
    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Rendu PNG impossible.')))),
    );
    return { data: await png.arrayBuffer(), dpi: Math.max(72, Math.round(scale * 72)) };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

async function layerText(layer: ArrayBuffer) {
  const task = getDocument({ data: layer.slice(0), useWasm: false, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages !== 1) throw Error('Couche OCR invalide.');
    return await readText(await pdf.getPage(1));
  } finally {
    await task.destroy();
  }
}

export async function detectPageLanguage(text: string) {
  const arabic = text.match(/\p{Script=Arabic}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (arabic > 12 && latin < 4) return 'ara';
  if (arabic > 3 || latin < 45) return 'fra+eng+ara';
  const { francAll } = await import('franc-min');
  const [first, second] = francAll(text);
  if (!first || !['fra', 'eng'].includes(first[0]) || (second && first[1] - second[1] < 0.04))
    return 'fra+eng+ara';
  return first[0];
}

export async function makeSearchable(
  file: File,
  lang: string,
  dpi: number,
  skip: boolean,
  signal: AbortSignal,
  progress: (page: number, total: number) => void,
  run: Recognize = recognize,
) {
  if (!file.size || file.size > 128 * 1024 * 1024) throw Error('Choisissez un PDF de 128 Mio maximum.');
  const source = await file.arrayBuffer();
  const out = await PDFDocument.load(source, { updateMetadata: false });
  if (
    out.context
      .enumerateIndirectObjects()
      .some(([, o]) => o instanceof PDFDict && o.has(PDFName.of('ByteRange')))
  )
    throw Error('Un PDF signé numériquement ne peut pas être modifié.');
  const loading = getDocument({ data: source.slice(0), useSystemFonts: true, useWasm: false });
  try {
    const doc = await loading.promise;
    const texts: string[] = [];
    const recognition: { page: number; code: string }[] = [];
    let added = 0,
      skipped = 0,
      empty = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted();
      progress(n, doc.numPages);
      const p = await doc.getPage(n);
      try {
        const previous = await readText(p);
        if (skip && previous) {
          texts.push(previous);
          skipped++;
          continue;
        }
        const image = await render(p, dpi);
        signal.throwIfAborted();
        let code = lang === 'auto' ? 'fra+eng+ara' : lang;
        let layer = await run(image.data, code, image.dpi);
        signal.throwIfAborted();
        let text = await layerText(layer);
        if (lang === 'auto' && text) {
          const preferred = await detectPageLanguage(text);
          if (preferred !== code) {
            signal.throwIfAborted();
            const refined = await run(image.data, preferred, image.dpi);
            const revised = await layerText(refined);
            if (revised && revised.length >= 0.85 * text.length) {
              layer = refined;
              text = revised;
              code = preferred;
            }
          }
        }
        recognition.push({ page: n, code });
        texts.push(text || previous);
        if (!text) {
          empty++;
          continue;
        }
        const [embedded] = await out.embedPdf(layer, [0]);
        const [x, y, right, top] = p.view;
        const angle = p.rotate;
        const sideways = angle % 180 !== 0;
        out.getPage(n - 1).drawPage(embedded, {
          x: [90, 180].includes(angle) ? right : x,
          y: [180, 270].includes(angle) ? top : y,
          width: sideways ? top - y : right - x,
          height: sideways ? right - x : top - y,
          rotate: degrees(angle),
        });
        added++;
      } finally {
        p.cleanup();
      }
    }
    signal.throwIfAborted();
    const pdf = added
      ? new Blob([new Uint8Array(await out.save({ updateFieldAppearances: false }))], {
          type: 'application/pdf',
        })
      : undefined;
    return {
      pdf,
      added,
      skipped,
      recognition,
      empty,
      text: texts.map((t, i) => 'Page ' + (i + 1) + '\n' + t).join('\n\n'),
    };
  } finally {
    await loading.destroy();
  }
}
