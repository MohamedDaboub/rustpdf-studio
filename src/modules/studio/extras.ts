import type { Action } from './types';
import { field, select } from './types';

export const actions: Action[] = [
  {
    family: 'Données',
    name: 'Tableur CSV, TSV et JSON',
    hint: 'Éditer, filtrer, trier et dédupliquer un tableau',
    run: () => '',
  },
  {
    family: 'Texte',
    name: 'Éditeur Markdown, HTML et CSS',
    hint: 'Écrire, mettre en forme, prévisualiser et exporter',
    run: () => '',
  },
];

for (const files of [false, true])
  for (const encrypt of [true, false]) {
    actions.push({
      name: (encrypt ? 'Chiffrer' : 'Déchiffrer') + (files ? ' un fichier' : ' du texte') + ' (OpenPGP)',
      family: 'Sécurité',
      hint: encrypt
        ? 'Export protégé par phrase de passe. Conservez-la séparément.'
        : 'Ouvrir un message OpenPGP protégé par votre phrase de passe.',
      files: files ? '*/*' : undefined,
      noText: files,
      fields: [
        field('Phrase de passe', '', 'password'),
        ...(encrypt ? [field('Confirmer', '', 'password')] : []),
      ],
      async run(text, [password, confirm], [f]) {
        if (!password || (encrypt && password !== confirm))
          throw Error('Saisissez la même phrase de passe dans les deux champs.');
        if (files && f.size > 64 * 1024 * 1024) throw Error('Limite OpenPGP de 64 Mo.');
        const pgp = await import('openpgp');
        if (files) {
          const binary = new Uint8Array(await f.arrayBuffer());
          const data = encrypt
            ? await pgp.encrypt({
                message: await pgp.createMessage({ binary }),
                passwords: [password],
                format: 'binary',
              })
            : (
                await pgp.decrypt({
                  message: await pgp.readMessage({ binaryMessage: binary }),
                  passwords: [password],
                  format: 'binary',
                })
              ).data;
          return {
            blob: new Blob([new Uint8Array(data)]),
            filename: encrypt
              ? f.name + '.pgp'
              : f.name.endsWith('.pgp')
                ? f.name.slice(0, -4)
                : 'document.bin',
          };
        }
        if (!text) throw Error('Saisissez le texte du message.');
        if (encrypt)
          return await pgp.encrypt({ message: await pgp.createMessage({ text }), passwords: [password] });
        return (
          await pgp.decrypt({
            message: await pgp.readMessage({ armoredMessage: text }),
            passwords: [password],
          })
        ).data;
      },
    });
  }
actions.push({
  name: 'Paire de clés OpenPGP',
  family: 'Sécurité',
  noText: true,
  fields: [
    field('Identité', ''),
    field('Phrase de passe', '', 'password'),
    field('Confirmer', '', 'password'),
    select('Type', 'ECC', 'RSA 3072'),
  ],
  hint: 'L’archive contient les clés publique et privée ainsi qu’un certificat de révocation. Gardez cette archive confidentielle.',
  async run(_, [name, passphrase, confirm, algorithm]) {
    if (!name.trim() || !passphrase || passphrase !== confirm)
      throw Error('Vérifiez votre identité et la confirmation de la phrase de passe.');
    const { generateKey } = await import('openpgp');
    const { privateKey, publicKey, revocationCertificate } = await generateKey({
      userIDs: [{ name }],
      passphrase,
      ...(algorithm === 'ECC' ? { type: 'ecc' as const } : { type: 'rsa' as const, rsaBits: 3072 }),
    });
    const { zipSync, strToU8 } = await import('fflate');
    return {
      text: publicKey,
      filename: 'cles-privees.zip',
      blob: new Blob(
        [
          new Uint8Array(
            zipSync({
              'public.asc': strToU8(publicKey),
              'private.asc': strToU8(privateKey),
              'revocation.asc': strToU8(revocationCertificate),
            }),
          ),
        ],
        { type: 'application/zip' },
      ),
    };
  },
});
actions.push({
  name: 'Inventaire d’un dossier',
  family: 'Fichiers',
  files: '*/*',
  multiple: true,
  noText: true,
  hint: 'Sélectionnez un dossier pour exporter les chemins relatifs et les tailles de ses fichiers.',
  run: (_, __, list) => {
    const rows = list.map((f) => [
      f.webkitRelativePath || f.name,
      f.size,
      new Date(f.lastModified).toISOString(),
    ]);
    return { filename: 'inventaire.json', text: JSON.stringify(rows, null, 2) };
  },
});
actions.push({
  name: 'Décoder un fichier Base64',
  family: 'Fichiers',
  run: (s) => {
    const bytes = Uint8Array.from(atob(s.replace(/^data:[^,]*,/i, '')), (c) => c.charCodeAt(0));
    return { blob: new Blob([bytes]), filename: 'donnees.bin' };
  },
});
for (const extract of [false, true])
  actions.push({
    name: extract ? 'Extraire les pièces jointes PDF' : 'Joindre un fichier à un PDF',
    family: 'PDF',
    noText: true,
    files: extract ? '.pdf' : '*/*',
    multiple: !extract,
    hint: extract
      ? 'Les documents incorporés sont regroupés dans une archive ZIP.'
      : 'Choisissez un PDF et un autre fichier. Le PDF sert de document principal.',
    async run(_, __, files) {
      const pdf = files.find((f) => f.name.toLowerCase().endsWith('.pdf'));
      if (!pdf) throw Error('PDF manquant.');
      if (!extract) {
        const other = files.find((f) => f !== pdf);
        if (!other || files.length !== 2) throw Error('Choisissez deux fichiers.');
        const { PDFDocument, PDFDict, PDFName } = await import('pdf-lib');
        const d = await PDFDocument.load(await pdf.arrayBuffer());
        if (
          d.context
            .enumerateIndirectObjects()
            .some(([, o]) => o instanceof PDFDict && o.has(PDFName.of('ByteRange')))
        )
          throw Error('PDF signé numériquement.');
        await d.attach(await other.arrayBuffer(), other.name, { mimeType: other.type });
        return {
          filename: 'avec-piece-jointe.pdf',
          blob: new Blob([new Uint8Array(await d.save())], { type: 'application/pdf' }),
        };
      }
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
      GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
      const task = getDocument({ data: await pdf.arrayBuffer(), useWasm: false });
      try {
        const items = await (await task.promise).getAttachments();
        if (!items?.size) throw Error('Aucune pièce jointe au document.');
        const { zipSync } = await import('fflate');
        const entries: Record<string, Uint8Array> = {};
        for (const [id, item] of items) {
          const content = item.content ?? (await (await task.promise).getAttachmentContent(id));
          if (!content) throw Error('Pièce jointe illisible.');
          entries[Object.keys(entries).length + 1 + '-' + item.filename.replace(/[\\/:*?"<>|]/g, '_')] =
            content;
        }
        return {
          filename: 'pieces-jointes.zip',
          blob: new Blob([new Uint8Array(zipSync(entries))], { type: 'application/zip' }),
          text: Object.keys(entries).join('\n'),
        };
      } finally {
        await task.destroy();
      }
    },
  });
