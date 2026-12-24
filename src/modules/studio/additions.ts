import { field, select, type Action } from './types';

async function desktop<T>(command: string, args: Record<string, unknown> | ArrayBuffer) {
  const { invoke, isTauri } = await import('@tauri-apps/api/core');
  if (!isTauri()) throw Error('Ouvrez l’application de bureau pour utiliser cet outil.');
  return invoke<T>(command, args);
}
async function scan<T>(file: File, process: (page: import('pdfjs-dist').PDFPageProxy) => Promise<T>) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const task = getDocument({ data: await file.arrayBuffer(), useWasm: false, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const results: T[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      try {
        results.push(await process(page));
      } finally {
        page.cleanup();
      }
    }
    return results;
  } finally {
    await task.destroy();
  }
}
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');
async function language(text: string) {
  const { franc } = await import('franc-min');
  const code = franc(text, { minLength: 45 });
  if (code === 'und') return 'Texte insuffisant ou langue indéterminée';
  return new Intl.DisplayNames(['fr'], { type: 'language' }).of(code) + ' (' + code + ')';
}
export const actions: Action[] = [
  {
    family: 'Données',
    name: 'Éditeur et explorateur JSON',
    hint: 'Arborescence, recherche, validation, édition et export.',
    run: () => '',
  },
  {
    family: 'Texte',
    name: 'Détecter la langue d’un texte',
    hint: 'Estimation locale sur au moins 45 caractères. Utilisez un paragraphe complet.',
    run: language,
  },
  {
    family: 'PDF',
    name: 'Identifier les langues d’un PDF',
    files: '.pdf',
    noText: true,
    hint: 'Estimation page par page sur le texte disponible. Utilisez d’abord l’OCR pour les scans.',
    async run(_, __, [file]) {
      const { readText } = await import('./ocr');
      const rows = await scan(
        file,
        async (page) => 'Page ' + page.pageNumber + ' · ' + (await language(await readText(page))),
      );
      return rows.join('\n');
    },
  },
  {
    family: 'PDF',
    name: 'Rendre un PDF recherchable (OCR)',
    hint: 'Reconnaissance optique des scans avec couche texte invisible et export TXT.',
    run: () => '',
  },
  {
    family: 'Images',
    name: 'Effacer une zone par restauration',
    hint: 'Peindre au pinceau pour retirer des marques ou un filigrane de vos photos.',
    run: () => '',
  },
  {
    family: 'PDF',
    name: 'Retirer les filigranes PDF balisés',
    files: '.pdf',
    noText: true,
    hint: 'Retire les blocs Artifact de sous-type Watermark sur vos pages. Vérifiez le résultat. Cette opération ne censure aucune information.',
    async run(_, __, [file]) {
      if (file.size > 64 * 1024 * 1024) throw Error('Document limité à 64 Mo.');
      const data = await desktop<ArrayBuffer>('remove_pdf_artifacts', await file.arrayBuffer());
      return { filename: 'copie-sans-filigrane.pdf', blob: new Blob([data], { type: 'application/pdf' }) };
    },
  },
  {
    family: 'PDF',
    name: 'Rechercher dans plusieurs PDF',
    files: '.pdf',
    multiple: true,
    noText: true,
    fields: [field('Texte à retrouver', '')],
    hint: 'Recherche sans distinction de casse ou d’accents. Export des pages et extraits. Traitez les scans par OCR au préalable.',
    async run(_, [query], files) {
      const term = fold(query.trim());
      if (!term) throw Error('Indiquez le texte à rechercher.');
      const rows: string[] = [];
      for (const f of files) {
        try {
          const lines = await scan(f, async (page) => {
            const content = await page.getTextContent();
            const text = content.items
              .map((i) => ('str' in i ? i.str + (i.hasEOL ? ' ' : '') : ''))
              .join('')
              .replace(/\s+/g, ' ');
            const start = fold(text).indexOf(term);
            return start < 0
              ? ''
              : 'p. ' +
                  page.pageNumber +
                  ' · ' +
                  text.slice(Math.max(0, start - 60), start + term.length + 90);
          });
          const found = lines.filter(Boolean);
          rows.push(f.name + ' · ' + found.length + ' page(s)', ...found, '');
        } catch {
          rows.push(f.name + ' · Lecture impossible, fichier protégé ou invalide.', '');
        }
      }
      return { text: rows.join('\n'), filename: 'recherche.txt' };
    },
  },
  {
    family: 'PDF',
    name: 'Repérer les pages visuellement blanches',
    files: '.pdf',
    noText: true,
    fields: [select('Action', 'Analyser', 'Exporter une copie sans les pages détectées')],
    hint: 'Compare chaque rendu sur fond blanc au format réduit. Contrôlez les pages signalées avant export, notamment les scans clairs.',
    async run(_, [action], [file]) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const blank = await scan(file, async (page) => {
        if ((await page.getAnnotations()).length) return false;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1200 / Math.max(base.width, base.height) });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport, background: 'white' }).promise;
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data.every((c) => c >= 250);
      });
      const pages = blank.flatMap((v, i) => (v ? [i + 1] : []));
      const text = pages.length ? 'Pages blanches · ' + pages.join(', ') : 'Aucune page blanche détectée.';
      if (action === 'Analyser' || !pages.length) return text;
      if (pages.length === blank.length) throw Error('Toutes les pages semblent blanches. Export annulé.');
      const { PDFDocument, PDFName, PDFDict } = await import('pdf-lib');
      const pdf = await PDFDocument.load(await file.arrayBuffer());
      if (
        pdf.context
          .enumerateIndirectObjects()
          .some(([, o]) => o instanceof PDFDict && o.has(PDFName.of('ByteRange')))
      )
        throw Error('PDF signé. Export annulé.');
      for (const n of pages.reverse()) pdf.removePage(n - 1);
      return {
        text,
        filename: 'pages-utiles.pdf',
        blob: new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' }),
      };
    },
  },
  {
    family: 'Développement',
    name: 'Client HTTP local',
    fields: [
      field('Port de 127.0.0.1', '3000', 'number'),
      field('Chemin', '/'),
      select('Méthode', 'GET', 'HEAD', 'POST'),
    ],
    hint: 'Accès direct à un service de votre ordinateur, sans proxy ni redirection. Source vide pour GET et HEAD. POST envoie le JSON saisi et peut modifier votre service. Réponse texte limitée à 2 Mo.',
    run: (source, [port, path, method]) =>
      desktop<string>('local_http', { port: Number(port), path, method, body: source.trim() }),
  },
  {
    family: 'Texte',
    name: 'Comparer deux documents Markdown',
    files: '.md,.markdown,.txt',
    multiple: true,
    noText: true,
    hint: 'Sélectionnez deux versions dans l’ordre pour exporter leurs modifications au format diff.',
    async run(_, __, files) {
      if (files.length !== 2 || files.some((f) => f.size > 512000))
        throw Error('Choisissez deux fichiers de 512 Ko maximum chacun.');
      const { createTwoFilesPatch } = await import('diff');
      const output = createTwoFilesPatch(
        files[0].name,
        files[1].name,
        await files[0].text(),
        await files[1].text(),
        undefined,
        undefined,
        { timeout: 1500 },
      );
      if (!output) throw Error('Comparaison trop longue. Réduisez les documents.');
      return { filename: 'modifications.diff', text: output };
    },
  },
];
