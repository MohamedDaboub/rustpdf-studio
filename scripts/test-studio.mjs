import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { PDFDocument, StandardFonts, decodePDFRawStream } from 'pdf-lib';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
const config = JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
const server = await preview({
  preview: {
    headers: { 'Content-Security-Policy': config.app.security.csp },
    port: 0,
    strictPort: false,
    host: '127.0.0.1',
  },
});

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 200));
  });
  const remote = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (['https:', 'http:'].includes(url.protocol) && url.hostname !== '127.0.0.1') {
      remote.push(url.origin);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('nav').getByText('Tous les outils').click();
  await page.locator('.catalog-search input').fill('Formater le JSON');
  const result = page.getByRole('button', { name: 'Formater le JSON', exact: true });
  assert.equal(await result.locator('svg').count(), 1);
  await result.click();
  await page.getByRole('heading', { name: 'Formater le JSON' }).waitFor();
  await page.locator('.studio header button').first().click();
  await page.locator('.studio .entry').first().waitFor();
  const names = await page.locator('.open').allTextContents();
  console.log(
    names.length,
    'actions',
    names.filter((n, i) => names.indexOf(n) !== i),
  );
  console.log(await page.locator('.studio h2').allTextContents());
  await page.screenshot({ path: join(tmpdir(), 'studio094.png') });
  const choose = async (name) => page.getByRole('button', { name, exact: true }).first().click();
  const back = () => page.locator('.studio header button').first().click();
  await choose('Favori · Formater le JSON');
  await choose('Favoris');
  await choose('Formater le JSON');
  await page.locator('textarea').fill('{"x":4}');
  await choose('Exécuter');
  await page.locator('pre').waitFor();
  assert.equal(JSON.parse(await page.locator('pre').textContent()).x, 4);
  await back();
  await choose('Tous');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const s of ['Bonjour', 'Studio']) doc.addPage().drawText(s, { font, size: 24, x: 30, y: 500 });
  const buffer = Buffer.from(await doc.save());
  const fixture = { name: 'demo.pdf', mimeType: 'application/pdf', buffer };
  await choose('Modifier une ligne de texte PDF');
  await page.locator('.studio input[type=file]').first().setInputFiles(fixture);
  await choose('Bonjour');
  await page.getByLabel('Nouveau texte').fill('Salut');
  await choose('Appliquer');
  await choose('Suivante');
  await choose('Studio');
  await page.getByLabel('Nouveau texte').fill('مرحبا');
  await choose('Appliquer');
  const correction = page.waitForEvent('download');
  await choose('Exporter la copie (2)');
  const edited = await PDFDocument.load(await readFile(await (await correction).path()));
  assert.equal(edited.getPageCount(), 2);
  const content = (n) => edited.getPage(n).node.Contents().asArray()
    .map((ref) => Buffer.from(decodePDFRawStream(edited.context.lookup(ref)).decode()).toString()).join(' ');
  assert.match(content(0), /53616C7574/i);
  assert.match(content(1), / Do/);
  await back();
  await choose('Calculatrice graphique');
  await page.getByLabel('Courbes des fonctions').waitFor();
  await back();
  await choose('Restaurer une zone sur plusieurs pages PDF');
  await page.locator('.studio input[type=file]').first().setInputFiles(fixture);
  await page.locator('.studio canvas').first().waitFor();
  await back();
  await choose('Inverser les pages');
  await page.locator('.studio input[type=file]').first().setInputFiles(fixture);
  await choose('Exécuter');
  await page.getByText('2 page(s)', { exact: true }).waitFor();
  const download = page.waitForEvent('download');
  await choose('Enregistrer');
  assert.equal((await download).suggestedFilename(), 'document.pdf');
  await back();
  await choose('Lire et présenter un PDF');
  await page.locator('.studio input[type=file]').first().setInputFiles(fixture);
  await page.locator('canvas').first().waitFor();
  await page.locator('input[aria-label="Recherche"]').fill('Studio');
  await choose('Analyser');
  await page.getByText(/1 page\(s\) trouv/).waitFor();
  await page.getByText('2 / 2', { exact: false }).first().waitFor();
  await page.screenshot({ path: join(tmpdir(), 'studio094-reader.png') });
  await page.getByLabel('Annotation', { exact: true }).selectOption('Texte');
  await page.locator('.overlay.drawing').click({ position: { x: 140, y: 200 } });
  const annotated = page.waitForEvent('download');
  await choose('Exporter le PDF annoté');
  const copy = await annotated;
  assert.equal(copy.suggestedFilename(), 'annote.pdf');
  const bytes = await readFile(await copy.path());
  const marked = await PDFDocument.load(bytes);
  assert.equal(marked.getPageCount(), 2);
  assert.ok(
    marked
      .getPage(1)
      .node.Resources()
      .has((await import('pdf-lib')).PDFName.of('XObject')),
  );
  if (process.env.STUDIO_TEST_PREVIEW) await writeFile(process.env.STUDIO_TEST_PREVIEW, bytes);
  await back();
  await choose('Dessin pixel par pixel');
  await page.locator('.studio canvas').click();
  const image = page.waitForEvent('download');
  await page.getByText('Exporter en PNG', { exact: false }).first().click();
  assert.equal((await image).suggestedFilename(), 'pixel-art.png');
  await back();
  await choose('Tableur CSV, TSV et JSON');
  await choose('Exemple');
  await choose('Retirer les doublons');
  assert.equal(await page.locator('tbody tr').count(), 3);
  await page.getByLabel('Quantité ligne 1', { exact: true }).fill('19');
  const data = page.waitForEvent('download');
  await choose('JSON');

  const rows = JSON.parse(await readFile(await (await data).path(), 'utf8'));
  assert.equal(rows[0].Quantité, '19');
  await back();
  await choose('Tester le clavier');
  await choose('Activer la zone de test');
  await page.keyboard.press('a');
  await page.locator('dd').getByText('KeyA').waitFor();
  await back();
  await choose('Joindre un fichier à un PDF');
  const note = { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('local') };
  await page.locator('.studio input[type=file]').first().setInputFiles([fixture, note]);
  await choose('Exécuter');
  const attached = page.waitForEvent('download');
  await choose('Enregistrer');
  const combined = await readFile(await (await attached).path());
  await back();
  await choose('Extraire les pièces jointes PDF');
  await page
    .locator('.studio input[type=file]')
    .first()
    .setInputFiles({ ...fixture, buffer: combined });
  await choose('Exécuter');
  const extracted = page.waitForEvent('download');
  await choose('Enregistrer');
  const archive = unzipSync(await readFile(await (await extracted).path()));
  assert.equal(new TextDecoder().decode(archive['1-note.txt']), 'local');
  await back();
  await page.keyboard.press('Control+k');
  await page.locator('.palette-input').fill('Formater le JSON');
  await page.locator('.palette-results').getByText('Formater le JSON', { exact: true }).click();
  await page.locator('.studio h1').filter({ hasText: 'Formater le JSON' }).waitFor();
  await back();
  await choose('Tester avec une expression régulière');
  await page.locator('textarea').fill('0123');
  await choose('Exécuter');
  await page.locator('pre').waitFor();
  assert.match(await page.locator('pre').textContent(), /0123/);
  for (const [name, input] of [
    ['HEIC et HEIF vers JPG ou PNG', process.env.STUDIO_HEIC],
    ['AVIF vers PNG ou JPG', process.env.STUDIO_AVIF],
  ]) {
    if (!input) continue;
    await back();
    await choose(name);
    await page.locator('.studio input[type=file]').first().setInputFiles(input);
    await choose('Exécuter');
    await page.locator('.studio img,.studio [role=alert]').first().waitFor();
    assert.equal(
      await page.locator('.studio [role=alert]').count(),
      0,
      await page.locator('.studio').innerText(),
    );
    const size = await page.locator('.studio img').evaluate(async (img) => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
    console.log(name, size);
    assert.ok(size.every((n) => n > 0));
  }
  await back();
  await choose('Chiffrer du texte (OpenPGP)');
  await page.locator('textarea').fill('Message de test');
  const phrase = crypto.randomUUID();
  await page.locator('input[type=password]').first().fill(phrase);
  await page.locator('input[type=password]').last().fill(phrase);
  await choose('Exécuter');
  const cipher = await page.locator('pre').textContent();
  await back();
  await choose('Déchiffrer du texte (OpenPGP)');
  await page.locator('textarea').fill(cipher);
  await page.locator('input[type=password]').fill(phrase);
  await choose('Exécuter');
  assert.equal(await page.locator('pre').textContent(), 'Message de test');
  await back();
  await choose('Console JavaScript locale');
  await page
    .locator('textarea')
    .fill('console.log(typeof document, typeof fetch, typeof __TAURI_INTERNALS__); 6 * 7');
  await choose('Exécuter');
  await page.locator('.studio pre, .studio [role=alert]').first().waitFor();
  assert.equal(
    await page.locator('.studio [role=alert]').count(),
    0,
    await page.locator('.studio').innerText(),
  );
  assert.equal(await page.locator('pre').textContent(), 'undefined undefined undefined\n42');
  await page.locator('textarea').fill('while (true) {}');
  await choose('Exécuter');
  await page.locator('.studio [role=alert]').first().waitFor();
  await back();
  await choose('Créer une configuration TOTP de test');
  await choose('Exécuter');
  await page.locator('.studio img').waitFor();
  assert.match(await page.locator('pre').textContent(), /^\d{6} ·/);
  await back();
  await choose('Générer une requête cURL');
  await choose('Exemple');
  await choose('Exécuter');
  const curl = await page.locator('pre').textContent();
  await back();
  await choose('Convertir une commande cURL');
  await page.locator('textarea').fill(curl);
  await choose('Exécuter');
  assert.match(await page.locator('pre').textContent(), /fetch\("https:\/\/example.org\/documents"/);
  await back();
  await choose('Éditeur et explorateur JSON');
  await page.getByLabel('Source JSON').waitFor();
  await back();
  await choose('Éditeur de calques');
  await page.getByText('Ouvrir un projet', { exact: true }).waitFor();
  await back();
  await choose('Effacer une zone par restauration');
  await page.locator('.studio input[type=file]').first().waitFor({ state: 'attached' });
  await back();
  await choose('Rendre un PDF recherchable (OCR)');
  await page.getByText(/Ouvrez l.application de bureau pour utiliser Tesseract/).waitFor();
  await back();
  await choose('Rechercher dans plusieurs PDF');
  await page.locator('.studio input[type=file]').first().setInputFiles(fixture);
  await page.getByLabel('Texte à retrouver').fill('BonJour');
  await choose('Exécuter');
  assert.match(await page.locator('.studio pre').textContent(), /p\. 1 · Bonjour/);
  assert.deepEqual(remote, []);
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(errors, []);
  console.log('Studio UI checks passed.');
} finally {
  await browser.close();
  server.httpServer.close();
}
