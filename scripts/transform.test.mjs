import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actions } from '../src/modules/studio/transform.ts';

async function run(name, source = '', values) {
  const item = actions.find((a) => a.name === name);
  assert.ok(item, name);
  return item.run(source, values ?? item.fields?.map((f) => f.value) ?? [], []);
}

test('Action names are unique', () => {
  assert.equal(new Set(actions.map((a) => a.name)).size, actions.length);
});

test('Text conversions preserve UTF-8 accents, emoji and embedded zero bytes', async () => {
  const text = 'Été 🦋\0\nالسَّلَام';
  for (const name of ['hexadécimal', 'octal', 'binaire', 'décimal']) {
    const encoded = await run('UTF-8 vers ' + name, text);
    assert.equal(await run('Décoder des octets en ' + name, encoded), text);
  }
  assert.equal(await run('Décoder le Base64', await run('Encoder en Base64', text)), text);
  assert.equal(await run('Encoder en Base32', 'foobar'), 'MZXW6YTBOI======');
  await assert.rejects(run('Décoder des octets en hexadécimal', '0G'));
});

test('CSV preserves delimiter, embedded newline, quotes and accented fields', async () => {
  const src = 'nom;ville;note\r\n"Éloïse; A";Lyon;"ligne 1\r\nligne ""2"""';
  const json = await run('CSV vers JSON', src);
  assert.deepEqual(JSON.parse(json), [{ nom: 'Éloïse; A', ville: 'Lyon', note: 'ligne 1\r\nligne "2"' }]);
  const csv = await run('JSON vers CSV', json, ['Point-virgule']);
  assert.equal(await run('CSV vers JSON', csv), json);
  await assert.rejects(run('CSV vers JSON', 'A,A\n1,2'), /uniques/);
  await assert.rejects(run('CSV vers JSON', 'A,B\n1,2,3'), /incohérent/);
});

test('JSON paths distinguish numbers, object keys, nulls and empty arrays', async () => {
  const json = '{"x.y":[{"0":{"a/b":null}},[],{}],"__proto__":{"customFlag":true}}';
  const flat = await run('Aplatir le JSON', json);
  assert.deepEqual(JSON.parse(await run('Reconstruire le JSON aplati', flat)), JSON.parse(json));
  assert.equal({}.customFlag, undefined);
  assert.equal(await run('Lire un chemin JSON', json, ['/x.y/0/0/a~1b']), 'null');
  await assert.rejects(run('Reconstruire le JSON aplati', '{"[123456789]":0}'));
  await assert.rejects(run('Lire un chemin JSON', json, ['toString']));
});

test('Data statistics and grouping produce expected results', async () => {
  assert.equal(await run('Percentile par interpolation', '5 7 11 15', ['50']), '9');
  assert.equal(JSON.parse(await run('Statistiques et écart-type', '1 2 3 4')).moyenne, 2.5);
  assert.equal(await run('Supprimer les lignes en double', 'a\nb\na\nC'), 'a\nb\nC');
  assert.equal(await run('Calculer les droits chmod', '754'), 'rwxr-xr--');
  assert.equal(await run('Calculer les droits chmod', 'rwxr-xr--'), '754');
});

test('Development and security output formats', async () => {
  assert.equal(
    await run('Empreinte SHA du texte', 'abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.match(
    await run('Générer un UUID', '', ['Version 7', '1']),
    /^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
  );
  assert.equal(
    await run('Supprimer les paramètres UTM', 'https://example.org/?q=test&utm_source=test'),
    'https://example.org/?q=test',
  );
  assert.equal(await run('Calculer la prochaine version SemVer', '0.9.3'), '0.9.4');
  assert.equal(
    await run('Générer une clause SQL IN', "Côte d'Azur", ['ville']),
    "\"ville\" IN ('Côte d''Azur')",
  );
});

test('IPv4 calculator handles /0 and /32 without integer wrap-around', async () => {
  for (const [prefix, size, first, last] of [
    [0, 2 ** 32, '0.0.0.0', '255.255.255.255'],
    [32, 1, '192.0.2.1', '192.0.2.1'],
  ]) {
    const subnet = JSON.parse(await run('Calculer un sous-réseau IPv4', '192.0.2.1/' + prefix));
    assert.deepEqual([subnet.adresses, subnet.début, subnet.fin], [size, first, last]);
  }
  assert.equal(
    await run('Plage IPv4 en blocs CIDR', '192.0.2.1', ['192.0.2.6']),
    '192.0.2.1/32\n192.0.2.2/31\n192.0.2.4/31\n192.0.2.6/32',
  );
  assert.equal(
    await run('Diviser un préfixe CIDR IPv4', '192.0.2.0/24', ['25']),
    '192.0.2.0/25\n192.0.2.128/25',
  );
  await assert.rejects(run('Calculer un sous-réseau IPv4', '192.0.2.256/24'));
  await assert.rejects(run('Diviser un préfixe CIDR IPv4', '192.0.2.0/0', ['32']));
});

test('IPv6 calculations preserve precision for large prefixes and round-trip compressed addresses', async () => {
  const result = JSON.parse(await run('Développer une adresse et un préfixe IPv6', '2001:0db8::01/64'));
  assert.equal(result.adresse, '2001:db8::1');
  assert.equal(result.adresses, '18446744073709551616');
  assert.equal(result.dernière, '2001:db8::ffff:ffff:ffff:ffff');
  assert.equal(JSON.parse(await run('Développer une adresse et un préfixe IPv6', '::/0')).réseau, '::/0');
  await assert.rejects(run('Développer une adresse et un préfixe IPv6', '2001:db8::1/129'));
});

test('SemVer comparison handles prereleases, numeric identifiers and build metadata', async () => {
  for (const [a, op, b] of [
    ['1.2.0-rc.9', '<', '1.2.0-rc.10'],
    ['1.2.0', '>', '1.2.0-rc.1'],
    ['1.2.0+build.5', '=', '1.2.0+build.10'],
  ]) {
    assert.equal(await run('Comparer deux versions SemVer', a, [b]), a + ' ' + op + ' ' + b);
  }
  await assert.rejects(run('Analyser une version SemVer', '01.2.3'));
  await assert.rejects(run('Analyser une version SemVer', '1.2.3-beta.01'));
});

test('Cron expressions expand numeric ranges and reject invalid values', async () => {
  assert.match(await run('Lire une expression cron', '*/15 8-18 * * 1-5'), /0, 15, 30, 45/);
  await assert.rejects(run('Lire une expression cron', '*/0 * * * *'));
  await assert.rejects(run('Lire une expression cron', '0 25 * * *'));
});

test('CSV chart text is escaped in the SVG output', async () => {
  const result = await run('Graphique CSV en SVG', 'Ville;Ventes\n<script>;22');
  assert.equal(result.blob.type, 'image/svg+xml');
  const svg = await result.blob.text();
  assert.ok(svg.includes('&lt;script&gt;'));
  assert.ok(!svg.includes('<script>'));
});
