import { field, select, type Action } from './types';

type Step = { descend: boolean; key: string | number | null };
function steps(path: string) {
  if (path.length > 1024 || !path.startsWith('$'))
    throw Error('Commencez le chemin par $ et limitez-le à 1 024 caractères.');
  const result: Step[] = [];
  let text = path.slice(1);
  while (text) {
    const descend = text.startsWith('..');
    const dot = text.startsWith('.');
    if (dot) text = text.slice(descend ? 2 : 1);
    const name = dot && /^(\*|[\p{L}_][\p{L}\p{N}_]*)/u.exec(text);
    if (name) {
      result.push({ descend, key: name[0] === '*' ? null : name[0] });
      text = text.slice(name[0].length);
    } else {
      const bracket = /^\[\s*(\*|-?(?:0|[1-9]\d*)|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*\]/.exec(text);
      if (!bracket || (dot && !descend)) throw Error('Sélection invalide près de ' + text.slice(0, 20));
      const s = bracket[1];
      let key: string | number | null;
      if (s === '*') key = null;
      else if (s.startsWith("'"))
        key = JSON.parse(
          '"' + s.slice(1, -1).replace(/\\.|"/g, (v) => (v === "\\'" ? "'" : v === '"' ? '\\"' : v)) + '"',
        );
      else key = JSON.parse(s);
      if (typeof key === 'number' && !Number.isSafeInteger(key)) throw Error('Indice hors limites.');
      result.push({ descend, key });
      text = text.slice(bracket[0].length);
    }
    if (result.length > 64) throw Error('Limite de 64 sélections.');
  }
  return result;
}

function query(source: string, path: string) {
  if (source.length > 2_000_000) throw Error('Réduisez le JSON à deux millions de caractères.');
  let values: unknown[] = [JSON.parse(source)];
  let budget = 500_000;
  for (const { descend, key } of steps(path.trim())) {
    const next: unknown[] = [];
    function visit(node: unknown, level: number) {
      if (level > 128) throw Error('Profondeur supérieure à 128.');
      if (node === null || typeof node !== 'object') return;
      const array = Array.isArray(node);
      const entries = Object.entries(node);
      budget -= entries.length + 1;
      if (budget < 0) throw Error('Sélection trop coûteuse. Réduisez le document ou le chemin.');
      for (const [name, value] of entries) {
        const matches =
          key === null ||
          (typeof key === 'number'
            ? array && Number(name) === (key < 0 ? entries.length + key : key)
            : !array && name === key);
        if (matches) next.push(value);
        if (next.length > 10000) throw Error('Plus de 10 000 résultats. Précisez le chemin.');
      }
      if (descend) for (const [, value] of entries) visit(value, level + 1);
    }
    for (const node of values) visit(node, 0);
    values = next;
  }
  let size = 0;
  const parts = values.map((value) => {
    const item = JSON.stringify(value);
    size += item.length;
    if (size > 4_000_000) throw Error('Résultat trop volumineux. Précisez le chemin.');
    return item;
  });
  return parts.length ? '[\n  ' + parts.join(',\n  ') + '\n]' : '[]';
}

function number(value: string) {
  const n = Number(value.trim().replace(',', '.'));
  if (!value.trim() || !Number.isFinite(n)) throw Error('Saisissez des valeurs numériques.');
  return n;
}
export const actions: Action[] = [
  {
    name: 'Interroger un JSON avec JSONPath',
    family: 'Données',
    hint: "Sélection locale sans script. Essayez $.livres[*].titre, $..prix ou $.livres[-1]['titre']. Les résultats forment un tableau. Les filtres et tranches ne sont pas pris en charge.",
    sample: '{"livres":[{"titre":"Atlas","prix":15},{"titre":"Guide","prix":8}]}',
    fields: [field('Chemin', '$..prix')],
    run: (source, [path]) => ({ text: query(source, path), filename: 'selection.json' }),
  },
  {
    name: 'Besoins énergétiques quotidiens estimés',
    family: 'Utilitaires',
    noText: true,
    hint: 'Estimation indicative pour adultes en bonne santé de 19 à 78 ans, hors grossesse et allaitement. Le facteur d’activité est une hypothèse ajustable. Cette estimation ne fixe pas de cible alimentaire.',
    fields: [
      select('Sexe utilisé par la formule', 'Femme', 'Homme'),
      field('Âge (années)', '30', 'number'),
      field('Poids (kg)', '70', 'number'),
      field('Taille (cm)', '170', 'number'),
      field('Facteur d’activité estimé (1 à 2,5)', '1.5', 'number'),
    ],
    run(_, [sex, a, w, h, f]) {
      const age = number(a),
        weight = number(w),
        height = number(h),
        factor = number(f);
      if (!Number.isInteger(age) || age < 19 || age > 78)
        throw Error('Cette formule est limitée ici aux adultes de 19 à 78 ans.');
      if (
        !['Femme', 'Homme'].includes(sex) ||
        weight <= 0 ||
        height <= 0 ||
        height > 300 ||
        weight > 700 ||
        factor < 1 ||
        factor > 2.5
      )
        throw Error('Vérifiez les unités et le facteur d’activité.');
      const constant = sex === 'Homme' ? 5 : -161;
      const rest = 10 * weight + 6.25 * height - 5 * age + constant;
      if (rest <= 0) throw Error('Vérifiez les valeurs saisies.');
      return [
        'Dépense journalière estimée ≈ ' + Math.round(rest * factor) + ' kcal/j',
        'Dépense au repos ≈ ' + Math.round(rest) + ' kcal/j',
        '',
        'Mifflin–St Jeor · 10 × kg + 6,25 × cm − 5 × âge ' + (constant > 0 ? '+ 5' : '− 161'),
        'Dépense journalière estimée = repos × ' + factor.toLocaleString('fr-FR'),
        'Exemple de facteur · 1,5 suppose une dépense totale de 150 % de la dépense au repos.',
        'Les besoins réels dépendent notamment de l’activité, de la composition corporelle et de l’état de santé.',
        'Référence pour la dépense au repos · Mifflin et al., 1990, PMID 2305711.',
      ].join('\n');
    },
  },
  {
    name: 'Énergie d’un repas par portion',
    family: 'Utilitaires',
    hint: 'Une ligne par aliment avec le nom, les grammes utilisés et les kcal pour 100 g indiquées sur l’étiquette, séparés par un point-virgule.',
    sample: 'Pain;80;265\nFromage;30;350',
    fields: [field('Nombre de portions', '1', 'number')],
    run(source, [count]) {
      const n = number(count);
      if (!Number.isSafeInteger(n) || n <= 0) throw Error('Nombre entier positif de portions attendu.');
      let total = 0;
      if (source.length > 50000 || !source.trim())
        throw Error('Saisissez les aliments en 50 000 caractères maximum.');
      const rows = source
        .trim()
        .split(/\r?\n/)
        .filter((s) => s.trim())
        .map((line, i) => {
          const parts = line.split(';');
          if (parts.length !== 3 || !parts[0].trim()) throw Error('Vérifiez la ligne ' + (i + 1) + '.');
          const g = number(parts[1]),
            kcal = number(parts[2]);
          const energy = (g * kcal) / 100;
          if (g < 0 || kcal < 0 || !Number.isFinite(total + energy))
            throw Error('Valeurs incorrectes à la ligne ' + (i + 1) + '.');
          total += energy;
          return parts[0] + ' · ' + Math.round(energy) + ' kcal';
        });
      return [
        'Par portion ≈ ' + Math.round(total / n) + ' kcal',
        'Total ≈ ' + Math.round(total) + ' kcal',
        '',
        ...rows,
      ].join('\n');
    },
  },
];
