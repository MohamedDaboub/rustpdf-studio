import { registerHooks } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.includes('/modules/studio/') && /^\.\/\w+$/.test(id)) id += '.ts';
    return next(id, context);
  },
});
const { actions } = await import('../src/modules/studio/catalog.ts');
const read = (file) => readFile(new URL('../' + file, import.meta.url), 'utf8');
const { version } = JSON.parse(await read('package.json'));
const registry = await read('src-tauri/src/modules/mod.rs');
const native = [...registry.matchAll(/id:\s*"([^"]+)",\s*name:\s*"([^"]+)"/g)].map(([, id, name]) => ({
  id,
  name,
}));
assert.equal(native.length, registry.match(/desc\(DescSpec\s*\{/g).length, 'Registre incomplet');
const studio = await read('src/modules/studio/Studio.svelte');
const shortcuts = new Set(
  [...studio.matchAll(/'([a-z]+\.[a-z_]+)'/g)].map((m) => m[1]).filter((x) => !x.startsWith('studio.')),
);
assert.deepEqual(shortcuts, new Set(native.map((m) => m.id)), 'Raccourcis à vérifier');
assert.equal(new Set(actions.map((x) => x.name)).size, actions.length, 'Deux actions portent le même nom');
const routes = new Set([...actions, ...native].map((x) => x.name));
const guide = await read('docs/CORRESPONDANCES.md');
const references = [...guide.matchAll(/^\| ([^|]+) \| ([^|]+) \|.*$/gm)]
  .filter(([, label]) => label !== 'Repère' && label !== '---');
assert.equal(references.length, 552, 'Guide de correspondance incomplet');
assert.equal(new Set(references.map(([, label]) => label)).size, references.length, 'Repère en double');
for (const [, label, name] of references) {
  assert.ok(routes.has(name), 'Outil manquant dans le guide pour ' + label + ' — ' + name);
}
const groups = Object.groupBy(actions, (a) => a.family);
const heading =
  '# Atelier local de RustPDF Studio ' +
  version +
  '\n\n' +
  actions.length +
  ' entrées dans ' +
  Object.keys(groups).length +
  ' familles. Les ' +
  native.length +
  ' modules natifs figurent en fin de page. Plusieurs usages existent dans les deux listes.\n\n' +
  'Utilisez **Ctrl + K** pour ouvrir un outil par son nom. Dans l’atelier, le filtre **Tous** permet aussi de trouver les modules natifs par usage, par exemple « PDF taille cible », « JPG vers WebP » ou « rotation vidéo ». Les dépendances facultatives sont indiquées dans le [README](../README.md).\n\n';
const contents = Object.entries(groups)
  .map(
    ([name, items]) =>
      '## ' + name + ' (' + items.length + ')\n\n' + items.map((item) => '- ' + item.name).join('\n'),
  )
  .join('\n\n');
const modules =
  '\n\n## Modules natifs\n\n' + native.map((m) => '- ' + m.name + ' (`' + m.id + '`)').join('\n');
await writeFile(new URL('../docs/ATELIER.md', import.meta.url), heading + contents + modules + '\n');
console.log(heading);
