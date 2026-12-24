import type { Action, Output } from './types';
import type { PDFDocument, PDFStream } from 'pdf-lib';

type Pdf = typeof import('pdf-lib');
export const actions: Action[] = [];

function count(n: number, label: string) {
  return n.toLocaleString('fr') + ' ' + label + (n > 1 ? 's' : '');
}

function inspect(
  name: string,
  hint: string,
  process: (doc: PDFDocument, lib: Pdf, size: number) => Output | Promise<Output>,
) {
  actions.push({
    name,
    hint,
    family: 'PDF',
    files: '.pdf',
    noText: true,
    async run(_, __, [file]) {
      const lib = await import('pdf-lib');
      const doc = await lib.PDFDocument.load(await file.arrayBuffer(), {
        updateMetadata: false,
      });
      return process(doc, lib, file.size);
    },
  });
}

function filters(stream: PDFStream, lib: Pdf) {
  const value = stream.dict.lookup(lib.PDFName.of('Filter'));
  if (value instanceof lib.PDFName) return [value.decodeText()];
  if (!(value instanceof lib.PDFArray)) return [];
  return value.asArray().map((_, i) => {
    const filter = value.lookup(i);
    return filter instanceof lib.PDFName ? filter.decodeText() : '?';
  });
}

inspect(
  'Analyser le poids des flux PDF',
  'Répartition des octets par catégorie et classement des 20 plus gros flux avec leur encodage.',
  (doc, lib, size) => {
    const key = lib.PDFName.of;
    const objects = doc.context.enumerateIndirectObjects();
    const roles = new Map<PDFStream, string>();
    for (const [, obj] of objects) {
      if (!(obj instanceof lib.PDFDict)) continue;
      for (const field of ['FontFile', 'FontFile2', 'FontFile3', 'ToUnicode']) {
        const font = obj.lookup(key(field));
        if (font instanceof lib.PDFStream) roles.set(font, 'Polices et tables de caractères');
      }
    }
    for (const page of doc.getPages()) {
      const contents = page.node.Contents();
      if (contents instanceof lib.PDFStream) roles.set(contents, 'Contenu des pages');
      if (contents instanceof lib.PDFArray) {
        for (let i = 0; i < contents.size(); i++) {
          const stream = contents.lookup(i);
          if (stream instanceof lib.PDFStream) roles.set(stream, 'Contenu des pages');
        }
      }
    }
    const categories = new Map<string, number>();
    const rows = [];
    let remaining = size;
    for (const [ref, obj] of objects) {
      if (!(obj instanceof lib.PDFStream)) continue;
      const type = obj.dict.lookup(key('Type'));
      const subtype = obj.dict.lookup(key('Subtype'));
      const group =
        subtype === key('Image')
          ? 'Images'
          : subtype === key('Form')
            ? 'Objets graphiques'
            : type === key('EmbeddedFile')
              ? 'Pièces jointes'
              : type === key('Metadata')
                ? 'Métadonnées'
                : roles.get(obj) || 'Autres flux';
      const bytes = obj.getContentsSize();
      remaining -= bytes;
      categories.set(group, (categories.get(group) ?? 0) + bytes);
      rows.push({
        bytes,
        group,
        id: ref.objectNumber,
        codec: filters(obj, lib).join(' → ') || 'Sans filtre',
      });
    }
    if (remaining >= 0) categories.set('Structure et données non attribuées', remaining);
    const fmt = (n: number) => n.toLocaleString('fr') + ' o';
    const report = [
      'Total   ' + fmt(size),
      ...[...categories]
        .sort((a, b) => b[1] - a[1])
        .map(([group, bytes]) =>
          [
            group,
            fmt(bytes),
            (bytes / size).toLocaleString('fr', {
              style: 'percent',
              maximumFractionDigits: 2,
            }),
          ].join('   '),
        ),
      '',
      'Flux les plus volumineux, comptés une fois par objet',
      ...rows
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 20)
        .map((r) => ['Objet ' + r.id, r.group, r.codec, fmt(r.bytes)].join('   ')),
    ];
    return { text: report.join('\n'), filename: 'poids-des-flux.txt' };
  },
);

inspect(
  'Extraire les JPEG intégrés au PDF',
  'Exporte les images JPEG intégrées dans un ZIP sans réencodage. Les recadrages et masques du PDF ne sont pas appliqués. Vérifiez le contenu avant de le partager.',
  async (doc, lib) => {
    const key = lib.PDFName.of;
    const images: Record<string, Uint8Array> = {};
    let skipped = 0;
    let total = 0;
    for (const [ref, stream] of doc.context.enumerateIndirectObjects()) {
      if (!(stream instanceof lib.PDFRawStream) || stream.dict.lookup(key('Subtype')) !== key('Image'))
        continue;
      const codecs = filters(stream, lib);
      const jpeg = codecs.pop();
      if (jpeg !== 'DCTDecode' && jpeg !== 'DCT') {
        skipped++;
        continue;
      }
      let bytes = stream.contents;
      if (codecs.length) {
        const wrapper = codecs[0];
        if (codecs.length !== 1 || !['ASCII85Decode', 'ASCIIHexDecode'].includes(wrapper)) {
          skipped++;
          continue;
        }
        if (bytes.length > 32 * 1024 * 1024) throw Error('Enveloppe ASCII supérieure à 32 Mo.');
        const dict = doc.context.obj({ Filter: wrapper });
        bytes = lib.decodePDFRawStream(lib.PDFRawStream.of(dict, bytes)).decode();
      }
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) {
        skipped++;
        continue;
      }
      total += bytes.length;
      if (total > 128 * 1024 * 1024) throw Error('Les images dépassent 128 Mo au total.');
      images['image-' + ref.objectNumber + '.jpg'] = bytes;
    }
    const names = Object.keys(images);
    if (!names.length) throw Error('Aucun flux JPEG compatible détecté.');
    const { zipSync } = await import('fflate');
    return {
      filename: 'images-jpeg.zip',
      text: [
        'Images JPEG extraites   ' + names.length,
        'Autres flux image ignorés   ' + skipped,
        '',
        ...names,
      ].join('\n'),
      blob: new Blob([new Uint8Array(zipSync(images, { level: 0 }))], {
        type: 'application/zip',
      }),
    };
  },
);

function annotationType(list: import('pdf-lib').PDFArray, index: number, lib: Pdf) {
  const dict = list.lookup(index);
  if (!(dict instanceof lib.PDFDict)) return;
  const kind = dict.lookup(lib.PDFName.of('Subtype'));
  return kind instanceof lib.PDFName ? kind.decodeText() : undefined;
}

inspect(
  'Inventaire des annotations PDF',
  'Repère les annotations, liens et champs par page. Le type Watermark désigne un filigrane amovible.',
  (doc, lib) => {
    const rows: string[] = [];
    for (const [index, page] of doc.getPages().entries()) {
      const annots = page.node.Annots();
      if (!annots?.size()) continue;
      const counts = new Map<string, number>();
      for (let i = 0; i < annots.size(); i++) {
        const type = annotationType(annots, i, lib) || 'Inconnu';
        counts.set(type, (counts.get(type) ?? 0) + 1);
      }
      rows.push('Page ' + (index + 1) + '   ' + [...counts].map(([type, n]) => type + ' × ' + n).join(' · '));
    }
    return {
      text: rows.join('\n') || 'Aucune annotation.',
      filename: 'annotations.txt',
    };
  },
);

inspect(
  'Retirer les annotations de filigrane PDF',
  'Crée une copie sans les annotations Watermark. Les filigranes intégrés au texte ou à une image restent visibles. Cette opération ne censure aucune donnée.',
  async (doc, lib) => {
    const key = lib.PDFName.of;
    if (
      doc.context
        .enumerateIndirectObjects()
        .some(
          ([, obj]) =>
            obj instanceof lib.PDFDict &&
            (obj.has(key('ByteRange')) || obj.lookup(key('Type')) === key('Sig')),
        )
    )
      throw Error('PDF signé numériquement. Modification désactivée.');
    const pages = [];
    let removed = 0;
    for (const [index, page] of doc.getPages().entries()) {
      const list = page.node.Annots();
      if (!list) continue;
      const keep = lib.PDFArray.withContext(doc.context);
      for (let i = 0; i < list.size(); i++) {
        if (annotationType(list, i, lib) !== 'Watermark') keep.push(list.get(i));
      }
      if (keep.size() === list.size()) continue;
      removed += list.size() - keep.size();
      pages.push(index + 1);
      page.node.set(key('Annots'), keep);
    }
    if (!removed) throw Error('Aucune annotation Watermark à retirer.');
    const data = await doc.save({ updateFieldAppearances: false });
    return {
      filename: 'sans-filigrane-annotation.pdf',
      text: 'Annotations retirées   ' + removed + '\nPages modifiées   ' + pages.join(', '),
      blob: new Blob([new Uint8Array(data)], { type: 'application/pdf' }),
    };
  },
);

actions.push({
  name: 'Compter les mots du PDF',
  hint: 'Mots, phrases et lignes de texte par page. Le découpage est estimé à partir du texte extractible, sans reconnaissance des scans.',
  family: 'PDF',
  files: '.pdf',
  noText: true,
  async run(_, __, [file]) {
    const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
    GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
    const task = getDocument({
      data: await file.arrayBuffer(),
      useSystemFonts: true,
      useWasm: false,
    });
    try {
      const doc = await task.promise;
      const words = new Intl.Segmenter('fr', { granularity: 'word' });
      const phrases = new Intl.Segmenter('fr', { granularity: 'sentence' });
      const rows = [];
      const totals = [0, 0, 0];
      let empty = 0;
      const describe = ([w, s, l]: number[]) =>
        [count(w, 'mot'), count(s, 'phrase'), count(l, 'ligne')].join(' · ');
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
          .join('');
        page.cleanup();
        const lines = text
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        const paragraph = lines.join(' ');
        let wordCount = 0;
        let sentenceCount = 0;
        for (const segment of words.segment(paragraph)) if (segment.isWordLike) wordCount++;
        for (const segment of phrases.segment(paragraph))
          if (/[\p{L}\p{N}]/u.test(segment.segment)) sentenceCount++;
        const stats = [wordCount, sentenceCount, lines.length];
        stats.forEach((value, i) => (totals[i] += value));
        if (!lines.length) empty++;
        rows.push('Page ' + n + '   ' + (lines.length ? describe(stats) : 'Aucun texte extractible'));
      }
      return {
        filename: 'statistiques-pdf.txt',
        text: [
          'Total   ' + describe(totals),
          count(empty, 'page') + ' sans texte extractible',
          '',
          ...rows,
        ].join('\n'),
      };
    } finally {
      await task.destroy();
    }
  },
});
