import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';

const read = (file) => readFile(new URL('../' + file, import.meta.url));
const exe = await read('src-tauri/target/release/rustpdf-studio.exe');
const index = await read('src-tauri/resources/engines.json');
assert.ok(exe.includes(index), 'Le programme et les archives de moteurs proviennent de versions différentes.');
const archive = await read('src-tauri/resources/ocr-win-x64.zip');
const fingerprint = createHash('sha256').update(archive).digest('hex');
assert.equal(fingerprint, '62b6d4d01331131c04b5dc93eee82eaa7dcd7e7109562521602a207e52ab7a01',
  'Archive OCR modifiée, vérifier la distribution avant de mettre à jour son empreinte.');
assert.ok(exe.includes(archive), 'Moteur OCR absent de l’exécutable');
const required = ['tesseract.exe', 'tessdata/pdf.ttf', 'doc/LICENSE', 'doc/AUTHORS'];
const entries = unzipSync(archive, { filter: (entry) => required.includes(entry.name) });
for (const name of required) assert.ok(entries[name]?.length, name + ' absent');
for (const lang of ['fra', 'eng', 'ara']) {
  const model = await read('node_modules/@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz');
  assert.ok(exe.includes(model), 'Modèle OCR absent pour ' + lang);
}
