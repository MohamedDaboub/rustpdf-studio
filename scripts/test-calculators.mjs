import { registerHooks } from 'node:module';
import { strict as assert } from 'node:assert';
import { PDFDocument } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';

// Resolve the project's extension-free TypeScript imports with Node 24.
registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier === './types' && context.parentURL?.endsWith('/calculate.ts') ? './types.ts' : specifier,
      context,
    );
  },
});
const { actions } = await import('../src/modules/studio/calculate.ts');
const counts = {};
const run = (name, ...args) => actions.find((x) => x.name === name).run('', args, []);
const names = new Set();
let checked = 0;
for (const item of actions) {
  assert(!names.has(item.name), item.name);
  names.add(item.name);
  counts[item.family] = (counts[item.family] ?? 0) + 1;
  if (item.files || item.name.startsWith('Code-barres') || item.name.startsWith('Minuteur')) continue;
  const values = item.fields?.map((f) => f.value) ?? [];
  if (item.name.endsWith('en PDF')) {
    values.splice(
      0,
      3,
      'Atelier des Érables, 8 rue des Prés, 75000 Paris',
      'Studio du Parc, 3 place du Marché, 59000 Lille',
      '2026-003',
    );
    values[5] = 'Merci pour votre confiance.';
  }
  if (item.name.startsWith('QR code')) values.splice(0, 2, 'Réseau', 'Essai');
  const out = await item.run(item.sample ?? '', values, []);
  if (out.blob?.type === 'application/pdf') {
    const pdf = await PDFDocument.load(await out.blob.arrayBuffer());
    assert.equal(pdf.getPageCount(), 1);
    if (item.name === 'Facture en PDF') {
      assert.match(out.text, /318,60/);
      if (process.env.CALCULATOR_PDF_PREVIEW)
        await writeFile(process.env.CALCULATOR_PDF_PREVIEW, new Uint8Array(await out.blob.arrayBuffer()));
      const long = await item.run((item.sample + '\n').repeat(25), values, []);
      const doc = await PDFDocument.load(await long.blob.arrayBuffer());
      assert(doc.getPageCount() >= 3);
    }
  } else if (out.blob?.type.startsWith('text/csv')) {
    const csv = await out.blob.text();
    assert(csv.split('\r\n').length > 2);
    if (item.name.startsWith('Échéancier')) assert.match(csv, /;0,00$/);
  } else if (out.blob) assert.match(await out.blob.text(), /<svg/);
  else assert(typeof out === 'string' && out.length && !/NaN|Infinity|undefined/.test(out), item.name);
  checked++;
}
assert.equal(await run('Calculatrice scientifique', 'sqrt(81) + sin(pi/2)'), '10');
await assert.rejects(run('Calculatrice scientifique', 'import(1)'));
assert.match(run('Convertir · Température', '32', '°F'), /^0 °C/);
assert.match(run('Semaine ISO', '2021-01-01'), /2020-W53/);
assert.match(run('Marge brute et taux de marque', '75', '100'), /25 %/);
assert.equal(run('Écrire un nombre en lettres', '98000'), 'quatre-vingt-dix-huit mille');
assert.equal(run('Calcul de fractions', '1', '3', '+', '1', '2'), '5/6 ≈ 0,8333333333');
assert.throws(() => run('Calcul de fractions', '1', '3', '÷', '0', '2'));
assert.throws(() => run('Factorielle', '-1'));
console.log({ counts, checked });
