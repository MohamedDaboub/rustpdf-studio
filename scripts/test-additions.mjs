import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-additions',
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['pdf-lib', 'pdfjs-dist', 'diff', 'franc-min', '@tauri-apps/api/core'],
  },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const tab = await browser.newPage();
  const base = server.resolvedUrls.local[0];
  const remote = [];
  await tab.route('**/*', (route) => {
    const url = route.request().url();
    if (url === base) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (url.startsWith(base)) return route.continue();
    remote.push(url);
    return route.abort();
  });
  await tab.goto(base);
  const pdf = await PDFDocument.create();
  pdf
    .addPage()
    .drawText(
      'Le marché de la commune est ouvert tous les jours, nous avons décidé de nous y rendre demain matin.',
      { size: 9, x: 20, y: 600 },
    );
  pdf.addPage();
  const result = await tab.evaluate(
    async (data) => {
      const { actions } = await import('/src/modules/studio/additions.ts');
      const get = (word) => actions.find((a) => a.name.includes(word)).run;
      const file = new File([new Uint8Array(data)], 'exemple.pdf');
      const search = await get('plusieurs PDF')('', ['marche'], [file, new File([file], 'copie.pdf')]);
      const lang = await get('langues')('', [], [file]);
      const blank = await get('blanches')('', ['Exporter'], [file]);
      const diff = await get('Markdown')('', [], [new File(['A\n'], 'a.md'), new File(['B\n'], 'b.md')]);
      return {
        search: search.text,
        lang,
        blank: blank.text,
        bytes: Array.from(new Uint8Array(await blank.blob.arrayBuffer())),
        diff: diff.text,
      };
    },
    Array.from(await pdf.save()),
  );
  assert.match(result.search, /exemple.pdf.*1 page/);
  assert.match(result.search, /copie.pdf.*1 page/);
  assert.match(result.lang, /fra/);
  assert.match(result.blank, /· 2/);
  assert.equal((await PDFDocument.load(new Uint8Array(result.bytes))).getPageCount(), 1);
  assert.match(result.diff, /\+B/);
  assert.deepEqual(remote, []);
  console.log('Recherche, langue, pages blanches, diff Markdown OK');
} finally {
  await browser?.close();
  await server.close();
}
