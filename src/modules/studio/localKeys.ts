import { field, select, type Action } from './types';

// RFC 4253 public key serialization. Private key material never enters this function.
function sshPublic(jwk: JsonWebKey) {
  const part = (bytes: string) => String.fromCharCode(0, 0, bytes.length >> 8, bytes.length & 255) + bytes;
  const integer = (url: string) => {
    const bytes = atob(url.replaceAll('-', '+').replaceAll('_', '/'));
    return part(bytes.charCodeAt(0) >= 128 ? '\0' + bytes : bytes);
  };
  if (!jwk.e || !jwk.n) throw Error('Clé publique RSA invalide.');
  return 'ssh-rsa ' + btoa(part('ssh-rsa') + integer(jwk.e) + integer(jwk.n)) + '\n';
}

export const actions: Action[] = [
  {
    name: 'Créer une configuration TOTP de test',
    family: 'Sécurité',
    hint: 'Génère un nouveau secret de démonstration et un QR code à chaque essai. Gardez ce QR code confidentiel. Le code à six chiffres change toutes les 30 secondes.',
    noText: true,
    fields: [field('Libellé', 'Démo')],
    async run(_, [label]) {
      if (!label.trim() || label.length > 64 || label.includes(':'))
        throw Error('Libellé de 1 à 64 caractères sans deux-points attendu.');
      const [{ TOTP, Secret }, { default: QR }] = await Promise.all([import('otpauth'), import('qrcode')]);
      const otp = new TOTP({ issuer: 'RustPDF Studio', label, secret: new Secret({ size: 20 }) });
      const png = await QR.toDataURL(otp.toString(), { width: 512 });
      const image = Uint8Array.from(atob(png.split(',')[1]), (c) => c.charCodeAt(0));
      const timestamp = Date.now();
      const expiry = new Date((Math.floor(timestamp / 30000) + 1) * 30000).toLocaleTimeString('fr-FR');
      return {
        text: otp.generate({ timestamp }) + ' · valable jusqu’à ' + expiry,
        filename: 'totp-demo.png',
        blob: new Blob([image], { type: 'image/png' }),
      };
    },
  },
  {
    name: 'Générer des clés RSA et SSH',
    family: 'Sécurité',
    noText: true,
    fields: [
      select('Taille en bits', '3072', '4096'),
      field('Phrase de passe', '', 'password'),
      field('Confirmation', '', 'password'),
    ],
    hint: 'Export ZIP des clés publiques PEM et OpenSSH. La clé privée PKCS#8 est protégée par OpenPGP. Pour la retrouver, utilisez « Déchiffrer un fichier (OpenPGP) ».',
    async run(_, [size, password, confirm]) {
      if (!['3072', '4096'].includes(size) || !password || password !== confirm)
        throw Error('Vérifiez la taille et la confirmation de la phrase de passe.');
      const [{ generateKeyPair, exportSPKI, exportPKCS8, exportJWK }, pgp, { zipSync, strToU8 }] =
        await Promise.all([import('jose'), import('openpgp'), import('fflate')]);
      const { publicKey, privateKey } = await generateKeyPair('RS256', {
        extractable: true,
        modulusLength: Number(size),
      });
      const pem = await exportSPKI(publicKey);
      const ssh = sshPublic(await exportJWK(publicKey));
      const encrypted = await pgp.encrypt({
        message: await pgp.createMessage({
          binary: strToU8(await exportPKCS8(privateKey)),
        }),
        passwords: [password],
        format: 'binary',
      });
      const bundle = zipSync({
        'public.pem': strToU8(pem),
        'id_rsa.pub': strToU8(ssh),
        'private.pem.pgp': encrypted,
      });
      return {
        text: ssh,
        filename: 'cles-rsa.zip',
        blob: new Blob([new Uint8Array(bundle)], { type: 'application/zip' }),
      };
    },
  },
  {
    name: 'Créer un exemple JWT signé',
    family: 'Développement',
    hint: 'Données JSON fictives. Signature ES256 avec une clé temporaire générée pour cet exemple. Durée de validité de cinq minutes.',
    sample: '{"document":"exemple","pages":3}',
    async run(source) {
      const claims = JSON.parse(source);
      if (!claims || typeof claims !== 'object' || Array.isArray(claims))
        throw Error('Un objet JSON est attendu.');
      const { generateKeyPair, SignJWT } = await import('jose');
      const { privateKey } = await generateKeyPair('ES256');
      return new SignJWT({ demo: claims })
        .setProtectedHeader({ alg: 'ES256', typ: 'JWT' })
        .setIssuer('studio.example')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
    },
  },
  {
    name: 'Décoder et inspecter un JWT',
    family: 'Développement',
    hint: 'Utilisez un exemple sans données privées. La lecture des champs ne valide ni la signature ni l’identité.',
    async run(source) {
      const { decodeProtectedHeader, decodeJwt } = await import('jose');
      const token = source.trim();
      const claims = decodeJwt(token);
      const dates = Object.fromEntries(
        ['iat', 'nbf', 'exp'].flatMap((key) => {
          const epoch = claims[key];
          if (typeof epoch !== 'number') return [];
          const date = new Date(epoch * 1000);
          return Number.isFinite(date.getTime()) ? [[key, date.toISOString()]] : [];
        }),
      );
      return JSON.stringify(
        {
          signature: 'non vérifiée',
          entête: decodeProtectedHeader(token),
          contenu: claims,
          datesUTC: dates,
        },
        null,
        2,
      );
    },
  },
];
