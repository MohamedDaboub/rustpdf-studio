import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { PDFDocument, degrees } from 'pdf-lib';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { mkdtemp, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';

const bundled = process.platform === 'win32' && process.arch === 'x64';
const server = await createServer({
  configFile: false,
  plugins: [
    {
      name: 'ocr-test',
      resolveId(id) {
        if (id === '/test-entry.js') return id;
      },
      load(id) {
        if (id === '/test-entry.js')
          return "export {getDocument} from 'pdfjs-dist';export * from '/src/modules/studio/ocr.ts'";
      },
    },
  ],
  cacheDir: 'node_modules/.vite-ocr-test',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['pdfjs-dist', 'pdf-lib', '@tauri-apps/api/core', 'franc-min'],
  },
});
const dir = await mkdtemp(join(tmpdir(), 'studio-ocr-'));
let browser;
try {
  const tesseract = bundled ? join(dir, 'tesseract.exe') : process.env.TESSERACT_PATH || 'tesseract';
  if (bundled) {
    const files = unzipSync(await readFile('src-tauri/resources/ocr-win-x64.zip'));
    for (const [file, bytes] of Object.entries(files)) {
      if (/^[a-zA-Z0-9._+-]+\.(exe|dll)$/.test(file)) await writeFile(join(dir, file), bytes);
    }
    await writeFile(join(dir, 'pdf.ttf'), files['tessdata/pdf.ttf']);
  } else {
    const modelPath = execFileSync(tesseract, ['--list-langs'], { encoding: 'utf8' }).split('"')[1];
    await copyFile(join(modelPath, 'pdf.ttf'), join(dir, 'pdf.ttf'));
  }
  for (const code of ['fra', 'eng', 'ara']) {
    const data = await readFile(
      'node_modules/@tesseract.js-data/' + code + '/4.0.0_best_int/' + code + '.traineddata.gz',
    );
    await writeFile(join(dir, code + '.traineddata'), gunzipSync(data));
  }
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const tab = await browser.newPage();
  const local = server.resolvedUrls.local[0];
  const remote = [];
  await tab.route('**/*', (route) => {
    const url = route.request().url();
    if (url === local) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (url.startsWith(local)) return route.continue();
    remote.push(url);
    return route.abort();
  });
  await tab.goto(local);
  for (const [language, phrase, expected] of [
    ['eng', 'Local document processing', /document processing/i],
    ['fra', 'Une bibliothèque française', /bibliothèque française/i],
    ['ara', 'اللغة العربية', /العربية/],
  ]) {
    const data = await tab.evaluate((phrase) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '62px Arial';
      ctx.direction = /\p{Script=Arabic}/u.test(phrase) ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'black';
      ctx.fillText(phrase, 800, 148);
      return canvas.toDataURL('image/png').split(',')[1];
    }, phrase);
    const text = execFileSync(tesseract, ['stdin', 'stdout', '--tessdata-dir', '.', '-l', language, '--psm', '7'], {
      input: Buffer.from(data, 'base64'), cwd:dir, encoding:'utf8',
      env: bundled ? { ...process.env, PATH:dir, TESSDATA_PREFIX:dir } : process.env,
    });
    console.log(language, text.trim());
    assert.match(text, expected);
  }
  const scan = await tab.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1200, 600);
    ctx.fillStyle = '#111';
    ctx.font = '90px Arial';
    ctx.fillText('STUDIO DOCUMENT', 75, 230);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(scan);
  doc.addPage([600, 300]).drawImage(image, { x: 0, y: 0, width: 600, height: 300 });
  doc.addPage([600, 300]).drawText('Page existante', { x: 40, y: 200 });
  const rotated = doc.addPage([300, 600]);
  rotated.setRotation(degrees(90));
  rotated.drawImage(image, { x: 300, y: 0, width: 600, height: 300, rotate: degrees(90) });
  let calls = 0;
  await tab.exposeFunction('ocrPage', (png, lang, dpi) => {
    calls++;
    const input = Buffer.from(png, 'base64');
    return execFileSync(
      tesseract,
      [
        'stdin',
        'stdout',
        '--tessdata-dir',
        '.',
        '-l',
        lang,
        '--dpi',
        String(dpi),
        '-c',
        'textonly_pdf=1',
        '-c',
        'tessedit_create_pdf=1',
      ],
      { input, cwd: dir, env: bundled ? { ...process.env, PATH: dir, TESSDATA_PREFIX: dir } : process.env },
    ).toString('base64');
  });
  const checks = await tab.evaluate(
    async (encoded) => {
      const { makeSearchable, readText, getDocument, detectPageLanguage } = await import('/test-entry.js');
      const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      const file = new File([decode(encoded)], 'scan.pdf');
      const run = async (data, lang, dpi) => {
        const base = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result.split(',')[1]);
          r.readAsDataURL(new Blob([data]));
        });
        return decode(await window.ocrPage(base, lang, dpi)).buffer;
      };
      const signal = new AbortController().signal;
      const output = await makeSearchable(file, 'auto', 200, true, signal, () => {}, run);
      const read = async (blob) => {
        const task = getDocument({ data: await blob.arrayBuffer(), useSystemFonts: true, useWasm: false });
        const doc = await task.promise;
        const text = [],
          pixels = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const p = await doc.getPage(n);
          text.push(await readText(p));
          const viewport = p.getViewport({ scale: 1 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await p.render({ canvas, viewport }).promise;
          pixels.push(canvas.toDataURL());
        }
        await task.destroy();
        return { text, pixels };
      };
      const before = await read(file);
      const after = await read(output.pdf);
      const again = await makeSearchable(
        new File([output.pdf], 'second.pdf'),
        'fra',
        150,
        true,
        signal,
        () => {},
        run,
      );
      return {
        languages: await Promise.all(
          [
            'Les habitants se retrouvent chaque semaine sur la place de la mairie pour organiser ensemble un marché de produits locaux.',
            'This document explains how to work with multiple files and how to save a new document on your computer without changing the original.',
            'تتم معالجة الملفات على هذا الحاسوب فقط من دون الحاجة إلى الاتصال بالإنترنت',
            'Bonjour tout le monde هذا مثال لاختبار اللغة العربية',
          ].map(detectPageLanguage),
        ),
        text: after.text,
        same: JSON.stringify(before.pixels) === JSON.stringify(after.pixels),
        added: output.added,
        skipped: output.skipped,
        second: again.skipped,
      };
    },
    Buffer.from(await doc.save()).toString('base64'),
  );
  assert.equal(checks.added, 2);
  assert.deepEqual(checks.languages, ['fra', 'eng', 'ara', 'fra+eng+ara']);
  assert.equal(checks.skipped, 1);
  assert.equal(checks.second, 3);
  assert.equal(calls, 2);
  assert.equal(checks.same, true);
  assert.match(checks.text[0], /STUDIO/);
  assert.match(checks.text[1], /existante/);
  assert.match(checks.text[2], /STUDIO/);
  assert.deepEqual(remote, []);
  console.log(checks);
} finally {
  await browser?.close();
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
