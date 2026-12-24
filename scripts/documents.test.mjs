import { test } from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { unzipSync } from 'fflate';

registerHooks({
  resolve(id, context, next) {
    if (id === './types' && context.parentURL?.includes('/studio/')) id += '.ts';
    return next(id, context);
  },
});
const { actions } = await import('../src/modules/studio/documents.ts');
const { actions: more } = await import('../src/modules/studio/extras.ts');
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
for (const n of [1, 2, 3]) {
  const page = doc.addPage([300 + n, 500]);
  page.drawText('Page ' + n, { font, size: 24, x: 40, y: 350 });
}
const a = new File([await doc.save()], 'test.pdf');
const b = new File(['Bonjour'], 'note.txt');
const run = (item, files, values) => item.run('', values || item.fields?.map((f) => f.value) || [], files);
for (const item of actions.filter((a) => a.family === 'PDF' && a.name !== 'Lire et présenter un PDF')) {
  test(item.name, async () => {
    const result = await run(item, item.multiple ? [a, a] : [a]);
    if (typeof result === 'string') {
      assert.ok(result.length);
      return;
    }
    const out = await PDFDocument.load(await result.blob.arrayBuffer());
    const count = out.getPageCount();
    const expected = new Map([
      ['Dupliquer une page', 4],
      ['Entrelacer plusieurs PDF', 6],
      ['Planche de pages', 2],
      ['Livret à plier', 2],
      ['Extraire les pages paires ou impaires', 2],
    ]);
    assert.equal(count, expected.get(item.name) ?? 3);
    if (item.name === 'Inverser les pages')
      assert.deepEqual(
        out.getPages().map((p) => p.getWidth()),
        [303, 302, 301],
      );
  });
}
test('ZIP creation and selected extraction', async () => {
  const zip = await run(
    actions.find((x) => x.name === 'Créer une archive ZIP'),
    [a, b],
  );
  const raw = new Uint8Array(await zip.blob.arrayBuffer());
  assert.equal(Object.keys(unzipSync(raw)).length, 2);
  const result = await run(
    actions.find((x) => x.name === 'Parcourir une archive ZIP'),
    [new File([raw], 'test.zip')],
    ['note.txt'],
  );
  assert.equal(await result.blob.text(), 'Bonjour');
});
test('OpenPGP file and text round trips', async () => {
  for (const files of [false, true]) {
    const [encrypt, decrypt] = more.filter((x) => x.name.endsWith('(OpenPGP)') && !!x.files === files);
    const phrase = crypto.randomUUID();
    const message = 'Vérification locale.';
    const cipher = await encrypt.run(message, [phrase, phrase], [b]);
    if (files) {
      const result = await run(decrypt, [new File([cipher.blob], 'test.pgp')], [phrase]);
      assert.equal(await result.blob.text(), 'Bonjour');
    } else assert.equal(await decrypt.run(cipher, [phrase], []), message);
  }
});
