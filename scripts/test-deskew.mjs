import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { PDFDocument, PDFName, degrees } from 'pdf-lib';

import assert from 'node:assert/strict';

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-deskew',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: ['pdfjs-dist','pdf-lib'] },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const tab = await browser.newPage();
  const local = server.resolvedUrls.local[0];
  const external = [];
  await tab.route('**/*', (route) => {
    const url = route.request().url();
    if (url === local)
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html>',
      });
    if (url.startsWith(local)) return route.continue();
    external.push(url);
    return route.abort();
  });
  await tab.goto(local);

  const doc = await PDFDocument.create();
  for (const angle of [3, -4, 0]) {
    const page = doc.addPage([600, 800]);
    page.drawText('Original conservé', { x: 40, y: 760, size: 12 });
    for (let i = 0; i < 18; i++)
      page.drawRectangle({ x: 60, y: 120 + i * 30, width: 480, height: 4, rotate: degrees(angle) });
  }
  const test = async (bytes) =>
    tab.evaluate(async (data) => {
      const { deskew } = await import('/src/modules/studio/deskew.ts');
      try {
        const out = await deskew.run('', [], [new File([new Uint8Array(data)], 'test.pdf')]);
        if (typeof out === 'string') return { text: out };
        const bytes = await out.blob.arrayBuffer();
        const recheck = await deskew.run('', [], [new File([bytes], 'test.pdf')]);
        const pdfjs = await import('/node_modules/pdfjs-dist/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = '/node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
        const reader = await pdfjs.getDocument({ data: bytes }).promise;
        const text = await (await reader.getPage(1)).getTextContent();
        return {
          text: out.text,
          second: typeof recheck === 'string' ? recheck : recheck.text,
          count: reader.numPages,
          content: text.items.map((i) => i.str).join(''),
        };
      } catch (e) {
        return { error: String(e) };
      }
    }, Array.from(bytes));
  const result = await test(await doc.save());
  console.log(result);
  assert.equal(result.count, 3);
  assert.match(result.content, /Original/);
  assert.match(result.text, /^2 page/);
  assert.match(result.second, /^0 page/);
  doc.catalog.set(PDFName.of('ByteRange'), doc.context.obj([0, 5, 10, 20]));
  assert.match((await test(await doc.save())).error, /signé/);
  assert.deepEqual(external, []);
} finally {
  await browser?.close();
  await server.close();
}
