import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { PDFDocument, PDFName } from 'pdf-lib';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';
import { actions } from '../src/modules/studio/pdfExtras.ts';

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-pdf-extras',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: ['pdfjs-dist'] },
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
  const jpeg = await tab.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ecebca';
    ctx.fillRect(0, 0, 8, 8);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const doc = await PDFDocument.create();
  const first = doc.addPage();
  first.drawText('Bonjour le monde.\nBonne lecture !', {
    x: 25,
    y: 680,
    lineHeight: 40,
  });
  const image = await doc.embedJpg(jpeg);
  first.drawImage(image, { x: 40, y: 50 });
  const second = doc.addPage();
  second.drawImage(image, { x: 40, y: 50 });
  await doc.attach(new TextEncoder().encode('Note'), 'note.txt');
  for (const Subtype of ['Link', 'Watermark', 'Redact', 'Highlight']) {
    const annotation = doc.context.obj({
      Type: 'Annot',
      Subtype,
      Rect: [0, 0, 40, 20],
    });
    first.node.addAnnot(doc.context.register(annotation));
  }
  const bytes = await doc.save();
  const file = new File([bytes], 'test.pdf');
  const run = (name, f = file) => actions.find((a) => a.name.startsWith(name)).run('', [], [f]);
  const report = await run('Analyser');
  assert.match(report.text, /Pièces jointes/);
  assert.match(report.text, /Contenu des pages/);
  assert.equal(report.text.match(/DCTDecode/g).length, 1);
  const zip = await run('Extraire');
  const files = Object.values(unzipSync(new Uint8Array(await zip.blob.arrayBuffer())));
  assert.equal(files.length, 1);
  assert.equal(Buffer.from(files[0]).toString('base64'), jpeg);
  const wrapped = await PDFDocument.load(bytes);
  const original = wrapped.context.lookup(image.ref);
  const replacement = wrapped.context.stream(Buffer.from(jpeg, 'base64').toString('hex') + '>', {
    Type: 'XObject',
    Subtype: 'Image',
    Filter: ['ASCIIHexDecode', 'DCTDecode'],
    Width: 8,
    Height: 8,
    ColorSpace: 'DeviceRGB',
    BitsPerComponent: 8,
  });
  assert.ok(original);
  wrapped.context.assign(image.ref, replacement);
  const archive = await run('Extraire', new File([await wrapped.save()], 'hex.pdf'));
  const [unwrapped] = Object.values(unzipSync(new Uint8Array(await archive.blob.arrayBuffer())));
  assert.equal(Buffer.from(unwrapped).toString('base64'), jpeg);
  assert.match((await run('Inventaire')).text, /Watermark × 1/);
  const out = await run('Retirer');
  const result = await PDFDocument.load(await out.blob.arrayBuffer());
  const list = result.getPage(0).node.Annots();
  assert.deepEqual(
    list.asArray().map((_, i) => list.lookup(i).lookup(PDFName.of('Subtype')).decodeText()),
    ['Link', 'Redact', 'Highlight'],
  );
  await assert.rejects(run('Retirer', new File([out.blob], 'resultat.pdf')), /Aucune annotation/);
  doc.context.register(doc.context.obj({ Type: 'Sig', ByteRange: [0, 12, 14, 96] }));
  await assert.rejects(run('Retirer', new File([await doc.save()], 'signe.pdf')), /signé/);

  const words = await tab.evaluate(
    async (data) => {
      const { actions } = await import('/src/modules/studio/pdfExtras.ts');
      const file = new File([new Uint8Array(data)], 'test.pdf');
      return actions.find((a) => a.name.startsWith('Compter')).run('', [], [file]);
    },
    [...bytes],
  );
  assert.match(words.text, /5 mots · 2 phrases · 2 lignes/);
  assert.match(words.text, /Page 2   Aucun texte extractible/);
  assert.deepEqual(external, []);
  console.log('5 outils PDF vérifiés, sans requête externe.');
} finally {
  await browser?.close();
  await server.close();
}
