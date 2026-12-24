import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const server = await createServer({
  cacheDir: 'node_modules/.vite-graph-tests',
  server: { host: '127.0.0.1', port: 37235, strictPort: false, hmr: false },
  optimizeDeps: { noDiscovery: true, include: ['svelte', 'mathjs', '@tauri-apps/api/core', 'lucide-svelte'] },
  plugins: [
    {
      name: 'graph-test',
      resolveId(id) {
        if (id === '/graph-test.js') return id;
      },
      load(id) {
        if (id === '/graph-test.js')
          return "import {mount} from 'svelte';import G from '/src/modules/studio/Graph.svelte';mount(G,{target:document.body});";
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const tab = await browser.newPage();
  tab.setDefaultTimeout(20000);
  const errors = [];
  tab.on('pageerror', (err) => errors.push(err.message));
  await tab.route('**/test.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await tab.goto(server.resolvedUrls.local[0] + 'test.html');
  await tab.addScriptTag({ type: 'module', url: '/graph-test.js' });
  const button = (name) => tab.getByRole('button', { name, exact: true });
  await button('Exporter le CSV').waitFor();
  assert.equal(await tab.locator('tbody tr').count(), 25);
  assert.equal(await tab.locator('tbody tr').nth(12).innerText(), '0\t0\t1');
  const f = tab.getByLabel('f(x)', { exact: true });
  const g = tab.getByLabel(/g\(x\)/);
  await f.fill('x^2+2');
  await g.fill('sqrt(x)');
  await tab.getByLabel('Intervalles du tableau').fill('12');
  await button('Tracer').click();
  assert.equal(await tab.locator('tbody tr').count(), 13);
  assert.equal(await tab.locator('tbody tr').first().innerText(), '-6\t38\t—');
  await tab.getByLabel('Évaluer en x').fill('4');
  assert.deepEqual(await tab.locator('output').allInnerTexts(), ['f(x) = 18', 'g(x) = 2']);
  const download = async (name) => {
    const promise = tab.waitForEvent('download');
    await button(name).click();
    return readFile(await (await promise).path());
  };
  const png = await download('Exporter le PNG');
  assert.equal(png.readUInt32BE(16), 1190);
  assert.equal(png.readUInt32BE(20), 570);
  const csv = (await download('Exporter le CSV')).toString('utf8');
  assert.equal(csv.split('\n')[1], '-6;38;');
  assert.equal(csv.split('\n')[7], '0;2;0');
  await f.fill('abc(x)');
  await button('Tracer').click();
  await tab.getByRole('alert').waitFor();
  assert.ok(await button('Exporter le CSV').isHidden());
  const css = await tab.evaluate(async () => {
    const { actions } = await import('/src/modules/studio/cssNoise.ts');
    const [noise, convert] = actions;
    const params = noise.fields.map((f) => f.value);
    const a = await noise.run('', params, []);
    const b = await noise.run('', params, []);
    const src = /url\("([^"]+)"\)/.exec(a.text)[1];
    const png = await (await fetch(src)).blob();
    const texture = await convert.run('', ['Couvrir'], [new File([png], 'test.png')]);
    let invalid = false;
    try {
      await convert.run('', ['Couvrir'], [new File(['no'], 'test.png')]);
    } catch {
      invalid = true;
    }
    return [
      invalid,
      a.filename === 'texture.css',
      a.text === b.text,
      a.text.startsWith('.texture'),
      (await a.blob.text()) === a.text,
      texture.text.includes('background-size: cover'),
      texture.text.includes('data:image/png;base64,'),
    ];
  });
  assert.deepEqual(css, new Array(7).fill(true));
  assert.deepEqual(errors, []);
  console.log('Tracé, valeurs, PNG, CSV, bruit CSS et import de texture PNG validés.');
} finally {
  await browser?.close();
  await server.close();
}
