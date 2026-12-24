import type { Action, Field, Family } from './types';

export const actions: Action[] = [];
const register =
  (family: Family) =>
  (
    name: string,
    run: Action['run'],
    options: Partial<Pick<Action, 'fields' | 'sample' | 'noText' | 'hint'>> = {},
  ) => {
    actions.push({ family, name, run, ...options });
  };
const field = (label: string, value = '', type: Field['type'] = 'text'): Field => ({ label, value, type });
const select = (label: string, ...choices: string[]): Field => ({ label, choices, value: choices[0] });
const number = (label: string, value: number) => field(label, String(value), 'number');
function integer(value: string, max = 10000, min = 1) {
  const n = Number(value);
  if (!String(value).trim() || !Number.isInteger(n) || n < min || n > max)
    throw new Error('Entrez un entier de ' + min + ' à ' + max + '.');
  return n;
}
function required(s: string) {
  if (!s?.trim()) throw new Error('Saisissez une valeur.');
  return s;
}
function uniform(max: number) {
  const bound = 2 ** 32 - (2 ** 32 % max);
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= bound);
  return buffer[0] % max;
}
function randomString(alphabet: string, n: number) {
  return Array.from({ length: n }, () => alphabet[uniform(alphabet.length)]).join('');
}
const encoder = new TextEncoder();
const utf8 = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const lines = (s: string) => s.split(/\r\n?|\n/);
const join = (list: string[]) => list.join('\n');
const unique = (list: string[]) => Array.from(new Set(list));
const compact = (s: string) => s.trim().replace(/\s+/g, ' ');
const tokens = (s: string) => s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').match(/[\p{L}\p{M}\d]+/gu) ?? [];
const words = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[’'-][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
const title = (s: string) =>
  s.toLowerCase().replace(/(^|[^\p{L}\p{M}])\p{L}/gu, (part) => part.toUpperCase());
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '');
const slug = (s: string) => tokens(plain(s)).join('-').toLowerCase();
const pretty = (data: unknown) => JSON.stringify(data, null, 2);
const sample = 'Bonjour le monde !\nUn peu de café.\n\nBonjour le monde !';
const text = register('Texte');
const social = register('Réseaux sociaux');
const dev = register('Développement');
const data = register('Données');
const security = register('Sécurité');

function counts(s: string) {
  const n = words(s).length;
  return {
    Mots: n,
    'Caractères Unicode': Array.from(s).length,
    'Hors espaces': Array.from(s.replace(/\s/g, '')).length,
    'Octets UTF-8': encoder.encode(s).length,
    Lignes: s ? lines(s).length : 0,
    Paragraphes: s.trim() ? s.trim().split(/\r?\n\s*\r?\n/).length : 0,
    'Phrases (estimation)': s.match(/[^.!?…\s][^.!?…]*/g)?.length ?? 0,
    'Lecture à 200 mots/min': Math.ceil((n * 60) / 200) + ' s',
    'Discours à 130 mots/min': Math.ceil((n * 60) / 130) + ' s',
  };
}
function frequency(items: string[]) {
  const map = new Map<string, number>();
  for (const x of items) map.set(x, (map.get(x) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}
const simple: Record<string, (s: string) => string> = {
  'Compter les mots, caractères, phrases et lignes': (s) =>
    Object.entries(counts(s))
      .map(([k, v]) => k + ' · ' + v)
      .join('\n'),
  'Nettoyer le texte': (s) => join(unique(lines(s).map(compact).filter(Boolean))),
  'Supprimer les lignes en double': (s) => join(unique(lines(s))),
  'Supprimer les lignes vides': (s) => join(lines(s).filter((line) => line.trim())),
  'Inverser les lignes': (s) => join(lines(s).reverse()),
  'Mélanger les lignes': (s) => {
    const a = lines(s);
    for (let i = a.length - 1; i > 0; i--) {
      const j = uniform(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return join(a);
  },
  'Rogner les espaces en début et fin de ligne': (s) => join(lines(s).map((line) => line.trim())),
  'Réduire les espaces multiples': (s) => s.replace(/[^\S\r\n]+/g, ' '),
  'Afficher les espaces et tabulations': (s) =>
    s.replaceAll(' ', '·').replaceAll('\t', '⇥').replace(/\r?\n/g, '↵\n'),
  'Normaliser les guillemets': (s) => s.replace(/[«»”“„]/g, '"').replace(/[‘’]/g, "'"),
  'Retirer les accents': plain,
  Majuscules: (s) => s.toUpperCase(),
  Minuscules: (s) => s.toLowerCase(),
  'Initiales en majuscules': title,
  'Casse de phrase': (s) => s.toLowerCase().replace(/(^|[.?!…]\s+)\p{L}/gu, (c) => c.toUpperCase()),
  'Nom de variable camelCase': (s) =>
    tokens(s)
      .map((w, i) => (i ? title(w) : w.toLowerCase()))
      .join(''),
  'Nom de classe PascalCase': (s) => tokens(s).map(title).join(''),
  'Identifiant d’URL (slug)': slug,
  'Sommaire Markdown': (s) =>
    join(
      [...s.matchAll(/^(#{1,6})\s+(.+)$/gm)].map(
        ([, h, t]) => '  '.repeat(h.length - 1) + '- [' + t + '](#' + slug(t) + ')',
      ),
    ),
  'Extraire les liens Markdown': (s) =>
    join([...s.matchAll(/\[([^\]]*)\]\(([^)]+)\)/g)].map(([, t, u]) => t + '\t' + u)),
  'Mots en double': (s) =>
    join(
      frequency(words(s.toLowerCase()))
        .filter(([, n]) => n > 1)
        .map(([word, n]) => n + ' × ' + word),
    ),
};
for (const [name, fn] of Object.entries(simple))
  text(name, fn, {
    sample: name.includes('Markdown') ? '# Page de titre\n## Chapitre 1\n[Table](#table)' : sample,
  });
for (const [name, sep] of Object.entries({
  snake_case: '_',
  'kebab-case': '-',
  CONSTANT_CASE: '_',
  'dot.case': '.',
  'path/case': '/',
})) {
  text(
    'Convertir en ' + name,
    (s) => {
      const out = tokens(s).join(sep);
      return name === 'CONSTANT_CASE' ? out.toUpperCase() : out.toLowerCase();
    },
    { sample: 'Nom du fichier' },
  );
}
const extractors: Record<string, RegExp> = {
  'adresses e-mail': /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.[\p{L}]{2,}/giu,
  URL: /https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)]/gi,
  hashtags: /#[\p{L}\p{M}\d_]+/gu,
  mentions: /(?<![\w.])@[\p{L}\p{M}\d_.]+/gu,
  nombres: /[+-]?\d+(?:[.,]\d+)?/g,
  'numéros de téléphone (estimation)': /\+?\d(?:[ ().-]?\d){8,14}/g,
};
for (const [name, re] of Object.entries(extractors))
  text('Extraire les ' + name, (s) => join(unique(s.match(re) ?? [])), {
    sample: '@atelier #café 2026 https://example.org equipe@example.org +33 1 23 45 67 89',
  });
text(
  'Expressions répétées',
  (s, [size]) => {
    const list = words(s.toLowerCase()),
      n = integer(size, 12, 2);
    return join(
      frequency(list.slice(0, Math.max(0, list.length - n + 1)).map((_, i) => list.slice(i, i + n).join(' ')))
        .filter(([, v]) => v > 1)
        .map(([k, v]) => v + ' × ' + k),
    );
  },
  { sample, fields: [number('Mots par groupe', 2)] },
);
text(
  'Trier les lignes',
  (s, [order]) => {
    const dir = order === 'Z → A' ? -1 : 1;
    return join(
      lines(s).sort((a, b) =>
        order === 'Longueur' ? a.length - b.length : dir * a.localeCompare(b, 'fr', { numeric: true }),
      ),
    );
  },
  { sample, fields: [select('Ordre', 'A → Z', 'Z → A', 'Longueur')] },
);
text(
  'Numéroter les lignes',
  (s, [start]) => join(lines(s).map((line, i) => integer(start, 1e9, 0) + i + '. ' + line)),
  { sample, fields: [number('Départ', 1)] },
);
text('Rechercher et remplacer', (s, [find, replace]) => s.replaceAll(required(find), () => replace), {
  sample,
  fields: [field('Chercher', 'monde'), field('Remplacer par', 'Paris')],
});
text(
  'Temps de lecture et de parole',
  (s, [rate]) => Math.ceil((words(s).length * 60) / integer(rate, 2000)) + ' secondes',
  { sample, fields: [number('Mots par minute', 200)] },
);
text('Retirer les balises HTML', (s) => inertHtml(s).textContent ?? '', {
  sample: '<b>Bonjour</b> le monde',
});
text('Markdown vers HTML', async (s) => (await import('marked')).marked.parse(s), {
  sample: '# Notes\n- **Important**',
  hint: 'Sortie en code source. Le HTML inclus dans le texte est conservé.',
});
text(
  'Comparer deux textes',
  async (s, [second]) =>
    (await import('diff'))
      .diffWordsWithSpace(s, second)
      .map((c) => (c.added ? '[+ ' + c.value + ']' : c.removed ? '[- ' + c.value + ']' : c.value))
      .join(''),
  { sample: 'Le ciel est gris.', fields: [field('Deuxième texte', 'Le ciel est bleu.')] },
);
const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const styles: Record<string, [number, number]> = {
  'Gras Unicode': [0x1d400, 0x1d41a],
  'Italique Unicode': [0x1d434, 0x1d44e],
  'Lettres entourées': [0x24b6, 0x24d0],
  'Cursive grasse': [0x1d4d0, 0x1d4ea],
  'Monospace Unicode': [0x1d670, 0x1d68a],
};
for (const [name, [upper, lower]] of Object.entries(styles))
  text(
    name,
    (s) =>
      s.replace(/[a-z]/gi, (c) =>
        c === 'h' && name === 'Italique Unicode'
          ? 'ℎ'
          : String.fromCodePoint((c < 'a' ? upper : lower) + (latin.indexOf(c) % 26)),
      ),
    { sample: 'Studio PDF' },
  );
text('Restaurer le texte standard', (s) => s.normalize('NFKC').replaceAll('\u0336', ''), {
  sample: '𝐒𝐭𝐮𝐝𝐢𝐨',
});
text('Texte barré', (s) => s.replace(/\S/gu, (c) => c + '\u0336'), { sample: 'Studio PDF' });
text(
  'Texte à l’envers',
  (s) =>
    Array.from(s.toLowerCase())
      .reverse()
      .map((c) => 'ɐqɔpǝɟƃɥᴉɾʞʅɯuodbɹsʇnʌʍxʎz'['abcdefghijklmnopqrstuvwxyz'.indexOf(c)] ?? c)
      .join(''),
  { sample: 'studio' },
);
social(
  'Préparer des hashtags',
  (s) =>
    unique(
      s
        .split(/[,;\s#]+/)
        .filter(Boolean)
        .map((tag) => '#' + tag.replace(/[^\p{L}\p{M}\d_]/gu, '')),
    )
      .filter((t) => t !== '#')
      .join(' '),
  { sample: 'Café, Paris, #Studio' },
);
social('Mettre en forme une légende', (s) => lines(s).map(compact).filter(Boolean).join('\n\n'), { sample });
social(
  'Adapter les sauts de ligne',
  (s, [sep]) =>
    lines(s)
      .filter((l) => l.trim())
      .join(sep === 'Espace' ? ' ' : sep === 'Double' ? '\n\n' : '\n'),
  { sample, fields: [select('Séparateur', 'Simple', 'Double', 'Espace')] },
);
social(
  'Longueur de publication',
  (s, [max]) =>
    Array.from(s).length + ' caractères Unicode\nRestants · ' + (integer(max, 1e6) - Array.from(s).length),
  { sample, fields: [number('Limite', 280)] },
);
social(
  'Découper en publications',
  (s, [size]) => {
    const n = integer(size, 1e5),
      points = Array.from(s);
    const out: string[] = [];
    for (let i = 0; i < points.length; i += n) out.push(points.slice(i, i + n).join(''));
    return out.join('\n\n———\n\n');
  },
  { sample, fields: [number('Caractères Unicode par message', 280)] },
);

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
const jsonSample = '{"titre":"Café","pages":[1,2],"auteur":{"nom":"Atelier"}}';
const jsonRows = '[{"ville":"Lyon","ventes":8},{"ville":"Paris","ventes":12}]';
function record(value: Json): value is Record<string, Json> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function sorted(value: Json): Json {
  if (Array.isArray(value)) return value.map(sorted);
  if (!record(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted(value[key])]),
  );
}
function jsonRowsOf(s: string) {
  const values = JSON.parse(s);
  if (!Array.isArray(values) || !values.length || !values.every(record))
    throw new Error('Un tableau JSON non vide d’objets est requis.');
  return values as Record<string, Json>[];
}
// Paths use JSON arrays to distinguish numeric object keys from array indices.
// Map nodes avoid following inherited properties from imported data.
function flatten(value: Json) {
  const out: Record<string, Json> = Object.create(null);
  function visit(current: Json, path: (string | number)[]) {
    if (Array.isArray(current) && current.length) current.forEach((v, i) => visit(v, [...path, i]));
    else if (record(current) && Object.keys(current).length)
      Object.entries(current).forEach(([k, v]) => visit(v, [...path, k]));
    else out[JSON.stringify(path)] = current;
  }
  visit(value, []);
  return out;
}
type PathNode = { leaf?: Json; children: Map<number | string, PathNode> };
function unflatten(entries: Json): Json {
  if (!record(entries) || !Object.keys(entries).length)
    throw new Error('Utilisez la sortie de l’outil « Aplatir le JSON ».');
  const root: PathNode = { children: new Map() };
  function conflict(): never {
    throw new Error('Chemins JSON incohérents.');
  }
  for (const [key, value] of Object.entries(entries)) {
    const path: unknown = JSON.parse(key);
    if (!Array.isArray(path) || path.length > 256) conflict();
    let node = root;
    for (const part of path) {
      if (typeof part !== 'string' && (!Number.isSafeInteger(part) || part < 0)) conflict();
      if (!node.children.has(part)) node.children.set(part, { children: new Map() });
      node = node.children.get(part)!;
    }
    if ('leaf' in node) conflict();
    node.leaf = value;
  }
  function build(node: PathNode): Json {
    if (!node.children.size) return node.leaf!;
    if ('leaf' in node) conflict();
    const pairs = [...node.children].map(([key, v]) => [key, build(v)] as const);
    if (pairs.every(([k]) => typeof k === 'string')) return Object.fromEntries(pairs);
    const result: Json[] = [];
    for (const [k, v] of pairs) {
      if (typeof k !== 'number' || k >= pairs.length) conflict();
      result[k] = v;
    }
    return result;
  }
  return build(root);
}
function schema(v: Json): unknown {
  if (record(v))
    return {
      type: 'object',
      properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, schema(x)])),
      required: Object.keys(v),
    };
  if (Array.isArray(v)) {
    const types = unique(v.map((x) => JSON.stringify(schema(x)))).map((t) => JSON.parse(t));
    return { type: 'array', items: types.length > 1 ? { anyOf: types } : (types[0] ?? {}) };
  }
  return { type: v === null ? 'null' : Number.isInteger(v) ? 'integer' : typeof v };
}
function tsType(v: Json): string {
  if (record(v))
    return (
      '{ ' +
      Object.entries(v)
        .map(([k, x]) => JSON.stringify(k) + ': ' + tsType(x))
        .join('; ') +
      ' }'
    );
  if (Array.isArray(v)) return 'Array<' + (unique(v.map(tsType)).join(' | ') || 'unknown') + '>';
  return v === null ? 'null' : typeof v;
}
const jsonTools: Record<string, (x: Json) => string> = {
  'Formater le JSON': pretty,
  'Valider le JSON': (x) =>
    'JSON valide · ' +
    (Array.isArray(x)
      ? x.length + ' éléments'
      : record(x)
        ? Object.keys(x).length + ' clés'
        : x === null
          ? 'null'
          : typeof x),
  'Compacter le JSON': (x) => JSON.stringify(x),
  'Trier les clés JSON': (x) => pretty(sorted(x)),
  'Aplatir le JSON': (x) => pretty(flatten(x)),
  'Déduire un schéma JSON': (x) => pretty(schema(x)),
  'JSON vers type TypeScript': (x) => 'type Resultat = ' + tsType(x) + ';',
  'Explorer les chemins JSON': (x) =>
    join(
      Object.entries(flatten(x)).map(
        ([key, v]) =>
          JSON.parse(key).reduce(
            (path: string, k: string | number) => path + '[' + JSON.stringify(k) + ']',
            '$',
          ) +
          ' = ' +
          JSON.stringify(v),
      ),
    ),
};
for (const [name, fn] of Object.entries(jsonTools))
  data(name, (s) => fn(JSON.parse(s)), { sample: jsonSample });
data('Reconstruire le JSON aplati', (s) => pretty(unflatten(JSON.parse(s))), {
  sample: pretty(flatten(JSON.parse(jsonSample))),
});
data(
  'Lire un chemin JSON',
  (s, [path]) => {
    let value: Json = JSON.parse(s);
    if (!path) return pretty(value);
    const keys = path.startsWith('/')
      ? path
          .slice(1)
          .split('/')
          .map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'))
      : path
          .replace(/^\$\.?/, '')
          .replace(/\[(\d+)\]/g, '.$1')
          .replace(/^\./, '')
          .split('.');
    for (const k of keys) {
      if (Array.isArray(value) && /^(0|[1-9]\d*)$/.test(k) && Number(k) < value.length)
        value = value[Number(k)];
      else if (record(value) && Object.hasOwn(value, k)) value = value[k];
      else throw new Error('Chemin introuvable.');
    }
    return pretty(value);
  },
  { sample: jsonSample, fields: [field('Chemin pointé ou JSON Pointer', 'pages[0]')] },
);
data('Échapper une chaîne JSON', (s) => JSON.stringify(s), { sample: '« Un "test" »' });
data(
  'Décoder une chaîne JSON',
  (s) => {
    const v = JSON.parse(s);
    if (typeof v !== 'string') throw new Error('Une chaîne JSON entre guillemets est attendue.');
    return v;
  },
  { sample: JSON.stringify('Le "test"') },
);
data(
  'Comparer deux objets JSON',
  async (s, [b]) =>
    (await import('diff'))
      .diffLines(pretty(sorted(JSON.parse(s))), pretty(sorted(JSON.parse(b))))
      .map((c) =>
        join(lines(c.value.trimEnd()).map((line) => (c.added ? '+ ' : c.removed ? '- ' : '  ') + line)),
      )
      .join('\n'),
  { sample: jsonSample, fields: [field('Deuxième objet', '{"titre":"Café","pages":[1,2,3]}')] },
);
const yamlSample = 'titre: Café\npages:\n  - 1\n  - 2';
data('YAML vers JSON', async (s) => pretty((await import('yaml')).parse(s)), { sample: yamlSample });
data('JSON vers YAML', async (s) => (await import('yaml')).stringify(JSON.parse(s)), { sample: jsonSample });
dev(
  'Formater le YAML',
  async (s) => {
    const y = await import('yaml');
    const doc = y.parseDocument(s);
    if (doc.errors.length) throw doc.errors[0];
    return doc.toString();
  },
  { sample: yamlSample },
);

const csvSample = 'Ville;Ventes;Équipe\nLyon;10;Atelier A\nParis;15;Atelier B\nParis;15;Atelier B';
const csvHeader = (label = 'Colonne') => field(label, 'Ville');
const sep = select('Séparateur de sortie', 'Virgule', 'Point-virgule', 'Tabulation', 'Barre verticale');
const separators: Record<string, string> = {
  Virgule: ',',
  'Point-virgule': ';',
  Tabulation: '\t',
  'Barre verticale': '|',
};
async function parseTable(s: string, delimiter = '') {
  const papa = (await import('papaparse')).default;
  const parsed = papa.parse<string[]>(required(s), { skipEmptyLines: true, delimiter });
  const err = parsed.errors.find((e) => e.code !== 'UndetectableDelimiter');
  if (err) throw new Error('CSV illisible · ' + err.message);
  const [header, ...rows] = parsed.data;
  if (!header?.length || header.some((h) => !h.trim()) || unique(header).length !== header.length)
    throw new Error('Les en-têtes doivent être uniques et non vides.');
  const invalid = rows.findIndex((r) => r.length !== header.length);
  if (invalid >= 0)
    throw new Error('Nombre de colonnes incohérent à l’enregistrement ' + (invalid + 2) + '.');
  const col = (label: string) => {
    const i = header.indexOf(label);
    if (i === -1) throw new Error('Colonne introuvable · ' + label);
    return i;
  };
  return {
    header,
    rows,
    col,
    output: (body: string[][], keys = header, delim = parsed.meta.delimiter) =>
      papa.unparse([keys, ...body], { delimiter: delim }),
    objects: () => rows.map((row) => Object.fromEntries(header.map((h, i) => [h, row[i]]))),
  };
}
type Table = Awaited<ReturnType<typeof parseTable>>;
const csv = (name: string, run: (table: Table, params: string[]) => string, fields: Field[] = []) =>
  data(name, async (s, v) => run(await parseTable(s), v), {
    sample: csvSample,
    fields,
    hint: 'CSV ou TSV avec en-têtes sur la première ligne.',
  });
csv(
  'Valider un CSV',
  ({ header, rows }) => 'CSV valide · ' + rows.length + ' lignes de données · ' + header.length + ' colonnes',
);
csv('CSV vers JSON', (t) => pretty(t.objects()));
csv('CSV vers TSV', (t) => t.output(t.rows, t.header, '\t'));
data(
  'TSV vers CSV',
  async (s) => {
    const t = await parseTable(s, '\t');
    return t.output(t.rows, t.header, ',');
  },
  { sample: csvSample.replaceAll(';', '\t') },
);
csv('Changer le séparateur CSV', (t, [delim]) => t.output(t.rows, t.header, separators[delim]), [sep]);
csv('Nettoyer le CSV', (t) =>
  t.output(unique(t.rows.map((r) => JSON.stringify(r.map((c) => c.trim())))).map((r) => JSON.parse(r))),
);
csv('Détecter les doublons CSV', (t) =>
  t.output(
    frequency(t.rows.map((r) => JSON.stringify(r)))
      .filter(([, n]) => n > 1)
      .map(([r, n]) => [String(n), ...JSON.parse(r)]),
    ['Occurrences', ...t.header],
  ),
);
csv('Repérer les cellules vides', ({ header, rows }) =>
  join(header.map((h, i) => h + ' · ' + rows.filter((r) => !r[i].trim()).length + ' vide(s)')),
);
csv(
  'Trier et filtrer le CSV',
  (t, [column, filter, order]) => {
    const i = t.col(column);
    const rows = t.rows
      .filter((r) => r[i].toLowerCase().includes(filter.toLowerCase()))
      .sort((a, b) => a[i].localeCompare(b[i], 'fr', { numeric: true }) * (order === 'Croissant' ? 1 : -1));
    return t.output(rows);
  },
  [csvHeader(), field('Contient'), select('Ordre', 'Croissant', 'Décroissant')],
);
csv(
  'Fusionner deux colonnes CSV',
  (t, [a, b, separator, newName]) => {
    const i = t.col(a),
      j = t.col(b);
    if (t.header.includes(required(newName))) throw new Error('Cet en-tête existe déjà.');
    return t.output(
      t.rows.map((r) => [...r, r[i] + separator + r[j]]),
      [...t.header, newName],
    );
  },
  [
    csvHeader('Première colonne'),
    field('Deuxième colonne', 'Équipe'),
    field('Séparateur', ' / '),
    field('Nouvelle colonne', 'Groupe'),
  ],
);
csv(
  'Diviser une colonne CSV',
  (t, [a, separator]) => {
    const i = t.col(a),
      parts = t.rows.map((r) => r[i].split(separator || ' '));
    const size = parts.reduce((max, row) => Math.max(max, row.length), 0);
    if (!size || size * t.rows.length > 1e6) throw new Error('Taille de tableau incorrecte ou excessive.');
    const extra = Array.from({ length: size }, (_, j) => a + ' ' + (j + 1));
    if (extra.some((h) => t.header.includes(h))) throw new Error('En-têtes en double.');
    return t.output(
      t.rows.map((r, j) => [...r, ...extra.map((_, k) => parts[j][k] ?? '')]),
      [...t.header, ...extra],
    );
  },
  [field('Colonne', 'Équipe'), field('Séparateur', ' ')],
);
csv('Aligner les colonnes CSV', ({ header, rows }) => {
  const all = [header, ...rows];
  const sizes = header.map((_, i) => all.reduce((max, r) => Math.max(max, r[i].length), 0));
  if (sizes.reduce((a, b) => a + b, 0) * all.length > 1e7)
    throw new Error('Trop de données pour l’alignement.');
  return join(all.map((r) => r.map((v, i) => v.padEnd(sizes[i])).join(' │ ')));
});
csv('Analyser les colonnes CSV', ({ header, rows }) =>
  pretty(
    header.map((h, i) => {
      const cells = rows.map((r) => r[i]).filter((c) => c.trim());
      const numeric = cells.map((c) => Number(c.replace(',', '.')));
      return {
        colonne: h,
        remplies: cells.length,
        distinctes: unique(cells).length,
        fréquences: frequency(cells).slice(0, 5),
        ...(numeric.length && numeric.every(Number.isFinite) ? statistics(numeric) : {}),
      };
    }),
  ),
);
csv(
  'Histogramme des valeurs CSV',
  (t, [label]) => {
    const i = t.col(label),
      pairs = frequency(t.rows.map((r) => r[i]));
    return join(pairs.map(([k, n]) => k + '  ' + '█'.repeat(Math.ceil((32 * n) / pairs[0][1])) + ' ' + n));
  },
  [csvHeader()],
);
data(
  'JSON vers CSV',
  async (s, [delimiter]) => {
    const rows = jsonRowsOf(s);
    const fields = unique(rows.flatMap((r) => Object.keys(r)));
    const body = rows.map((r) =>
      fields.map((k) =>
        Object.hasOwn(r, k) ? (typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) : '',
      ),
    );
    return (await import('papaparse')).default.unparse([fields, ...body], {
      delimiter: separators[delimiter],
    });
  },
  { sample: jsonRows, fields: [sep] },
);
const quoted = (s: string) => "'" + s.replaceAll("'", "''") + "'";
function sqlInsert(rows: Record<string, Json>[], table: string) {
  const cols = unique(rows.flatMap((r) => Object.keys(r)));
  if (!cols.length) throw new Error('Aucune colonne.');
  const ident = (k: string) => '"' + required(k).replaceAll('"', '""') + '"';
  const sqlValue = (v: Json) =>
    v == null
      ? 'NULL'
      : typeof v === 'string'
        ? quoted(v)
        : typeof v === 'object'
          ? quoted(JSON.stringify(v))
          : String(v);
  return join(
    rows.map(
      (r) =>
        'INSERT INTO ' +
        ident(table) +
        ' (' +
        cols.map(ident).join(', ') +
        ') VALUES (' +
        cols.map((k) => (Object.hasOwn(r, k) ? sqlValue(r[k]) : 'NULL')).join(', ') +
        ');',
    ),
  );
}
const tableName = field('Table SQL', 'ventes');
csv('CSV vers SQL INSERT', (t, [table]) => sqlInsert(t.objects(), table), [tableName]);
data('JSON vers SQL INSERT', (s, [table]) => sqlInsert(jsonRowsOf(s), table), {
  sample: jsonRows,
  fields: [tableName],
});
for (const format of ['CSV', 'JSON'])
  data(
    'Générer des données fictives ' + format,
    async (_, [count]) => {
      const rows = Array.from({ length: integer(count) }, (_, i) => ({
        id: i + 1,
        ville: ['Lyon', 'Paris', 'Nantes', 'Metz'][uniform(4)],
        montant: uniform(10000) / 100,
        contact: 'contact' + (i + 1) + '@example.org',
      }));
      return format === 'CSV' ? (await import('papaparse')).default.unparse(rows) : pretty(rows);
    },
    { noText: true, fields: [number('Nombre de lignes', 10)] },
  );
function numbers(s: string) {
  const list = required(s)
    .trim()
    .split(/[,;\s]+/)
    .map(Number);
  if (!list.every(Number.isFinite)) throw new Error('Utilisez des nombres avec un point décimal.');
  return list;
}
function statistics(values: number[]) {
  const n = values.length;
  const moyenne = values.reduce((sum, v) => sum + v, 0) / n;
  const variance = values.reduce((sum, v) => sum + (v - moyenne) ** 2, 0) / n;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    minimum: sorted[0],
    maximum: sorted[n - 1],
    moyenne,
    médiane: (sorted[Math.floor(n / 2)] + sorted[Math.floor((n - 1) / 2)]) / 2,
    variance,
    'écart-type population': Math.sqrt(variance),
  };
}
const stats = {
  sample: '10 12 13 17 20',
  hint: 'Séparez les nombres par des espaces ou des virgules. Utilisez un point décimal.',
};
data('Statistiques et écart-type', (s) => pretty(statistics(numbers(s))), stats);
data(
  'Percentile par interpolation',
  (s, [p]) => {
    const values = numbers(s).sort((a, b) => a - b);
    const i = ((values.length - 1) * integer(p, 100, 0)) / 100;
    return String(values[Math.floor(i)] + (i % 1) * (values[Math.ceil(i)] - values[Math.floor(i)]));
  },
  { ...stats, fields: [number('Percentile (%)', 90)] },
);

function byteText(bytes: Uint8Array, base: number) {
  const width = (255).toString(base).length;
  return Array.from(bytes, (b) => b.toString(base).padStart(width, '0')).join(base === 16 ? '' : ' ');
}
function byteParse(s: string, base: number) {
  const width = (255).toString(base).length;
  const tokens = base === 16 ? (s.replace(/\s+/g, '').match(/.{1,2}/g) ?? []) : s.trim().split(/\s+/g);
  if (
    tokens.some(
      (t) =>
        !t ||
        t.length > width ||
        (base === 16 && t.length !== 2) ||
        !/^[a-fA-F0-9]+$/.test(t) ||
        [...t].some((c) => parseInt(c, 16) >= base) ||
        parseInt(t, base) > 255,
    )
  )
    throw new Error('Octet incorrect pour la base ' + base + '.');
  return utf8(Uint8Array.from(tokens, (t) => parseInt(t, base)));
}
for (const [label, base] of Object.entries({ hexadécimal: 16, binaire: 2, octal: 8, décimal: 10 })) {
  dev('UTF-8 vers ' + label, (s) => byteText(encoder.encode(s), base), { sample: 'Café' });
  dev('Décoder des octets en ' + label, (s) => byteParse(s, base), {
    sample: byteText(encoder.encode('Café'), base),
  });
}
function base64(bytes: Uint8Array) {
  let bytesString = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bytesString += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bytesString);
}
dev('Encoder en Base64', (s) => base64(encoder.encode(s)), { sample: 'Café' });
dev(
  'Décoder le Base64',
  (s) =>
    utf8(
      Uint8Array.from(
        atob(
          s
            .replace(/^data:[^,]*;base64,/, '')
            .replaceAll('-', '+')
            .replaceAll('_', '/'),
        ),
        (c) => c.charCodeAt(0),
      ),
    ),
  { sample: 'Q2Fmw6k=' },
);
dev(
  'Encoder en Base32',
  (s) => {
    const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let out = '',
      bits = 0,
      buf = 0;
    for (const byte of encoder.encode(s)) {
      buf = (buf << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        out += table[(buf >> bits) & 31];
      }
    }
    if (bits) out += table[(buf << (5 - bits)) & 31];
    return out.padEnd(Math.ceil(out.length / 8) * 8, '=');
  },
  { sample: 'Café' },
);
dev(
  'Inspecter les points de code Unicode',
  (s) =>
    join(
      Array.from(
        s,
        (c) =>
          JSON.stringify(c) +
          ' · U+' +
          c.codePointAt(0)!.toString(16).padStart(4, '0').toUpperCase() +
          ' · ' +
          byteText(encoder.encode(c), 16),
      ),
    ),
  { sample: 'Café 🐈' },
);
dev(
  'Points de code vers Unicode',
  (s) =>
    s
      .trim()
      .split(/\s+/)
      .map((x) => {
        if (!/^(?:U\+|0x)?[a-f0-9]{1,6}$/i.test(x)) throw new Error('Point de code incorrect.');
        return String.fromCodePoint(parseInt(x.replace(/^U\+/i, ''), 16));
      })
      .join(''),
  { sample: 'U+0041 U+1F600' },
);
dev(
  'Table ASCII',
  () =>
    join(
      Array.from(
        { length: 128 },
        (_, i) =>
          String(i).padStart(3) +
          '  0x' +
          i.toString(16).padStart(2, '0') +
          '  ' +
          JSON.stringify(String.fromCharCode(i)),
      ),
    ),
  { noText: true },
);
dev(
  'Rotation ROT13',
  (s) =>
    s.replace(/[a-z]/gi, (c) => {
      const base = c < 'a' ? 65 : 97;
      return String.fromCharCode(base + ((c.charCodeAt(0) - base + 13) % 26));
    }),
  { sample: 'Bonjour' },
);
const morse =
  '.− −... −.−. −.. . ..−. −−. .... .. .−−− −.− .−.. −− −. −−− .−−. −−.− .−. ... − ..− ...− .−− −..− −.−− −−.. −−−−− .−−−− ..−−− ...−− ....− ..... −.... −−... −−−.. −−−−.'
    .replaceAll('−', '-')
    .split(' ');
const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
dev(
  'Alphabet Morse',
  (s, [mode]) =>
    mode === 'Texte vers Morse'
      ? Array.from(plain(s).toUpperCase(), (c) => (c === ' ' ? '/' : (morse[chars.indexOf(c)] ?? '?'))).join(
          ' ',
        )
      : s
          .trim()
          .split(/\s+/)
          .map((token) => (token === '/' ? ' ' : (chars[morse.indexOf(token)] ?? '?')))
          .join(''),
  {
    sample: 'SOS',
    fields: [select('Sens', 'Texte vers Morse', 'Morse vers texte')],
    hint: 'A à Z et 0 à 9. Séparez les mots par / en Morse.',
  },
);
const encodedUrl = 'https://example.org/notes?q=Caf%C3%A9&utm_source=lettre&fbclid=1';
dev('Encoder un composant d’URL', (s) => encodeURIComponent(s), { sample: 'Café & thé' });
dev('Décoder un composant d’URL', (s) => decodeURIComponent(s), { sample: 'Caf%C3%A9%20%26%20th%C3%A9' });
dev(
  'Inspecter une URL',
  (s) => {
    const u = new URL(s);
    return pretty({
      protocole: u.protocol,
      hôte: u.hostname,
      port: u.port,
      chemin: u.pathname,
      paramètres: [...u.searchParams],
      fragment: u.hash,
    });
  },
  { sample: encodedUrl },
);
for (const broad of [true, false])
  dev(
    broad ? 'Retirer les traceurs d’URL' : 'Supprimer les paramètres UTM',
    (s) =>
      join(
        lines(s)
          .filter((l) => l.trim())
          .map((line) => {
            const url = new URL(line);
            for (const key of [...url.searchParams.keys()]) {
              if (
                /^utm_/i.test(key) ||
                (broad && /^(fbclid|gclid|msclkid|dclid|mc_cid|mc_eid|igshid|twclid|yclid)$/i.test(key))
              )
                url.searchParams.delete(key);
            }
            return url.href;
          }),
      ),
    { sample: encodedUrl, hint: 'Une URL par ligne.' },
  );
dev(
  'Construire une URL de campagne UTM',
  (s, [source, medium, campaign]) => {
    const url = new URL(s);
    for (const [k, v] of Object.entries({ source, medium, campaign }))
      url.searchParams.set('utm_' + k, required(v));
    return url.href;
  },
  {
    sample: 'https://example.org/',
    fields: [field('Source', 'newsletter'), field('Support', 'email'), field('Campagne', 'hiver')],
  },
);
dev(
  'Extraire les paramètres d’URL',
  (s) => pretty([...new URLSearchParams(s.includes('?') ? s.slice(s.indexOf('?') + 1).split('#')[0] : s)]),
  { sample: encodedUrl },
);
dev(
  'Construire les paramètres d’URL',
  (s) => {
    const value = JSON.parse(s);
    if (
      !Array.isArray(value) ||
      !value.every((row) => Array.isArray(row) && row.length === 2 && row.every((v) => typeof v === 'string'))
    )
      throw new Error('Tableau de couples [clé, valeur] attendu.');
    return new URLSearchParams(value).toString();
  },
  { sample: '[["nom","Jean Paul"],["ville","Paris"]]' },
);
const escapeHtml = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
dev('Encoder les entités HTML', escapeHtml, { sample: '<p>Café & thé</p>' });
dev(
  'Décoder les entités HTML',
  (s) => {
    const area = document.createElement('textarea');
    area.innerHTML = s.replaceAll('<', '&lt;');
    return area.value;
  },
  { sample: '&lt;p&gt;Caf&eacute; &amp; th&eacute;&lt;/p&gt;' },
);
const sqlSample = "select id, nom from clients where ville = 'Lyon' order by nom;";
dev('Formater le SQL', async (s) => (await import('sql-formatter')).format(s, { keywordCase: 'upper' }), {
  sample: sqlSample,
});
dev(
  'Générer une clause SQL IN',
  (s, [column]) =>
    '"' +
    required(column).replaceAll('"', '""') +
    '" IN (' +
    lines(required(s)).filter(Boolean).map(quoted).join(', ') +
    ')',
  { sample: 'Lyon\nParis\nLille', fields: [field('Colonne', 'ville')] },
);
for (const [parser, [language, example]] of Object.entries({
  html: ['HTML', '<main><p>Bonjour</p></main>'],
  css: ['CSS', 'p{margin:0;color:red}'],
  markdown: ['Markdown', '# Notes\n\n* Premier\n* Second'],
  babel: ['JavaScript', 'const notes={ville:"Metz",n:1}'],
})) {
  dev(
    'Formater le ' + language,
    async (s) => {
      const prettier = await import('prettier/standalone');
      const plugins =
        parser === 'html'
          ? [await import('prettier/plugins/html')]
          : parser === 'css'
            ? [await import('prettier/plugins/postcss')]
            : parser === 'markdown'
              ? [await import('prettier/plugins/markdown')]
              : [await import('prettier/plugins/babel'), await import('prettier/plugins/estree')];
      return prettier.format(s, { parser, plugins });
    },
    { sample: example },
  );
}
function xmlDocument(s: string) {
  const doc = new DOMParser().parseFromString(s, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) throw new Error(err.textContent?.slice(0, 200) ?? 'XML invalide.');
  return doc;
}
dev('Valider le XML', (s) => 'XML valide · ' + xmlDocument(s).documentElement.tagName, {
  sample: '<note>OK</note>',
});
dev(
  'Indenter le XML',
  (s) => {
    const xml = xmlDocument(s);
    function indent(node: Element, space: string) {
      if (
        !node.children.length ||
        node.getAttribute('xml:space') === 'preserve' ||
        [...node.childNodes].some((n) => n.nodeType === 4 || (n.nodeType === 3 && n.textContent?.trim()))
      )
        return;
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 3) {
          n.remove();
          continue;
        }
        node.insertBefore(xml.createTextNode('\n' + space + '  '), n);
        if (n.nodeType === 1) indent(n as Element, space + '  ');
      }
      node.append(xml.createTextNode('\n' + space));
    }
    indent(xml.documentElement, '');
    return new XMLSerializer().serializeToString(xml);
  },
  { sample: '<notes><note>Bonjour</note><note>OK</note></notes>' },
);
dev('Échapper une expression régulière', (s) => s.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'), {
  sample: '[test] a.b?',
});
dev(
  'Bibliothèque de motifs RegExp',
  () => join(Object.entries(extractors).map(([name, re]) => name + '\n' + re.toString() + '\n')),
  { noText: true },
);
const regexFields = [field('Expression (sans délimiteurs)', '[0-9]+'), field('Options', 'gu')];
for (const mode of ['Tester', 'Extraire', 'Séparer', 'Remplacer'])
  dev(
    mode + ' avec une expression régulière',
    (s, [pattern, flags, replacement]) =>
      new Promise<string>((resolve, reject) => {
        const worker = new Worker(new URL('./transformRegex.worker.ts', import.meta.url), { type: 'module' });
        const timer = setTimeout(() => {
          worker.terminate();
          reject(new Error('Expression trop coûteuse. Simplifiez le motif.'));
        }, 2000);
        const close = () => {
          clearTimeout(timer);
          worker.terminate();
        };
        worker.onmessage = ({ data }) => {
          close();
          if (data.error) reject(new Error(data.error));
          else resolve(data.result);
        };
        worker.onerror = () => {
          close();
          reject(new Error('Moteur RegExp indisponible.'));
        };
        worker.postMessage({ s, pattern, flags, replacement, mode });
      }),
    {
      sample: 'Ligne 12, colonne 34',
      fields: mode === 'Remplacer' ? [...regexFields, field('Remplacement', '…')] : regexFields,
      hint: 'RegExp JavaScript. Arrêt automatique au bout de 2 secondes.',
    },
  );
dev('Nom de branche Git', (s, [prefix]) => prefix + '/' + required(slug(s)), {
  sample: 'Ajout de la barre de recherche',
  fields: [select('Préfixe', 'feature', 'fix', 'docs', 'refactor', 'test')],
});
dev(
  'Message de commit conventionnel',
  (s, [kind, scope]) => kind + (scope ? '(' + scope + ')' : '') + ': ' + compact(required(s)),
  {
    sample: 'ajouter le tri des lignes',
    fields: [
      select('Type', 'feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'chore', 'build', 'ci'),
      field('Portée', 'texte'),
    ],
  },
);
dev(
  'Générer un .gitignore',
  (_, [stack]) => {
    const patterns: Record<string, string[]> = {
      Node: ['node_modules/', 'dist/', 'coverage/'],
      Rust: ['target/'],
      Python: ['.venv/', '__pycache__/', '*.pyc', '.pytest_cache/'],
      Java: ['*.class', 'target/', '.gradle/', 'build/'],
    };
    return join(['.env', '.env.*', '!.env.example', '.DS_Store', 'Thumbs.db', '*.log', ...patterns[stack]]);
  },
  { noText: true, fields: [select('Projet', 'Node', 'Rust', 'Python', 'Java')] },
);
dev(
  'Analyser une URL GitHub',
  (s) => {
    const u = new URL(s);
    const [owner, repo, kind, ref, ...path] = u.pathname.slice(1).split('/');
    if (!['github.com', 'www.github.com'].includes(u.hostname) || !owner || !repo)
      throw new Error('URL de dépôt attendue.');
    return pretty({
      organisation: owner,
      dépôt: repo.replace(/\.git$/, ''),
      section: kind,
      référence: ref,
      chemin: path.join('/'),
    });
  },
  { sample: 'https://github.com/example/studio/blob/main/README.md' },
);
function parseVersion(s: string) {
  const m = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\w.-]+))?(?:\+([\w.-]+))?$/.exec(s.trim());
  if (
    !m ||
    m.slice(4).some((v) => v?.split('.').some((t) => !/^[a-zA-Z0-9-]+$/.test(t))) ||
    m[4]?.split('.').some((t) => /^0\d+$/.test(t))
  )
    throw new Error('Version SemVer invalide.');
  return {
    majeure: integer(m[1], 1e9, 0),
    mineure: integer(m[2], 1e9, 0),
    correctif: integer(m[3], 1e9, 0),
    préversion: m[4],
    construction: m[5],
  };
}
dev('Analyser une version SemVer', (s) => pretty(parseVersion(s)), { sample: '0.9.4-rc.1+12' });
dev(
  'Calculer la prochaine version SemVer',
  (s, [type]) => {
    const { majeure: a, mineure: b, correctif: c } = parseVersion(s);
    return (type === 'Majeure' ? [a + 1, 0, 0] : type === 'Mineure' ? [a, b + 1, 0] : [a, b, c + 1]).join(
      '.',
    );
  },
  { sample: '0.9.3', fields: [select('Incrément', 'Correctif', 'Mineure', 'Majeure')] },
);
dev(
  'Calculer les droits chmod',
  (s) => {
    const value = s.trim();
    const pattern = 'rwxrwxrwx';
    if (/^[0-7]{3}$/.test(value))
      return [...pattern].map((c, i) => (parseInt(value, 8) & (1 << (8 - i)) ? c : '-')).join('');
    if (!/^([r-][w-][x-]){3}$/.test(value)) throw new Error('Exemple attendu : 755 ou rwxr-xr-x.');
    return parseInt(value.replaceAll('-', '0').replace(/[rwx]/g, '1'), 2).toString(8).padStart(3, '0');
  },
  { sample: '755' },
);
dev(
  'Informations du navigateur local',
  () =>
    pretty({
      agent: navigator.userAgent,
      langues: navigator.languages,
      plateforme: navigator.platform,
      processeurs: navigator.hardwareConcurrency,
      écran: [screen.width, screen.height],
      fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  { noText: true },
);

const amount = number('Quantité', 1);
const digits = '0123456789';
const alpha = latin + digits;
const symbols = '!?@#$%&*+-_:.,=';
function generate(count: string, fn: () => string) {
  return join(Array.from({ length: integer(count, 200) }, fn));
}
security(
  'Générer des mots de passe',
  (_, [len, count, style]) => {
    const n = integer(len, 256, 12);
    const alphabet = style === 'Alphanumérique' ? alpha : alpha + symbols;
    return generate(count, () => {
      let password;
      do {
        password = randomString(alphabet, n);
      } while (
        !/[a-z]/.test(password) ||
        !/[A-Z]/.test(password) ||
        !/\d/.test(password) ||
        (alphabet !== alpha && !/[^a-zA-Z0-9]/.test(password))
      );
      return password;
    });
  },
  {
    noText: true,
    fields: [number('Longueur', 24), amount, select('Caractères', 'Avec symboles', 'Alphanumérique')],
  },
);
const dictionary =
  'ambre ancre arbre aurore brique brume cacao calme canal carte chat chiffre ciel citron cuivre dune eau encre espace etoile fable falaise fenetre feuille flamme foret fruit glace grain herbe hiver ile jardin jasmin lac lampe livre lune maison matin mer miroir montagne nuage nuit ocean oiseau ombre page papier parfum perle piano pluie pomme porte prairie quartz rayon riviere roche rose sable saison soleil source terre tigre toile train vague vent verre violet'.split(
    ' ',
  );
security(
  'Générer une phrase de passe',
  (_, [size, count]) =>
    generate(count, () =>
      Array.from({ length: integer(size, 64, 16) }, () => dictionary[uniform(dictionary.length)]).join('-'),
    ),
  {
    noText: true,
    fields: [number('Mots par phrase', 20), amount],
    hint: 'Liste locale de ' + dictionary.length + ' mots. Seize mots minimum par phrase.',
  },
);
security(
  'Tirer un code PIN',
  (_, [len, count]) => generate(count, () => randomString(digits, integer(len, 16, 4))),
  { noText: true, fields: [number('Chiffres', 6), amount] },
);
security(
  'Générer une chaîne aléatoire',
  (_, [set, len]) => {
    const symbols = unique([...required(set)]);
    if (symbols.length < 2) throw new Error('Choisissez plusieurs caractères.');
    return Array.from({ length: integer(len, 4096) }, () => symbols[uniform(symbols.length)]).join('');
  },
  { noText: true, fields: [field('Alphabet', alpha), number('Longueur', 32)] },
);
security(
  'Générer des octets aléatoires',
  (_, [size, fmt]) => {
    const bytes = crypto.getRandomValues(new Uint8Array(integer(size, 4096)));
    return fmt === 'Base64' ? base64(bytes) : byteText(bytes, 16);
  },
  { noText: true, fields: [number('Octets', 32), select('Format', 'Hexadécimal', 'Base64')] },
);
security(
  'Empreinte SHA du texte',
  async (s, [hash, fmt]) => {
    const bytes = new Uint8Array(await crypto.subtle.digest(hash, encoder.encode(s)));
    return fmt === 'Base64' ? base64(bytes) : byteText(bytes, 16);
  },
  {
    sample: 'Café',
    fields: [
      select('Algorithme', 'SHA-256', 'SHA-384', 'SHA-512'),
      select('Format', 'Hexadécimal', 'Base64'),
    ],
  },
);
security(
  'Masquer des données personnelles',
  (s, [what, custom]) => {
    if (what === 'Texte exact') return s.replaceAll(required(custom), '[masqué]');
    for (const [name, re] of Object.entries(extractors)) {
      if (name === 'adresses e-mail' && what !== 'Téléphones') s = s.replace(re, '[courriel]');
      if (name.startsWith('numéros de téléphone') && what !== 'Courriels') s = s.replace(re, '[téléphone]');
    }
    return s;
  },
  {
    sample: 'contact@example.org • +33 1 23 45 67 89',
    fields: [
      select('Détection', 'Courriels et téléphones', 'Courriels', 'Téléphones', 'Texte exact'),
      field('Texte exact'),
    ],
    hint: 'Détection indicative. Relisez le texte avant de le partager.',
  },
);
dev(
  'Générer un UUID',
  (_, [type, count]) =>
    generate(count, () => {
      if (type === 'Version 4') return crypto.randomUUID();
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      for (let i = 0, t = Date.now(); i < 6; i++, t = Math.floor(t / 256)) bytes[5 - i] = t & 255;
      bytes[6] = (bytes[6] & 15) | 0x70;
      bytes[8] = (bytes[8] & 63) | 0x80;
      const hex = byteText(bytes, 16);
      return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join(
        '-',
      );
    }),
  { noText: true, fields: [select('Type', 'Version 4', 'Version 7'), amount] },
);
dev(
  'Générer un identifiant court (Nano ID)',
  (_, [len, count]) => generate(count, () => randomString(alpha + '-_', integer(len, 256))),
  { noText: true, fields: [number('Longueur', 21), amount] },
);
dev(
  'Horodatage Unix et date ISO',
  (s, [unit]) => {
    const input = s.trim();
    const date = !input
      ? new Date()
      : /^-?\d+$/.test(input)
        ? new Date(Number(input) * (unit === 'Secondes' ? 1000 : 1))
        : new Date(input);
    return pretty({
      utc: date.toISOString(),
      local: date.toLocaleString('fr-FR'),
      secondes: Math.floor(date.getTime() / 1000),
      millisecondes: date.getTime(),
    });
  },
  {
    sample: '2026-01-01T10:00:00Z',
    fields: [select('Unité en entrée', 'Secondes', 'Millisecondes')],
    hint: 'Date ISO 8601, horodatage Unix ou champ vide pour maintenant.',
  },
);
dev(
  'Identifier un type MIME',
  (s) => {
    const types: Record<string, string> = {
      html: 'text/html',
      css: 'text/css',
      txt: 'text/plain',
      md: 'text/markdown',
      js: 'text/javascript',
      json: 'application/json',
      pdf: 'application/pdf',
      csv: 'text/csv',
      xml: 'application/xml',
      svg: 'image/svg+xml',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      png: 'image/png',
      webp: 'image/webp',
      avif: 'image/avif',
      mp4: 'video/mp4',
      webm: 'video/webm',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      woff2: 'font/woff2',
      zip: 'application/zip',
      gz: 'application/gzip',
      wasm: 'application/wasm',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };
    return join(
      lines(s).map((v) => {
        const term = v.trim().toLowerCase();
        const matches = Object.entries(types)
          .filter(([ext, mime]) => mime === term || ext === term.split('.').at(-1))
          .map(([ext, mime]) => ext + ' · ' + mime);
        return matches.length ? join(matches) : 'Extension inconnue · ' + v;
      }),
    );
  },
  {
    sample: 'notes.pdf\nimage/jpeg\ncss',
    hint: 'Types courants, un nom de fichier ou un type MIME par ligne.',
  },
);
dev(
  'Signification des codes HTTP',
  (s) => {
    const codes: Record<string, string> = {
      '100': 'Continuer',
      '101': 'Changement de protocole',
      '200': 'Succès',
      '201': 'Créé',
      '202': 'Accepté',
      '204': 'Aucun contenu',
      '206': 'Contenu partiel',
      '301': 'Déplacement permanent',
      '302': 'Redirection temporaire',
      '303': 'Voir une autre ressource',
      '304': 'Non modifié',
      '307': 'Redirection temporaire conservant la méthode',
      '308': 'Redirection permanente conservant la méthode',
      '400': 'Requête incorrecte',
      '401': 'Authentification requise',
      '403': 'Accès refusé',
      '404': 'Introuvable',
      '405': 'Méthode refusée',
      '406': 'Non acceptable',
      '408': 'Délai de requête dépassé',
      '409': 'Conflit',
      '410': 'Supprimé',
      '413': 'Contenu trop volumineux',
      '415': 'Format non pris en charge',
      '422': 'Contenu impossible à traiter',
      '429': 'Trop de requêtes',
      '500': 'Erreur interne du serveur',
      '501': 'Non implémenté',
      '502': 'Réponse de passerelle invalide',
      '503': 'Service indisponible',
      '504': 'Délai de passerelle dépassé',
    };
    return join(
      Object.entries(codes)
        .filter(
          ([code, label]) =>
            code.startsWith(s.trim()) || label.toLowerCase().includes(s.trim().toLowerCase()),
        )
        .map(([code, label]) => code + ' · ' + label),
    );
  },
  { sample: '4', hint: 'Codes courants. Saisissez un préfixe ou laissez vide pour afficher la liste.' },
);

// Address arithmetic only. Never resolve a host or send network requests.
function ipv4(value: string) {
  const octets = value.trim().split('.');
  if (octets.length !== 4 || octets.some((x) => !/^(?:0|[1-9]\d{0,2})$/.test(x) || Number(x) > 255))
    throw new Error('Adresse IPv4 attendue, par exemple 192.0.2.1.');
  return octets.reduce((n, part) => n * 256 + Number(part), 0);
}
function formatIPv4(n: number) {
  return [24, 16, 8, 0].map((bits) => (n >>> bits) & 255).join('.');
}
function subnet(value: string) {
  const m = /^([\d.]+)\/(\d{1,2})$/.exec(value.trim());
  if (!m) throw new Error('Notation CIDR attendue, par exemple 192.0.2.0/24.');
  const ip = ipv4(m[1]),
    prefix = integer(m[2], 32, 0);
  const size = 2 ** (32 - prefix);
  const first = Math.floor(ip / size) * size;
  return { first, last: first + size - 1, size, prefix };
}
dev(
  'Calculer un sous-réseau IPv4',
  (s) => {
    const { first, last, size, prefix } = subnet(s);
    return pretty({
      réseau: formatIPv4(first) + '/' + prefix,
      masque: formatIPv4(2 ** 32 - size),
      adresses: size,
      début: formatIPv4(first),
      fin: formatIPv4(last),
    });
  },
  { sample: '192.0.2.34/26', hint: 'Calcul local du masque et des limites du bloc CIDR.' },
);
dev(
  'Diviser un préfixe CIDR IPv4',
  (s, [target]) => {
    const { first, prefix } = subnet(s);
    const bits = integer(target, 32, prefix);
    const count = 2 ** (bits - prefix);
    if (count > 4096) throw new Error('Choisissez un préfixe produisant au plus 4 096 sous-réseaux.');
    return join(
      Array.from({ length: count }, (_, i) => formatIPv4(first + i * 2 ** (32 - bits)) + '/' + bits),
    );
  },
  { sample: '192.0.2.0/24', fields: [number('Nouveau préfixe', 26)] },
);
dev(
  'Plage IPv4 en blocs CIDR',
  (s, [end]) => {
    let start = ipv4(s);
    const last = ipv4(end);
    if (last < start) throw new Error('La fin doit suivre le début de la plage.');
    const blocks: string[] = [];
    while (start <= last) {
      let size = 1;
      while (start % (size * 2) === 0 && size * 2 <= last - start + 1) size *= 2;
      blocks.push(formatIPv4(start) + '/' + (32 - Math.log2(size)));
      start += size;
    }
    return join(blocks);
  },
  { sample: '192.0.2.0', fields: [field('Dernière adresse', '192.0.2.127')] },
);
dev(
  'Convertir une adresse IPv4',
  (s) => {
    const value = s.trim();
    const ip = value.includes('.') ? ipv4(value) : integer(value, 2 ** 32 - 1, 0);
    return pretty({
      adresse: formatIPv4(ip),
      entier: ip,
      hexadécimal: '0x' + ip.toString(16).padStart(8, '0'),
      binaire: ip.toString(2).padStart(32, '0'),
    });
  },
  { sample: '192.0.2.1', hint: 'IPv4 décimale pointée ou entier non signé sur 32 bits.' },
);
function formatIPv6(value: bigint) {
  const words = value
    .toString(16)
    .padStart(32, '0')
    .match(/.{4}/g)!
    .map((x) => parseInt(x, 16).toString(16));
  let start = -1,
    length = 1;
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (words[j] === '0') j++;
    if (j - i > length) {
      start = i;
      length = j - i;
    }
  }
  return start === -1
    ? words.join(':')
    : words.slice(0, start).join(':') + '::' + words.slice(start + length).join(':');
}
dev(
  'Développer une adresse et un préfixe IPv6',
  (s) => {
    const [addr, prefix = '128', extra] = s.trim().split('/');
    if (
      extra !== undefined ||
      !/^\d{1,3}$/.test(prefix) ||
      !/^[0-9a-f:]+$/i.test(addr) ||
      !addr.includes(':')
    )
      throw new Error('Adresse IPv6 hexadécimale invalide.');
    const bits = integer(prefix, 128, 0);
    // The URL constructor parses IPv6 locally and rejects malformed hextets.
    const normalized = new URL('http://[' + addr + ']/').hostname.slice(1, -1);
    const [a, b] = normalized.split('::');
    const left = a ? a.split(':') : [],
      right = b ? b.split(':') : [];
    const full = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right].map((g) =>
      g.padStart(4, '0'),
    );
    const ip = BigInt('0x' + full.join(''));
    const size = 1n << BigInt(128 - bits);
    const network = ip - (ip % size);
    return pretty({
      adresse: formatIPv6(ip),
      développée: full.join(':'),
      réseau: formatIPv6(network) + '/' + bits,
      dernière: formatIPv6(network + size - 1n),
      adresses: size.toString(),
    });
  },
  {
    sample: '2001:db8::1/64',
    hint: 'Huit groupes hexadécimaux ou notation abrégée avec :: et préfixe facultatif.',
  },
);

const searchable = (name: string, terms: Record<string, string>, sample: string) =>
  dev(
    name,
    (s) => {
      const q = s.trim().toLowerCase();
      return (
        join(
          Object.entries(terms)
            .filter(([a, b]) => (a + ' ' + b).toLowerCase().includes(q))
            .map(([a, b]) => a + '  ·  ' + b),
        ) || 'Aucune correspondance.'
      );
    },
    { sample, hint: 'Recherchez un mot ou laissez la source vide pour afficher toute la liste.' },
  );
searchable(
  'Aide-mémoire des commandes Git',
  {
    'git init': 'Initialiser un dépôt dans le dossier courant.',
    'git status -sb': 'Afficher la branche et les fichiers modifiés.',
    'git add <chemin>': 'Indexer les modifications du fichier indiqué.',
    'git add -p': 'Indexer des modifications une par une.',
    'git diff': 'Voir les modifications non indexées.',
    'git diff --staged': 'Examiner les modifications prêtes à valider.',
    'git commit -m "message"': 'Enregistrer les modifications indexées.',
    'git log --oneline --graph': 'Parcourir l’historique des commits.',
    'git show <révision>': 'Voir les détails d’une révision.',
    'git branch': 'Lister les branches locales.',
    'git branch --merged': 'Voir les branches déjà fusionnées.',
    'git switch <branche>': 'Changer de branche.',
    'git switch -c <branche>': 'Créer une branche et y passer.',
    'git stash list': 'Lister les modifications mises de côté.',
    'git tag --list': 'Lister les étiquettes.',
    'git worktree list': 'Voir les dossiers de travail associés.',
    'git ls-files': 'Lister les fichiers suivis.',
    'git blame <chemin>': 'Retrouver la révision associée à chaque ligne.',
    'git check-ignore -v <chemin>': 'Identifier la règle qui ignore un fichier.',
    'git help <commande>': 'Lire la documentation locale de Git.',
  },
  'branche',
);
searchable(
  'Référence des en-têtes HTTP',
  {
    Accept: 'Types de contenu attendus.',
    'Accept-Encoding': 'Encodages de réponse acceptés.',
    'Accept-Language': 'Langues préférées.',
    'Cache-Control': 'Directives de mise en cache.',
    'Content-Disposition': 'Affichage intégré ou pièce jointe.',
    'Content-Encoding': 'Encodage appliqué au contenu.',
    'Content-Language': 'Langue du contenu.',
    'Content-Length': 'Taille du corps en octets.',
    'Content-Type': 'Type de contenu et jeu de caractères éventuel.',
    Date: 'Date de génération du message.',
    ETag: 'Identifiant d’une version de la ressource.',
    Expires: 'Date d’expiration de la réponse en cache.',
    'If-Modified-Since': 'Condition fondée sur la date de modification.',
    'If-None-Match': 'Condition de revalidation avec un identifiant ETag.',
    'Last-Modified': 'Dernière modification connue de la ressource.',
    Location: 'Adresse de destination ou de la ressource créée.',
    Range: 'Partie de la ressource demandée.',
    'Retry-After': 'Délai avant une nouvelle tentative.',
    Vary: 'En-têtes de requête qui influencent la mise en cache.',
  },
  'contenu',
);
dev(
  'Lire une expression cron',
  (s) => {
    const parts = s.trim().split(/\s+/);
    if (parts.length !== 5) throw new Error('Cinq champs numériques sont attendus.');
    const labels = ['Minutes', 'Heures', 'Jours du mois', 'Mois', 'Jours de la semaine (0 et 7 = dimanche)'];
    const ranges = [
      [0, 59],
      [0, 23],
      [1, 31],
      [1, 12],
      [0, 7],
    ];
    return join(
      parts.map((part, i) => {
        const [min, max] = ranges[i];
        const numbers = new Set<number>();
        for (const segment of part.split(',')) {
          const match = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(segment);
          if (!match || (match[1] === '*' && match[2]) || (match[1] !== '*' && !match[2] && match[3]))
            throw new Error('Champ cron invalide · ' + labels[i]);
          const first = match[1] === '*' ? min : integer(match[1], max, min);
          const last = match[1] === '*' ? max : match[2] ? integer(match[2], max, first) : first;
          const step = match[3] ? integer(match[3], max - min + 1) : 1;
          for (let j = first; j <= last; j += step) numbers.add(j);
        }
        return (
          labels[i] +
          ' · ' +
          (numbers.size === max - min + 1
            ? 'Toutes les valeurs'
            : [...numbers].sort((a, b) => a - b).join(', '))
        );
      }),
    );
  },
  {
    sample: '*/15 8-18 * * 1-5',
    hint: 'Liste les valeurs de chaque champ numérique. Accepte les plages, virgules et pas.',
  },
);
dev(
  'Construire une expression cron',
  (_, [minute, hour, days]) => {
    const m = integer(minute, 59, 0),
      h = integer(hour, 23, 0);
    return (
      m +
      ' ' +
      h +
      ' * * ' +
      (days === 'Tous les jours' ? '*' : days === 'Du lundi au vendredi' ? '1-5' : '0,6')
    );
  },
  {
    noText: true,
    fields: [
      number('Minute', 30),
      number('Heure', 8),
      select('Jours', 'Tous les jours', 'Du lundi au vendredi', 'Week-end'),
    ],
  },
);
dev(
  'Comparer deux versions SemVer',
  (s, [other]) => {
    const a = parseVersion(s),
      b = parseVersion(other);
    let order = a.majeure - b.majeure || a.mineure - b.mineure || a.correctif - b.correctif;
    if (!order) {
      if (!a.préversion || !b.préversion) order = Number(!!b.préversion) - Number(!!a.préversion);
      else {
        const left = a.préversion.split('.'),
          right = b.préversion.split('.');
        for (let i = 0; i < Math.min(left.length, right.length); i++) {
          const x = left[i],
            y = right[i];
          if (x === y) continue;
          const xn = /^\d+$/.test(x),
            yn = /^\d+$/.test(y);
          order =
            xn !== yn ? (xn ? -1 : 1) : xn && x.length !== y.length ? x.length - y.length : x < y ? -1 : 1;
          break;
        }
        if (!order) order = left.length - right.length;
      }
    }
    return s.trim() + (order > 0 ? ' > ' : order < 0 ? ' < ' : ' = ') + other.trim();
  },
  { sample: '1.2.0-rc.9', fields: [field('Autre version', '1.2.0-rc.10')] },
);

function inertHtml(s: string) {
  const tpl = document.createElement('template');
  tpl.innerHTML = s;
  // Content stays in the inert template. Never insert imported markup into the document.
  for (const el of tpl.content.querySelectorAll('script,style,noscript,template,object,iframe')) el.remove();
  return tpl.content;
}
function markdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element) && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return '';
  const content = [...node.childNodes].map(markdown).join('');
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) return content.replace(/\n{3,}/g, '\n\n').trim();
  const element = node as Element,
    tag = element.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return '\n\n' + '#'.repeat(Number(tag[1])) + ' ' + content + '\n\n';
  switch (tag) {
    case 'p':
    case 'div':
    case 'ol':
    case 'ul':
      return '\n\n' + content.trimEnd() + '\n\n';
    case 'br':
      return '  \n';
    case 'hr':
      return '\n\n---\n\n';
    case 'strong':
    case 'b':
      return '**' + content + '**';
    case 'em':
    case 'i':
      return '*' + content + '*';
    case 'del':
    case 's':
      return '~~' + content + '~~';
    case 'li':
      return (element.parentElement?.tagName === 'OL' ? '1. ' : '- ') + content + '\n';
    case 'blockquote':
      return '\n\n' + join(lines(content.trim()).map((line) => '> ' + line)) + '\n\n';
    case 'a':
    case 'img': {
      const url = element.getAttribute(tag === 'a' ? 'href' : 'src') ?? '';
      const alt = tag === 'a' ? content : (element.getAttribute('alt') ?? '');
      if (!/^(?:https?:\/\/|mailto:|#|\/(?!\/))/i.test(url)) return alt;
      return (tag === 'a' ? '' : '!') + '[' + alt + '](' + url + ')';
    }
    default:
      return content;
  }
}
text('HTML vers Markdown', (s) => markdown(inertHtml(s)), {
  sample: '<h1>Compte rendu</h1><p>Une <strong>note</strong>.</p>',
  hint: 'Titres, paragraphes, listes, citations, emphase et liens simples.',
});
text(
  'Markdown vers texte brut',
  async (s) => inertHtml(await (await import('marked')).marked.parse(s)).textContent?.trim() ?? '',
  { sample: '# Notes\n- **Important**' },
);
text(
  'Petites capitales',
  (s) => s.replace(/[a-z]/gi, (c) => 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘQʀꜱᴛᴜᴠᴡxʏᴢ'[c.toLowerCase().charCodeAt(0) - 97]),
  { sample: 'Studio PDF' },
);
text(
  'Générer du faux texte (Lorem ipsum)',
  (_, [paragraphs, n]) => {
    const pool =
      'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur'.split(
        ' ',
      );
    return Array.from({ length: integer(paragraphs, 50) }, (_, i) =>
      Array.from({ length: integer(n, 300) }, (_, j) => {
        const word = !i && j < 8 ? pool[j] : pool[uniform(pool.length)];
        return (j % 12 === 0 ? title(word) : word) + (j % 12 === 11 || j === Number(n) - 1 ? '.' : '');
      }).join(' '),
    ).join('\n\n');
  },
  { noText: true, fields: [number('Paragraphes', 3), number('Mots par paragraphe', 48)] },
);
text(
  'Analyser la fréquence des mots',
  (s) => join(frequency(words(s.toLowerCase())).map(([word, count]) => count + '\t' + word)),
  { sample },
);
text('Normaliser le texte Unicode', (s, [form]) => s.normalize(form), {
  sample: 'Cafe\u0301, 𝐒𝐭𝐮𝐝𝐢𝐨',
  fields: [select('Forme Unicode', 'NFC', 'NFD', 'NFKC', 'NFKD')],
});
dev(
  'Exporter du code en image PNG',
  async (s, [mode, size]) => {
    const font = integer(size, 42, 10);
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d');
    if (!ctx) throw new Error('Dessin indisponible.');
    const rows = lines(required(s).replaceAll('\t', '    '));
    const style = font + 'px "JetBrains Mono", monospace';
    ctx.font = style;
    const w = Math.ceil(rows.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 200)) + 64;
    const h = 64 + rows.length * font * 1.5;
    if (w > 8192 || h > 8192 || w * h > 16000000) throw new Error('Réduisez la taille de l’extrait.');
    c.width = w;
    c.height = Math.ceil(h);
    ctx.fillStyle = mode === 'Clair' ? '#f8fafc' : '#171c26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = mode === 'Clair' ? '#10131c' : '#e2ecff';
    ctx.font = style;
    rows.forEach((line, i) => ctx.fillText(line, 32, 32 + font * (1 + i * 1.5)));
    const blob = await new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Export PNG impossible.')))),
    );
    return { blob, filename: 'extrait.png' };
  },
  {
    sample: 'const atelier = "Studio";\nconsole.log(atelier);',
    fields: [select('Thème', 'Sombre', 'Clair'), number('Corps (px)', 18)],
  },
);

data(
  'Graphique CSV en SVG',
  async (s, [x, y, mode]) => {
    const table = await parseTable(s);
    const label = table.col(x),
      value = table.col(y);
    if (!table.rows.length || table.rows.length > 150)
      throw new Error('Choisissez un CSV de 1 à 150 lignes de données.');
    const entries = table.rows.map((row) => {
      const v = Number(required(row[value]).replace(',', '.'));
      if (!Number.isFinite(v)) throw new Error('La colonne de valeurs doit être numérique.');
      return { label: row[label], v };
    });
    const min = Math.min(0, ...entries.map(({ v }) => v)),
      max = Math.max(0, ...entries.map(({ v }) => v));
    const delta = max - min || 1;
    if (!Number.isFinite(delta)) throw new Error('Valeurs hors limites.');
    const h = 450,
      w = Math.max(640, entries.length * 100 + 100),
      step = (w - 100) / entries.length;
    const scale = (value: number) => 340 - ((value - min) / delta) * 250;
    const zero = scale(0);
    const components = [
      '<rect width="100%" height="100%" fill="#fff"/>',
      '<text x="50" y="46" font-size="24" font-weight="bold">' +
        escapeHtml(y.slice(0, 42)) +
        ' / ' +
        escapeHtml(x.slice(0, 42)) +
        '</text>',
      '<path d="M50 ' + zero + ' H' + (w - 50) + '" stroke="#64748b"/>',
    ];
    const points: string[] = [];
    entries.forEach(({ label, v }, i) => {
      const center = 50 + (i + 0.5) * step,
        py = scale(v);
      points.push(center + ',' + py);
      if (mode === 'Barres')
        components.push(
          '<rect x="' +
            (center - step * 0.3) +
            '" y="' +
            Math.min(zero, py) +
            '" width="' +
            step * 0.6 +
            '" height="' +
            Math.abs(zero - py) +
            '" rx="3" fill="#12569c"/>',
        );
      else components.push('<circle cx="' + center + '" cy="' + py + '" r="5" fill="#12569c"/>');
      components.push(
        '<text text-anchor="middle" x="' +
          center +
          '" y="' +
          (py + (v >= 0 ? -12 : 22)) +
          '">' +
          Number(v.toPrecision(5)) +
          '</text>',
      );
      components.push(
        '<text text-anchor="middle" x="' +
          center +
          '" y="395">' +
          escapeHtml(label.length > 10 ? label.slice(0, 9) + '…' : label) +
          '</text>',
      );
    });
    if (mode === 'Courbe')
      components.push(
        '<polyline points="' + points.join(' ') + '" stroke="#12569c" fill="none" stroke-width="2"/>',
      );
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '" viewBox="0 0 ' +
      w +
      ' ' +
      h +
      '" font-family="sans-serif" font-size="14" fill="#152839">' +
      components.join('') +
      '</svg>';
    return {
      blob: new Blob([svg.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')], { type: 'image/svg+xml' }),
      filename: 'graphique.svg',
    };
  },
  {
    sample: 'Ville;Ventes\nLyon;10\nParis;15\nLille;14\nNantes;7',
    fields: [field('Étiquettes', 'Ville'), field('Valeurs', 'Ventes'), select('Style', 'Barres', 'Courbe')],
  },
);

dev('Tester le clavier', () => 'Activez la zone de test pour vérifier chaque touche.', {
  noText: true,
  hint: 'Vérifier le clavier, les modificateurs et les combinaisons de touches.',
});

// Conservative whitespace-only compression. Quoted data is copied exactly, including doubled
// SQL quotes, CSS backslash escapes and PostgreSQL dollar-quoted function bodies.
function compactCode(input: string, mode: 'css' | 'sql') {
  const sql = mode === 'sql';
  let i = 0,
    pending = '',
    out = '';
  function append(text: string) {
    const prev = out.at(-1) ?? '';
    const punctuation = sql ? /[,);]/ : /[,;{}]/;
    const after = sql ? /[(,]/ : /[,;{}:]/;
    if (out && pending && !punctuation.test(text[0]) && !after.test(prev)) {
      // Preserve line breaks joining adjacent SQL string literals.
      out += sql && prev === "'" && text.startsWith("'") && /[\n\r]/.test(pending) ? '\n' : ' ';
    }
    out += text;
    pending = '';
  }
  while (i < input.length) {
    const c = input[i];
    if (/[ \t\n\r\f]/.test(c)) {
      pending += c;
      i++;
      continue;
    }
    if (input.startsWith('/*', i)) {
      let depth = 1,
        j = i + 2;
      while (j < input.length && depth > 0) {
        if (sql && input.startsWith('/*', j)) {
          depth++;
          j += 2;
        } else if (input.startsWith('*/', j)) {
          depth--;
          j += 2;
        } else j++;
      }
      if (depth) throw new Error('Commentaire non terminé.');
      // Do not change token boundaries (CSS comments can delimit two adjacent tokens).
      if (!sql || /[+!]/.test(input[i + 2]))
        append(!sql && input[i + 2] !== '!' ? '/**/' : input.slice(i, j));
      else pending += ' ';
      i = j;
      continue;
    }
    if (sql && input.startsWith('--', i)) {
      const end = input.slice(i).search(/[\r\n]/);
      i = end < 0 ? input.length : i + end;
      pending += '\n';
      continue;
    }
    if (!sql && c === '\\') {
      append(input.slice(i, i + 2));
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || (sql && (c === '[' || c.charCodeAt(0) === 96))) {
      const end = c === '[' ? ']' : c;
      let j = i + 1,
        closed = false;
      while (j < input.length) {
        if (input[j] === '\\' && (!sql || input[i - 1]?.toLowerCase() === 'e')) {
          j += 2;
          continue;
        }
        if (input[j] === end) {
          if (sql && input[j + 1] === end) {
            j += 2;
            continue;
          }
          j++;
          closed = true;
          break;
        }
        j++;
      }
      if (!closed) throw new Error('Guillemet ou crochet non fermé.');
      append(input.slice(i, j));
      i = j;
      continue;
    }
    if (sql && c === '$') {
      const tag = /^\$(?:[a-zA-Z_]\w*)?\$/.exec(input.slice(i))?.[0];
      if (tag) {
        const j = input.indexOf(tag, i + tag.length);
        if (j < 0) throw new Error('Littéral SQL non terminé.');
        append(input.slice(i, j + tag.length));
        i = j + tag.length;
        continue;
      }
    }
    append(c);
    i++;
  }
  return out;
}
function compactMarkup(source: string) {
  let i = 0,
    out = '';
  const raw = /^<(pre|textarea|style|script|code|svg|math|xmp|title|template)(?=[\s>])/i;
  while (i < source.length) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      if (end < 0) throw new Error('Commentaire HTML non terminé.');
      if (/^<!--\s*(?:\[|!|#)/.test(source.slice(i, end))) out += source.slice(i, end + 3);
      i = end + 3;
      continue;
    }
    if (source[i] === '<' && /[A-Za-z/!?]/.test(source[i + 1] ?? '')) {
      const start = i;
      let tag = '',
        quote = '',
        space = false,
        closed = false;
      for (; i < source.length; i++) {
        const c = source[i];
        if (quote) {
          tag += c;
          if (c === quote) quote = '';
          continue;
        }
        if (/[ \t\r\n\f]/.test(c)) {
          space = true;
          continue;
        }
        if (c === '>') {
          tag += c;
          i++;
          closed = true;
          break;
        }
        if (space) tag += ' ';
        space = false;
        if (c === '"' || c === "'") quote = c;
        tag += c;
      }
      if (!closed) throw new Error('Balise HTML non terminée.');
      const protectedName = raw.exec(tag)?.[1];
      if (protectedName && !tag.endsWith('/>')) {
        const closing = new RegExp('</' + protectedName + '\\s*>', 'ig');
        closing.lastIndex = i;
        if (!closing.test(source)) throw new Error('Balise non fermée · ' + protectedName);
        i = closing.lastIndex;
        out += source.slice(start, i);
      } else out += tag;
      continue;
    }
    if (/[ \t\r\n\f]/.test(source[i])) {
      while (i < source.length && /[ \t\r\n\f]/.test(source[i])) i++;
      if (out && i < source.length && !out.endsWith(' ')) out += ' ';
    } else out += source[i++];
  }
  return out;
}
dev('Minifier le CSS', (s) => compactCode(s, 'css'), {
  sample: '.titre {\n  color: #333;\n  padding: 8px 12px;\n}',
  hint: 'Réduit les espaces et abrège les commentaires ordinaires. Conserve les chaînes et les licences /*! … */.',
});
dev('Minifier le SQL', (s) => compactCode(s, 'sql'), {
  sample: "SELECT  id,  nom\n  FROM clients\n  WHERE ville = 'Le  Mans';",
  hint: 'Pour le SQL standard. Préserve les chaînes et les commentaires spéciaux /*+ … */.',
});
dev('Minifier le HTML', compactMarkup, {
  sample: '<main>\n  <h1>Bonjour</h1>\n  <pre>Une   ligne</pre>\n</main>',
  hint: 'Réduit les espaces du HTML statique hors blocs préformatés. Vérifiez le rendu des éléments stylés avec white-space.',
});
for (const [language, parser, example] of [
  [
    'TypeScript',
    'babel-ts',
    'type Ville={nom:string, habitants:number}; const ville:Ville={nom:"Lille",habitants:3};',
  ],
  ['SCSS', 'scss', '$accent:#bd3b1a;.note{a{color:$accent}}'],
  ['Less', 'less', '@couleur:red; p{color:@couleur}'],
  ['GraphQL', 'graphql', 'query Notes{notes{id titre}}'],
  ['JSON avec commentaires', 'jsonc', '{"ville":"Lyon", /* exemple */ "n":2}'],
]) {
  dev(
    'Formater le ' + language,
    async (s) => {
      const prettier = await import('prettier/standalone');
      const plugins =
        parser === 'graphql'
          ? [await import('prettier/plugins/graphql')]
          : parser === 'scss' || parser === 'less'
            ? [await import('prettier/plugins/postcss')]
            : [await import('prettier/plugins/babel'), await import('prettier/plugins/estree')];
      return prettier.format(s, { parser, plugins });
    },
    { sample: example },
  );
}
