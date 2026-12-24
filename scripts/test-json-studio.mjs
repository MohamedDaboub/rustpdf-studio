import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await createServer({
  cacheDir: 'node_modules/.vite-json-studio-tests',
  server: { port: 37219, host: '127.0.0.1', strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['svelte', 'fflate', '@tauri-apps/api/core', 'lucide-svelte'],
  },
  plugins: [
    {
      name: 'json-studio-test',
      resolveId(id) {
        if (id === '/json-studio-test.js') return id;
      },
      load(id) {
        if (id === '/json-studio-test.js')
          return "import {mount} from 'svelte';import JsonStudio from '/src/modules/studio/JsonStudio.svelte';mount(JsonStudio,{target:document.body});";
      },
    },
  ],
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + 'test.html');
  await page.addScriptTag({ type: 'module', url: '/json-studio-test.js' });

  const source = page.getByLabel('Source JSON');
  const search = page.getByLabel('Recherche JSON');
  const button = (name) => page.getByRole('button', { name, exact: true });
  await source.fill('{"a":{"titre":"Bleu"},"b":[true,12345678901234567890],"c":null}');
  await button('a').click();
  assert.equal(await button('Modifier titre').count(), 0);
  await search.fill('bleu');
  await button('Modifier titre').click();
  await page.getByLabel('Valeur JSON').fill('Rouge');
  await button('Appliquer').click();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Valeur JSON').fill('"Rouge"');
  await button('Appliquer').click();
  await search.fill('titre');
  assert.match(await button('Modifier titre').innerText(), /Rouge/);
  const download = page.waitForEvent('download');
  await button('Exporter le JSON').click();
  const result = await readFile(await (await download).path(), 'utf8');
  assert.equal(result, '{"a":{"titre":"Rouge"},"b":[true,12345678901234567890],"c":null}');
  await source.fill('{');
  await page.getByRole('alert').waitFor();
  assert.ok(await button('Exporter le JSON').isDisabled());
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'demo.json',
      mimeType: 'application/json',
      buffer: Buffer.from('[{},false,{"":"abc"}]'),
    });
  await button('Modifier [1]').click();
  await button('Annuler').click();
  assert.deepEqual(errors, []);
  console.log('JSON import, repli, recherche, modification, validation, export et précision vérifiés.');
} finally {
  await browser?.close();
  await server.close();
}
