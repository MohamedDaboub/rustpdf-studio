import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
const server = await createServer({
  cacheDir: 'node_modules/.vite-layers-tests',
  server: { port: 37217, host: '127.0.0.1', strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['svelte', 'fflate', '@tauri-apps/api/core', 'lucide-svelte'],
  },
  plugins: [
    {
      name: 'layers-test',
      resolveId(id) {
        if (id === '/layers-test.js') return id;
      },
      load(id) {
        if (id === '/layers-test.js')
          return "import {mount} from 'svelte';import Layers from '/src/modules/studio/Layers.svelte';mount(Layers,{target:document.body});";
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
  await page.addScriptTag({ type: 'module', url: '/layers-test.js' });
  const reports = await page.evaluate(async () => {
    const { actions } = await import('/src/modules/studio/photos.ts');
    const { unzipSync } = await import('/node_modules/fflate/esm/browser.js');
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 100;
    const ctx = c.getContext('2d');
    const items = new DataTransfer();
    for (const [name, color] of [
      ['base.png', 'red'],
      ['overlay.png', 'blue'],
    ]) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 200, 100);
      if (name === 'overlay.png') {
        ctx.fillStyle = 'lime';
        ctx.fillRect(0, 0, 100, 100);
      }
      items.items.add(
        new File([await new Promise((r) => c.toBlob(r))], name, {
          type: 'image/png',
        }),
      );
    }
    const input = document.querySelector('input[type=file]');
    const sample = items.files[0];
    input.files = items.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const results = [];
    for (const action of actions.slice(1)) {
      const { blob } = await action.run(
        '',
        action.fields.map((f) => f.value),
        [sample, sample],
      );
      const entries = Object.entries(unzipSync(new Uint8Array(await blob.arrayBuffer())));
      if (entries.length !== 2) throw Error('Missing duplicate');
      const image = await createImageBitmap(new Blob([entries[0][1]]));
      results.push([image.width, image.height, entries[0][0].split('.').pop()]);
      image.close();
    }
    return results;
  });
  assert.deepEqual(reports, [
    [180, 90, 'png'],
    [100, 200, 'png'],
    [200, 100, 'webp'],
  ]);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('overlay.png').waitFor();
  const canvas = page.locator('canvas');
  const pixel = async (x, y = 50) =>
    canvas.evaluate((el, [x, y]) => Array.from(el.getContext('2d').getImageData(x, y, 1, 1).data), [x, y]);
  const blue = [0, 0, 255, 255],
    red = [255, 0, 0, 255],
    green = [0, 255, 0, 255];
  assert.deepEqual(await pixel(150), blue);
  await button('Descendre').click();
  assert.deepEqual(await pixel(150), red);
  await button('Monter').click();
  const { x, y, width, height } = await canvas.boundingBox();
  const move = (fraction) => page.mouse.move(x + width * fraction, y + height / 2);
  await move(0.5);
  await page.mouse.down();
  await move(0.75);
  await page.mouse.up();
  assert.deepEqual(await pixel(20), red);
  await button('Ajuster et centrer').click();
  await button('Tampon de duplication').click();
  await canvas.click({ position: { x: width / 4, y: height / 2 } });
  await canvas.click({ position: { x: width * 0.75, y: height / 2 } });
  assert.deepEqual(await pixel(150), green);
  const projectDownload = page.waitForEvent('download');
  await button('Enregistrer le projet').click();
  const project = await projectDownload;
  assert.equal(project.suggestedFilename(), 'montage.calques.zip');
  const buffer = await readFile(await project.path());
  const zip = unzipSync(buffer);
  const json = JSON.parse(strFromU8(zip['montage.json']));
  assert.equal(json.layers.length, 2);
  assert.equal(json.index, 1);
  assert.equal(zip['layers/0.png'].length > 0, true);
  await button('Annuler le trait').click();
  assert.deepEqual(await pixel(150), blue);
  await page.getByLabel(/Opacité/).press('Home');
  assert.deepEqual(await pixel(150), red);
  await page.getByLabel(/Opacité/).press('End');
  await page.getByLabel(/Échelle/).press('Home');
  assert.deepEqual(await pixel(150), red);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exporter en PNG/ }).click();
  const bytes = await readFile(await (await download).path());
  assert.equal(bytes.readUInt32BE(16), 200);
  assert.equal(bytes.readUInt32BE(20), 100);
  await button('Supprimer le calque').click();
  await button('Supprimer le calque').click();
  await canvas.waitFor({ state: 'detached' });
  const open = async (data) =>
    page
      .locator('input[accept=".zip"]')
      .setInputFiles({ name: 'test.calques.zip', mimeType: 'application/zip', buffer: Buffer.from(data) });
  await open(buffer);
  await button('overlay.png').waitFor();
  assert.deepEqual(await pixel(150), green);
  await page.getByLabel('Afficher overlay.png').uncheck();
  assert.deepEqual(await pixel(150), red);
  await open(buffer);
  await button('Annuler').click();
  assert.deepEqual(await pixel(150), red);
  await open(buffer);
  await button('Remplacer le montage').click();
  await page.getByLabel('Afficher overlay.png').evaluate((el) => el.checked);
  await page.waitForFunction(() => document.querySelector('[aria-label="Afficher overlay.png"]')?.checked);
  assert.deepEqual(await pixel(150), green);
  for (const invalid of [
    zipSync({ ...zip, '../unexpected': strToU8('bad') }, { level: 0 }),
    zipSync({ ...zip, 'montage.json': strToU8(JSON.stringify({ ...json, width: 9999999 })) }, { level: 0 }),
    zipSync({ ...zip, 'layers/1.png': strToU8('not an image') }, { level: 0 }),
    buffer.subarray(0, 40),
  ]) {
    await open(invalid);
    await button('Remplacer le montage').click();
    await page.getByText(/Impossible d’ouvrir/).waitFor();
    assert.deepEqual(await pixel(150), green);
  }
  assert.deepEqual(errors, []);
  console.log(
    'Lots ZIP, déplacement, ordre, tampon, annulation, opacité, taille, export PNG, projets modifiables et rejet des archives invalides validés.',
  );
} finally {
  await browser?.close();
  await server.close();
}
