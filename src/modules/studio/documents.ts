import type { Action, Field } from './types';
import { field, select } from './types';
import type { PDFDocument } from 'pdf-lib';

export const actions: Action[] = [];
function tool(name: string, run: Action['run'], opts: Partial<Action> = {}) {
  actions.push({ family: 'Fichiers', name, files: '*/*', noText: true, run, ...opts });
}
function file(name: string, bytes: Uint8Array, type = 'application/octet-stream', text?: string) {
  return { blob: new Blob([new Uint8Array(bytes)], { type }), filename: name, text };
}
function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}
async function hash(f: File, algorithm = 'SHA-256') {
  return hex(await crypto.subtle.digest(algorithm, await f.arrayBuffer()));
}
const many = { multiple: true };
tool(
  'Empreintes de fichiers',
  async (_, [algo], list) =>
    (await Promise.all(list.map(async (f) => f.name + '   ' + (await hash(f, algo))))).join('\n'),
  { ...many, fields: [select('Algorithme', 'SHA-256', 'SHA-384', 'SHA-512')] },
);
tool(
  'Rechercher les fichiers identiques',
  async (_, __, list) => {
    const map = new Map<string, string[]>();
    for (const f of list) {
      const key = await hash(f);
      map.set(key, [...(map.get(key) || []), f.name]);
    }
    return (
      [...map.values()]
        .filter((g) => g.length > 1)
        .map((g) => g.join(' = '))
        .join('\n') || 'Aucun doublon.'
    );
  },
  many,
);
tool(
  'Comparer deux fichiers',
  async (_, __, list) => {
    if (list.length !== 2) throw Error('Choisissez deux fichiers.');
    const [a, b] = await Promise.all(list.map(async (f) => new Uint8Array(await f.arrayBuffer())));
    const i = a.findIndex((v, i) => v !== b[i]);
    return i === -1 && a.length === b.length
      ? 'Contenus identiques'
      : 'Première différence à l’octet ' + ((i < 0 ? a.length : i) + 1);
  },
  many,
);
tool(
  'Poids des fichiers et répartition',
  (_, __, list) => {
    const total = list.reduce((s, f) => s + f.size, 0);
    return (
      total.toLocaleString('fr') +
      ' octets\n\n' +
      list
        .sort((a, b) => b.size - a.size)
        .map(
          (f) =>
            f.name +
            '   ' +
            f.size.toLocaleString('fr') +
            ' o   ' +
            ((100 * f.size) / (total || 1)).toFixed(2) +
            ' %',
        )
        .join('\n')
    );
  },
  many,
);
tool(
  'Inspecter le type et la signature',
  async (_, __, list) => {
    const signatures: Record<string, string> = {
      '25504446': 'PDF',
      ffd8ff: 'JPEG',
      '89504e47': 'PNG',
      '504b0304': 'ZIP ou document Office',
      '47494638': 'GIF',
      '52494646': 'RIFF (WAV, WebP ou AVI)',
      '1f8b': 'GZIP',
      '377abcaf': '7-Zip',
      '494433': 'MP3',
      '4f676753': 'Ogg',
      '664c6143': 'FLAC',
      '52617221': 'RAR',
    };
    return (
      await Promise.all(
        list.map(async (f) => {
          const sig = hex(await f.slice(0, 16).arrayBuffer());
          return [
            f.name,
            f.type || 'Type inconnu',
            f.size + ' octets',
            new Date(f.lastModified).toLocaleString('fr'),
            sig,
            Object.entries(signatures).find(([s]) => sig.startsWith(s))?.[1] || 'Signature inconnue',
          ].join('\n');
        }),
      )
    ).join('\n\n');
  },
  many,
);
tool(
  'Vue hexadécimale',
  async (_, [offset], [f]) => {
    if (!Number.isSafeInteger(+offset) || +offset < 0 || +offset >= f.size)
      throw Error('Position en dehors du fichier.');
    const bytes = new Uint8Array(await f.slice(+offset, +offset + 4096).arrayBuffer());
    let result = '';
    for (let i = 0; i < bytes.length; i += 16) {
      const row = bytes.slice(i, i + 16);
      result +=
        (+offset + i).toString(16).padStart(8, '0') +
        '  ' +
        hex(row.buffer).match(/../g)?.join(' ') +
        '  ' +
        String.fromCharCode(...row).replace(/[^ -~]/g, '.') +
        '\n';
    }
    return result;
  },
  { fields: [field('Position de départ (4 096 octets)', '0', 'number')] },
);
tool('Fichier en Base64', async (_, __, [f]) => {
  if (f.size > 8 * 1024 * 1024) throw Error('Limite de 8 Mo pour la conversion en texte.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 12288)
    text += btoa(String.fromCharCode(...bytes.slice(i, i + 12288)));
  return { text, filename: 'base64.txt' };
});
function safeName(name: string) {
  return name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '_') || 'fichier';
}
async function pack(entries: Record<string, Uint8Array>) {
  const { zip } = await import('fflate');
  const bytes = await new Promise<Uint8Array>((resolve, reject) =>
    zip(entries, { level: 6 }, (e, b) => (e ? reject(e) : resolve(b))),
  );
  return file('archive.zip', bytes, 'application/zip', Object.keys(entries).join('\n'));
}
for (const rename of [false, true])
  tool(
    rename ? 'Renommer en lot et exporter en ZIP' : 'Créer une archive ZIP',
    async (_, [prefix, start], list) => {
      const entries: Record<string, Uint8Array> = Object.create(null);
      for (const [i, f] of list.entries()) {
        const name = rename
          ? safeName(prefix + String(+start + i).padStart(3, '0') + (f.name.match(/\.[^.]+$/)?.[0] || ''))
          : safeName(f.name);
        if (name in entries) throw Error('Nom en double : ' + name);
        entries[name] = new Uint8Array(await f.arrayBuffer());
      }
      return pack(entries);
    },
    {
      ...many,
      fields: rename ? [field('Préfixe', 'document-'), field('Premier numéro', '1', 'number')] : [],
    },
  );
tool(
  'Parcourir une archive ZIP',
  async (_, [entry], [f]) => {
    const { unzipSync } = await import('fflate');
    const listing: string[] = [];
    const extracted = unzipSync(new Uint8Array(await f.arrayBuffer()), {
      filter: (info) => {
        listing.push(info.name + '   ' + info.originalSize + ' o');
        if (!entry || info.name !== entry) return false;
        if (info.originalSize > 64 * 1024 * 1024) throw Error('Entrée de plus de 64 Mo.');
        return true;
      },
    });
    if (!entry) return listing.join('\n') || 'Archive vide';
    if (!Object.hasOwn(extracted, entry)) throw Error('Entrée introuvable.');
    return file(safeName(entry.split('/').pop() || ''), extracted[entry]);
  },
  { files: '.zip', fields: [field('Chemin exact à extraire (vide pour lister)', '')] },
);

type Lib = typeof import('pdf-lib');
type Edit = (
  d: PDFDocument,
  v: string[],
  lib: Lib,
  list: File[],
) => Promise<PDFDocument | string | void> | PDFDocument | string | void;
function pdf(name: string, edit: Edit, fields: Field[] = [], hint?: string, multiple = false) {
  tool(
    name,
    async (_source, v, list) => {
      const lib = await import('pdf-lib');
      const doc = await lib.PDFDocument.load(await list[0].arrayBuffer(), { updateMetadata: false });
      const result = await edit(doc, v, lib, list);
      if (typeof result === 'string') return result;
      if (
        doc.context
          .enumerateIndirectObjects()
          .some(([, obj]) => obj instanceof lib.PDFDict && obj.has(lib.PDFName.of('ByteRange')))
      )
        throw Error('PDF signé numériquement. Modification désactivée.');
      const out = result || doc;
      if (!out.getPageCount()) throw Error('Aucune page à exporter.');
      return file(
        'document.pdf',
        await out.save({ updateFieldAppearances: false }),
        'application/pdf',
        out.getPageCount() + ' page(s)',
      );
    },
    { family: 'PDF', files: '.pdf', fields, hint, multiple },
  );
}
const pageField = field('Page', '1', 'number');
function pageIndex(d: PDFDocument, n: string) {
  if (!Number.isInteger(+n) || +n < 1 || +n > d.getPageCount()) throw Error('Page hors limites.');
  return +n - 1;
}
function positive(s: string) {
  if (!Number.isFinite(+s) || +s <= 0 || +s > 10000)
    throw Error('Valeur attendue entre 0 et 10 000 (0 exclu).');
  return +s;
}
tool('Lire et présenter un PDF', () => '', {
  family: 'PDF',
  hint: 'Lecture, zoom, recherche, diaporama et capture de page',
});
pdf(
  'Dimensions, rotation et nombre de pages',
  (d) =>
    d.getPageCount() +
    ' page(s)\n' +
    d
      .getPages()
      .map((p, i) =>
        [
          i + 1,
          Math.round((p.getWidth() * 25.4) / 72) + ' × ' + Math.round((p.getHeight() * 25.4) / 72) + ' mm',
          p.getRotation().angle + '°',
        ].join('   '),
      )
      .join('\n'),
);
pdf('Structure et version PDF', (d, _, lib) => {
  const types = new Map<string, number>();
  for (const [, o] of d.context.enumerateIndirectObjects()) {
    const key =
      o instanceof lib.PDFDict
        ? o.get(lib.PDFName.of('Type'))?.toString() || 'Dictionnaire'
        : o.constructor.name;
    types.set(key, (types.get(key) || 0) + 1);
  }
  return (
    d.context.header.toString().split('\n')[0] + '\n' + [...types].map(([k, v]) => k + '   ' + v).join('\n')
  );
});
for (const [title, key] of [
  ['Polices du PDF', 'BaseFont'],
  ['Espaces colorimétriques PDF', 'ColorSpace'],
  ['Inventaire des pièces jointes', 'EF'],
])
  pdf(title, (d, _, lib) => {
    const rows = new Set<string>();
    for (const [, o] of d.context.enumerateIndirectObjects()) {
      const dict = o instanceof lib.PDFDict ? o : o instanceof lib.PDFStream ? o.dict : null;
      const value = dict?.get(lib.PDFName.of(key));
      if (value) rows.add((key === 'EF' ? dict?.get(lib.PDFName.of('F')) || value : value).toString());
    }
    return [...rows].join('\n') || 'Aucune entrée explicite.';
  });
pdf('Inverser les pages', async (d, _, lib) => {
  const out = await lib.PDFDocument.create();
  for (const p of await out.copyPages(d, d.getPageIndices().reverse())) out.addPage(p);
  return out;
});
pdf(
  'Dupliquer une page',
  async (d, [n]) => {
    const i = pageIndex(d, n);
    const [p] = await d.copyPages(d, [i]);
    d.insertPage(i + 1, p);
  },
  [pageField],
);
pdf(
  'Extraire les pages paires ou impaires',
  async (d, [which], lib) => {
    const out = await lib.PDFDocument.create();
    for (const p of await out.copyPages(
      d,
      d.getPageIndices().filter((i) => i % 2 === (which === 'Paires' ? 1 : 0)),
    ))
      out.addPage(p);
    return out;
  },
  [select('Pages', 'Impaires', 'Paires')],
);
pdf(
  'Entrelacer plusieurs PDF',
  async (d, _, lib, list) => {
    if (list.length < 2) throw Error('Sélectionnez plusieurs PDF.');
    const docs = [
      d,
      ...(await Promise.all(list.slice(1).map(async (f) => lib.PDFDocument.load(await f.arrayBuffer())))),
    ];
    const out = await lib.PDFDocument.create();
    const pages = await Promise.all(docs.map((src) => out.copyPages(src, src.getPageIndices())));
    for (let i = 0; i < Math.max(...pages.map((p) => p.length)); i++)
      for (const set of pages) if (set[i]) out.addPage(set[i]);
    return out;
  },
  [],
  'Alterner la première page de chaque document, puis la deuxième, etc.',
  true,
);
pdf(
  'Supprimer les pages sans flux de contenu',
  (d, _, lib) => {
    for (let i = d.getPageCount() - 1; i >= 0; i--) {
      const page = d.getPage(i).node;
      const contents = page.Contents();
      if (
        (!contents || (contents instanceof lib.PDFArray && contents.size() === 0)) &&
        !page.Annots()?.size()
      )
        d.removePage(i);
    }
  },
  [],
  'Seules les pages sans contenu ni annotation sont retirées.',
);
pdf(
  'Aplatir les champs de formulaire',
  (d) => {
    d.getForm().flatten();
  },
  [],
  'Les champs de la copie exportée ne seront plus modifiables.',
);
pdf(
  'Lister ou remplir les champs PDF',
  (d, [name, value], lib) => {
    const form = d.getForm();
    if (!name)
      return (
        form
          .getFields()
          .map((f) => f.getName() + ' · ' + f.constructor.name)
          .join('\n') || 'Aucun champ'
      );
    const f = form.getField(name);
    if (f instanceof lib.PDFTextField) f.setText(value);
    else if (f instanceof lib.PDFCheckBox) {
      if (value === 'oui') f.check();
      else if (value === 'non') f.uncheck();
      else throw Error('Saisissez oui ou non.');
    } else if (f instanceof lib.PDFDropdown || f instanceof lib.PDFRadioGroup) f.select(value);
    else throw Error('Type de champ non pris en charge.');
    form.updateFieldAppearances();
  },
  [field('Nom exact (vide pour lister)', ''), field('Valeur ou oui / non', '')],
);
pdf(
  'Retirer les métadonnées du document',
  (d, _, lib) => {
    delete d.context.trailerInfo.Info;
    d.catalog.delete(lib.PDFName.of('Metadata'));
    for (const p of d.getPages()) p.node.delete(lib.PDFName.of('Metadata'));
  },
  [],
  'Retire les références Info et XMP. Des données peuvent subsister dans les objets du PDF.',
);
pdf(
  'Ajouter des marges',
  (d, [mm]) => {
    const m = (positive(mm) * 72) / 25.4;
    for (const p of d.getPages()) {
      const box = p.getMediaBox();
      p.setMediaBox(box.x - m, box.y - m, box.width + 2 * m, box.height + 2 * m);
      p.setCropBox(box.x - m, box.y - m, box.width + 2 * m, box.height + 2 * m);
    }
  },
  [field('Marge en mm', '10', 'number')],
  'Une nouvelle zone de cadrage peut révéler du contenu précédemment rogné.',
);
for (const mode of ['Planche de pages', 'Livret à plier', 'Redimensionner les pages'])
  pdf(
    mode,
    async (d, [size, count], lib) => {
      const booklet = mode.startsWith('Livret');
      const per = booklet ? 2 : count ? +count : 1;
      const [w, h] = lib.PageSizes[size as 'A4' | 'A3' | 'Letter'];
      const [width, height] = per === 2 ? [h, w] : [w, h];
      const cols = per === 1 ? 1 : 2,
        rows = per / cols;
      const out = await lib.PDFDocument.create();
      const indices = d.getPageIndices();
      if (booklet) {
        while (indices.length % 4) indices.push(-1);
        const order: number[] = [];
        for (let i = 0; i < indices.length / 2; i += 2)
          order.push(
            indices[indices.length - 1 - i],
            indices[i],
            indices[i + 1],
            indices[indices.length - 2 - i],
          );
        indices.splice(0, indices.length, ...order);
      }
      for (let start = 0; start < indices.length; start += per) {
        const sheet = out.addPage([width, height]);
        for (const [slot, index] of indices.slice(start, start + per).entries()) {
          if (index < 0) continue;
          const src = d.getPage(index);
          if (!src.node.Contents()) continue;
          const box = src.getCropBox();
          const embedded = await out.embedPage(src, {
            left: box.x,
            bottom: box.y,
            right: box.x + box.width,
            top: box.y + box.height,
          });
          const angle = (src.getRotation().angle + 360) % 360;
          const sideways = angle % 180 !== 0;
          const iw = sideways ? embedded.height : embedded.width,
            ih = sideways ? embedded.width : embedded.height;
          const scale = Math.min(width / cols / iw, height / rows / ih);
          const x = (((slot % cols) + 0.5) * width) / cols - (iw * scale) / 2;
          const y = ((rows - Math.floor(slot / cols) - 0.5) * height) / rows - (ih * scale) / 2;
          sheet.drawPage(embedded, {
            x: x + ([180, 270].includes(angle) ? iw * scale : 0),
            y: y + ([90, 180].includes(angle) ? ih * scale : 0),
            xScale: scale,
            yScale: scale,
            rotate: lib.degrees(-angle),
          });
        }
      }
      return out;
    },
    [
      select('Papier', 'A4', 'A3', 'Letter'),
      ...(mode.startsWith('Planche') ? [select('Pages par feuille', '2', '4', '6', '8')] : []),
    ],
    'Sortie pour impression sans champs ni annotations interactives.',
  );
for (const mode of ['En-tête et pied de page', 'Dater les pages', 'Numérotation Bates'])
  pdf(
    mode,
    async (d, [value, position, start], lib) => {
      const font = await d.embedFont(lib.StandardFonts.Helvetica);
      for (const [i, p] of d.getPages().entries()) {
        const text = mode.startsWith('Num') ? value + String(i + Number(start)).padStart(6, '0') : value;
        const box = p.getCropBox();
        p.drawText(text, {
          x: box.x + 22,
          y: position === 'Haut' ? box.y + box.height - 25 : box.y + 14,
          font,
          size: 10,
        });
      }
    },
    [
      field(
        'Texte ou préfixe',
        mode.startsWith('Dater')
          ? new Date().toLocaleDateString('fr')
          : mode.startsWith('Num')
            ? 'DOC-'
            : 'Confidentiel',
      ),
      select('Position', 'Bas', 'Haut'),
      ...(mode.startsWith('Num') ? [field('Premier numéro', '1', 'number')] : []),
    ],
  );
pdf(
  'Annoter une page',
  (d, [n, text, x, y, size, color], lib) => {
    d.getPage(pageIndex(d, n)).drawText(text, {
      x: +x,
      y: +y,
      size: positive(size),
      color: lib.rgb(
        ...([1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number]),
      ),
    });
  },
  [
    pageField,
    field('Texte', 'Note'),
    field('X (pt)', '65', 'number'),
    field('Y depuis le bas (pt)', '65', 'number'),
    field('Corps (pt)', '14', 'number'),
    field('Couleur', '#b92c17', 'color'),
  ],
);
