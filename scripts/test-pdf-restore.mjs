import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, degrees, rgb } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
const server = await createServer({
  cacheDir: 'node_modules/.vite-pdf-restore',
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['svelte', 'pdfjs-dist', 'pdf-lib', '@tauri-apps/api/core', 'lucide-svelte'],
  },
  plugins: [
    {
      name: 'restore-test',
      resolveId(id) {
        if (id === '/restore-test.js') return id;
      },
      load(id) {
        if (id === '/restore-test.js')
          return "import {mount} from 'svelte';import Page from '/src/modules/studio/PdfRestore.svelte';mount(Page,{target:document.body});";
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  const pdf = await PDFDocument.create();
  for (const angle of [0, 90, 180, 270]) {
    const page = pdf.addPage([445, 455]);
    page.setRotation(degrees(angle));
    page.setCropBox(10, 20, 400, 400);
    page.drawRectangle({ x: 10, y: 20, width: 400, height: 400, color: rgb(0, 0, 1) });
    // Point at (25%, 30%) on the rotated crop box.
    const [x, y] = { 0: [100, 280], 90: [120, 100], 180: [300, 120], 270: [280, 300] }[angle];
    page.drawRectangle({ x: 10 + x - 22, y: 20 + y - 22, width: 44, height: 44, color: rgb(1, 0, 0) });
    page.drawRectangle({ x: 10 + x - 4, y: 20 + y - 4, width: 8, height: 8, color: rgb(0, 0, 0) });
    page.drawText('Original', { x: 40, y: 49, size: 12 });
  }
  const fixture = { name: 'fixture.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const tab = await browser.newPage({ viewport: { width: 950, height: 1000 } });
  tab.setDefaultTimeout(15000);
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  const base = server.resolvedUrls.local[0];
  await tab.route('**/*', (route) => {
    const url = route.request().url();
    if (url === base + 'test.html')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
    if (url.startsWith(base) || url.startsWith('blob:')) return route.continue();
    errors.push(url);
    return route.abort();
  });
  await tab.goto(base + 'test.html');
  await tab.addScriptTag({ type: 'module', url: '/restore-test.js' });
  const picker = tab.locator('input[type=file]');
  await picker.setInputFiles(fixture);
  const canvas = tab.locator('canvas');
  async function drag() {
    await canvas.waitFor();
    const box = await canvas.boundingBox();
    await tab.mouse.move(box.x + 0.15 * box.width, box.y + 0.2 * box.height);
    await tab.mouse.down();
    await tab.mouse.move(box.x + 0.35 * box.width, box.y + 0.4 * box.height);
    await tab.mouse.up();
  }
  const sample = async (x) =>
    canvas.evaluate(
      (c, x) =>
        Array.from(c.getContext('2d').getImageData(c.width * x, c.height * 0.3, 1, 1).data).slice(0, 3),
      x,
    );
  await canvas.waitFor();
  assert.deepEqual(await sample(0.28), [255, 0, 0]);
  await drag();
  assert.deepEqual(await sample(0.28), [0, 0, 255]);
  await tab.getByLabel('Voir l’original').check();
  assert.deepEqual(await sample(0.28), [255, 0, 0]);
  await tab.getByLabel('Voir l’original').uncheck();
  await tab.getByLabel('Cibler une couleur').check();
  await tab.getByLabel('Couleur à remplacer').fill('#ff0000');
  await tab.locator('select').nth(1).selectOption('solid');
  await tab.getByLabel('Couleur de remplissage').fill('#00ff00');
  assert.deepEqual(await sample(0.28), [0, 255, 0]);
  assert.deepEqual(await sample(0.25), [0, 0, 0]);
  await tab.locator('select').first().selectOption('custom');
  await tab.locator('input[type=text]').fill('1, 7');
  await tab.getByRole('alert').waitFor();
  const save = tab.getByRole('button', { name: /Exporter la copie/ });
  assert.ok(await save.isDisabled());
  await tab.locator('input[type=text]').fill('1, 3-4');
  async function download() {
    const waiting = tab.waitForEvent('download');
    await save.click();
    const result = await waiting;
    assert.equal(result.suggestedFilename(), 'fixture-restaure.pdf');
    return readFile(await result.path());
  }
  const saved = await download();
  assert.equal((await PDFDocument.load(saved)).getPageCount(), 4);
  async function verify(bytes, indices) {
    await picker.setInputFiles({ ...fixture, buffer: bytes });
    await tab.getByText('Faites glisser sur la page', { exact: false }).waitFor();
    for (let n = 1; n <= 4; n++) {
      if (n > 1) {
        await tab.getByLabel('Page suivante').click();
        await tab.waitForFunction(
          (n) =>
            document.querySelector('input[type=number]').value === String(n) &&
            !document.querySelector('progress'),
          n,
        );
      }
      assert.deepEqual(await sample(0.28), indices.includes(n) ? [0, 255, 0] : [255, 0, 0]);
      assert.deepEqual(await sample(0.25), [0, 0, 0]);
      assert.deepEqual(await sample(0.36), [0, 0, 255]);
    }
  }
  await verify(saved, [1, 3, 4]);
  await drag();
  await tab.locator('select').first().selectOption('all');
  const all = await download();
  await verify(all, [1, 2, 3, 4]);
  const doc = await PDFDocument.load(fixture.buffer);
  doc.catalog.set(PDFName.of('ByteRange'), doc.context.obj([0, 44]));
  await picker.setInputFiles({ ...fixture, buffer: Buffer.from(await doc.save()) });
  await tab.getByText('Faites glisser sur la page', { exact: false }).waitFor();
  await drag();
  await save.click();
  await tab.getByText(/signé numériquement/).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Restauration PDF validée, interpolation, couleur, plages de pages, rotations, CropBox, conservation du fond et refus des signatures.',
  );
} finally {
  await browser?.close();
  await server.close();
}
