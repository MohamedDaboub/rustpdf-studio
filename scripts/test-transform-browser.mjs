import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const server = await createServer({
  cacheDir: 'node_modules/.vite-transform-check',
  server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: [
      'papaparse',
      'yaml',
      'marked',
      'diff',
      'sql-formatter',
      'prettier/standalone',
      ...['babel', 'estree', 'html', 'postcss', 'graphql', 'markdown'].map((n) => 'prettier/plugins/' + n),
    ],
  },
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage();
  await page.route('**/check.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' }),
  );
  await page.goto(server.resolvedUrls.local[0] + 'check.html');
  const results = await page.evaluate(async () => {
    const { actions } = await import('/src/modules/studio/transform.ts');
    const failures = [];
    let checked = 0;
    for (const action of actions) {
      if (action.name === 'Tester le clavier') continue;
      try {
        const out = await action.run(action.sample ?? '', action.fields?.map((f) => f.value) ?? [], []);
        if (typeof out === 'string' ? !out : !out?.text && !out?.blob?.size) throw Error('Résultat vide');
        checked++;
      } catch (e) {
        failures.push({ name: action.name, error: String(e) });
      }
    }
    return { checked, failures };
  });
  console.log(results);
  assert.deepEqual(results.failures, []);
} finally {
  await browser?.close();
  await server.close();
}
