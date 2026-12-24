import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Exercise the built Svelte app with a deterministic substitute for desktop dialogs and IPC.
// The Rust integration tests independently exercise actual PDF compression.
const server = await preview({ preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  for (const count of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
    const errors = [];
    page.setDefaultTimeout(7500);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await page.addInitScript((count) => {
      window.calls = [];
      window.isTauri = true;
      const descriptor = {
        id: 'pdf.compress',
        name: 'Compresser PDF',
        category: 'pdf',
        icon: 'Minimize2',
        description: 'Compression locale',
        dependencies: [],
        availability: 'ready',
        loaded: true,
      };
      window.__TAURI_INTERNALS__ = {
        transformCallback: () => 1,
        unregisterCallback: () => {},
        metadata: { currentWebview: { label: 'main' }, currentWindow: { label: 'main' } },
        async invoke(cmd, args) {
          switch (cmd) {
            case 'get_settings':
              return { theme: 'dark', language: 'fr', autoCheckUpdates: false };
            case 'get_dashboard_summary':
              return { modules: [descriptor], topTools: [], recentFiles: [], recentProjects: [] };
            case 'list_jobs':
              return [];
            case 'load_module':
              return descriptor;
            case 'plugin:dialog|open':
              return args.options.directory
                ? '/output'
                : Array.from({ length: count }, (_, i) => '/source/' + i + '.pdf');
            case 'plugin:dialog|save':
              return '/output/saved.pdf';
            case 'plugin:path|join':
              return args.paths.join('/');
            case 'pdf_inspect':
              return { fileName: 'exemple.pdf', pageCount: 2, pdfVersion: '1.7', metadata: {} };
            case 'pdf_audit_space':
              return { categories: [] };
            case 'pdf_preview_page':
              return {
                totalPages: 2,
                dataUrl:
                  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="120"%3E%3Crect width="100" height="120" fill="white"/%3E%3C/svg%3E',
              };
            case 'pdf_estimate':
              return null;
            case 'pdf_compress':
              window.calls.push(args);
              return {
                originalBytes: 800000,
                compressedBytes: args.input.includes('1.pdf') ? 260000 : 160000,
                prunedObjects: 0,
                savedPercent: 80,
                outputPath: args.outputPath,
                engineUsed: 'Rust',
              };
          }
        },
      };
    }, count);
    await page.goto(server.resolvedUrls.local[0]);
    await page.getByText('Compresser un PDF', { exact: true }).first().click();
    await page.locator('.drop-btn').click();
    await page.locator('.pv-thumb').waitFor();
    assert.equal(await page.getByRole('radio', { name: /Moyenne/ }).getAttribute('aria-checked'), 'true');
    for (const [label, level] of [['Faible', 'low'], ['Forte', 'extreme'], ['Moyenne', 'recommended']]) {
      await page.getByRole('radio', { name: new RegExp(label) }).click();
      await page.getByText('Valider et exécuter').click();
      await page.waitForFunction(n => window.calls.length === n, count);
      const manual = await page.evaluate(() => window.calls.splice(0));
      assert.ok(manual.every(call => call.level === level && call.targetBytes == null));
      await page.locator('.result-banner').waitFor();
    }
    await page.getByText('Viser une taille par fichier').click();
    await page.getByRole('button', { name: '200 Ko', exact: true }).click();
    await page.getByText('Valider et exécuter').click();
    await page.locator('.result-banner').waitFor();
    if (count === 1) {
      await page.locator('.ba-wrap').waitFor();
      assert.match(await page.locator('.result-banner').innerText(), /Cible atteinte/);
    } else {
      assert.equal(await page.locator('.batch-results button').count(), 2);
      assert.match(await page.locator('.result-banner').innerText(), /1\/2 sous la limite/);
      await page.locator('.batch-results').scrollIntoViewIfNeeded();
    }
    const calls = await page.evaluate(() => window.calls);
    assert.equal(calls.length, count);
    for (const c of calls) {
      assert.equal(c.targetBytes, 200000);
      assert.equal(c.batch, count > 1);
      assert.equal(c.replaceOriginal, false);
      assert.ok(c.outputPath.startsWith('/output/'));
    }
    assert.deepEqual(errors, []);
    await page.screenshot({ path: join(tmpdir(), 'studio094-compression-' + count + '.png') });
    await page.close();
  }
  console.log('Compression UI · single and batch OK');
} finally {
  await browser.close();
  server.httpServer.close();
}
