import { test } from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { createPublicKey } from 'node:crypto';
import { decrypt, readMessage } from 'openpgp';

registerHooks({
  resolve(id, context, next) {
    if (id === './types' && context.parentURL?.includes('/studio/')) id += '.ts';
    return next(id, context);
  },
});
const { actions } = await import('../src/modules/studio/development.ts');
const { actions: keys } = await import('../src/modules/studio/localKeys.ts');
test('code HTTP hors ligne et aller-retour cURL', () => {
  const url = 'https://example.org/items?article=2';
  const body = JSON.stringify({ name: "Dépliant d'été" });
  const convert = actions.find((a) => a.name.includes('Convertir')).run;
  for (const format of ['cURL', 'Fetch', 'Axios', 'HTTPie']) {
    const generate = actions.find((a) => a.name.endsWith(' ' + format)).run;
    const result = generate(body, [url, 'POST']);
    assert.ok(result.includes(url));
    if (format === 'cURL') {
      const fetchSnippet = convert(result, ['Fetch']);
      assert.ok(fetchSnippet.includes(JSON.stringify(body)));
    }
    assert.throws(() => generate(body, [url, 'GET']));
    assert.throws(() => generate('', ['file:///local', 'GET']));
  }
  assert.throws(() => convert('curl https://example.org -d @fichier.txt', ['Fetch']));
});
test('JWT de démonstration et dates', async () => {
  const token = await keys.find((a) => a.name.includes('exemple JWT')).run('{"pages":7}');
  const parsed = JSON.parse(await keys.find((a) => a.name.includes('inspecter')).run(token));
  assert.equal(parsed.contenu.demo.pages, 7);
  assert.equal(parsed.contenu.exp - parsed.contenu.iat, 300);
  assert.equal(parsed.signature, 'non vérifiée');
});
test('clés publiques RSA, OpenSSH et export privé protégé', async () => {
  const password = crypto.randomUUID();
  const output = await keys.find((a) => a.name.includes('RSA')).run('', ['3072', password, password]);
  const entries = unzipSync(new Uint8Array(await output.blob.arrayBuffer()));
  const publicKey = createPublicKey(strFromU8(entries['public.pem'])).export({ format: 'jwk' });
  const privateKey = await decrypt({
    message: await readMessage({ binaryMessage: entries['private.pem.pgp'] }),
    passwords: [password],
  });
  assert.equal(createPublicKey(privateKey.data).export({ format: 'jwk' }).n, publicKey.n);
  const ssh = Buffer.from(strFromU8(entries['id_rsa.pub']).split(' ')[1], 'base64');
  let i = 0;
  function part() {
    const len = ssh.readUInt32BE(i);
    i += 4;
    return ssh.subarray(i, (i += len));
  }
  assert.equal(part().toString(), 'ssh-rsa');
  assert.equal(part().toString('base64url'), publicKey.e);
  assert.equal(part().subarray(1).toString('base64url'), publicKey.n);
  assert.equal(i, ssh.length);
});
