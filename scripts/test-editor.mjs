import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const server = await createServer({
  optimizeDeps: {
    include: [
      '@codemirror/lang-markdown',
      '@codemirror/legacy-modes/mode/xml',
      '@codemirror/legacy-modes/mode/css',
      'dompurify',
    ],
  },
  server: { port: 0, strictPort: false, host: '127.0.0.1' },
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
  page.setDefaultTimeout(16000);
  const errors = [],
    external = [];
  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.error(err.message);
  });
  await page.route('https://example.invalid/**', (route) => {
    external.push(route.request().url());
    route.abort();
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('nav').getByText('Tous les outils').click();
  await page.getByRole('button', { name: 'Ouvrir l’atelier' }).click();
  const choose = async (name) => page.getByRole('button', { name, exact: true }).first().click();
  await choose('Éditeur Markdown, HTML et CSS');
  const frame = page.frameLocator('iframe[title="Aperçu du document"]');
  await frame.getByText('Carnet de projet').waitFor();
  async function type(value) {
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(value);
  }
  await type('Mon **texte**');
  await frame.getByText('texte', { exact: true }).waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await choose('Italique');
  await frame.locator('em strong').waitFor();
  await choose('Annuler');
  await frame.locator('em').waitFor({ state: 'detached' });
  await choose('Markdown vers HTML');
  await frame.getByText('texte', { exact: true }).waitFor();
  await type(
    '<h2>Texte local</h2><img src="https://example.invalid/i.png"><script>document.write("Script")</script><a href="https://example.invalid/link">Lien</a>',
  );
  await frame.getByText('Texte local', { exact: true }).waitFor();
  assert.equal(await frame.locator('a').getAttribute('href'), null);
  assert.equal(await frame.locator('script').count(), 0);
  await choose('CSS');
  await type('h2{color:rgb(120,100,80);background-image:url(https://example.invalid/style)}');
  await frame.locator('h2').evaluate((el) => getComputedStyle(el).color);
  await page.waitForFunction(() => document.querySelector('iframe').srcdoc.includes('rgb(120,100,80)'));
  assert.equal(await frame.locator('h2').evaluate((el) => getComputedStyle(el).color), 'rgb(120, 100, 80)');
  await choose('Agrandir l’aperçu');
  await choose('Revenir au code');
  const download = page.waitForEvent('download');
  await choose('Exporter en HTML');
  const saved = await download;
  assert.equal(saved.suggestedFilename(), 'document.html');
  const html = await readFile(await saved.path(), 'utf8');
  assert.match(html, /default-src 'none'/);
  assert.match(html, /<h2>Texte local<\/h2>/);
  assert.doesNotMatch(html, /<script|href="https|src="https/);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('Editor checks passed.');
} finally {
  await browser?.close();
  await server.close();
}
