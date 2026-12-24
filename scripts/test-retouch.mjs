import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await createServer({
  cacheDir: 'node_modules/.vite-retouch-tests',
  server: { port: 37239, host: '127.0.0.1', strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['svelte', 'fflate', '@tauri-apps/api/core', 'lucide-svelte'],
  },
  plugins: [
    {
      name: 'retouch-test',
      resolveId(id) {
        if (id === '/retouch-test.js') return id;
      },
      load(id) {
        if (id === '/retouch-test.js')
          return "import {mount} from 'svelte';import Retouch from '/src/modules/studio/Retouch.svelte';mount(Retouch,{target:document.body});";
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
  await page.addScriptTag({ type: 'module', url: '/retouch-test.js' });

  const input = page.locator('input[type=file]');
  await input.waitFor({ state: 'attached' });
  const data = await page.evaluate(() => {
    const photo = document.createElement('canvas');
    photo.width = 400;
    photo.height = 200;
    const c = photo.getContext('2d');
    c.fillStyle = '#336699';
    c.fillRect(0, 0, 400, 200);
    c.fillStyle = 'white';
    c.fillRect(198, 98, 4, 4);
    c.fillStyle = 'black';
    c.fillRect(0, 0, 5, 5);
    return photo.toDataURL().split(',')[1];
  });
  await input.setInputFiles({ name: 'fond.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  const mask = page.locator('.mask');
  await mask.waitFor();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const pixel = async (x, y) =>
    page
      .locator('canvas')
      .first()
      .evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
  const paint = async () => {
    const box = await mask.boundingBox();
    await mask.click({ position: { x: box.width / 2, y: box.height / 2 } });
  };
  await page.getByLabel(/Zoom/).evaluate((e) => {
    e.value = 75;
    e.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await paint();
  await button('Annuler le trait').click();
  assert.ok(await button('Restaurer la zone').isDisabled());
  for (const first of [true, false]) {
    await page.getByLabel('Méthode').selectOption(first ? 'smooth' : 'texture');
    await paint();
    await button('Restaurer la zone').click();
    await page.getByRole('status').waitFor();
    assert.deepEqual(await pixel(200, 100), [51, 102, 153, 255]);
    assert.deepEqual(await pixel(0, 0), [0, 0, 0, 255]);
    if (first) {
      await button('Annuler la correction').click();
      assert.deepEqual(await pixel(200, 100), [255, 255, 255, 255]);
    }
  }
  const download = page.waitForEvent('download');
  await button('Exporter en PNG').click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'fond-retouche.png');
  const bytes = await readFile(await file.path());
  assert.equal(bytes.readUInt32BE(16), 400);
  assert.equal(bytes.readUInt32BE(20), 200);
  const pattern = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext('2d');
    for (let y = 0; y < c.height; y += 4)
      for (let x = 0; x < c.width; x += 4) {
        ctx.fillStyle = (x + y) % 8 ? '#fa832f' : '#14305a';
        ctx.fillRect(x, y, 4, 4);
      }
    ctx.fillStyle = '#fff';
    ctx.fillRect(116, 84, 24, 24);
    return c.toDataURL().split(',')[1];
  });
  await input.setInputFiles({
    name: 'motif.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pattern, 'base64'),
  });
  await page.getByText('256 × 192 px').waitFor();
  await page.getByLabel(/Diamètre/).evaluate((e) => {
    e.value = 40;
    e.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await paint();
  await button('Restaurer la zone').click();
  await page.getByRole('status').waitFor();
  const wrong = await page
    .locator('canvas')
    .first()
    .evaluate((c) => {
      const rgba = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let incorrect = 0;
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const expected = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? 250 : 20;
          if (rgba[(y * c.width + x) * 4] !== expected) incorrect++;
        }
      return incorrect;
    });
  assert.equal(wrong, 0, 'Tous les pixels du damier doivent être reconstitués');
  await button('Annuler la correction').click();
  assert.deepEqual(await pixel(128, 96), [255, 255, 255, 255]);
  assert.deepEqual(errors, []);
  console.log(
    'Zoom, masque, lissage, damier restauré à l’identique, préservation des pixels extérieurs, annulation et PNG vérifiés.',
  );
} finally {
  await browser?.close();
  await server.close();
}
