import type { Action, Field, Output } from './types';
import { field, select } from './types';

export const actions: Action[] = [];

type Calculation = (values: string[]) => Output | Promise<Output>;
type Formula = (...values: number[]) => number | string;
type Quantity = [string, number];

function tool(name: string, fields: Field[], run: Calculation, hint?: string, business = false) {
  actions.push({
    family: business ? 'Entreprise' : 'Utilitaires',
    name,
    fields,
    noText: true,
    hint,
    run: (_, values) => run(values),
  });
}
function fail(reason: string): never {
  throw new Error(reason);
}
function num(s: string) {
  const clean = s.replace(/[\s\u202f]/g, '').replace(',', '.');
  const n = Number(clean);
  if (!clean || !Number.isFinite(n)) fail('Indiquez un nombre valide.');
  return n;
}
function positive(n: number) {
  return n > 0 ? n : fail('Une valeur strictement positive est requise.');
}
function integer(n: number, min = 0, max = 1e9) {
  return Number.isSafeInteger(n) && n >= min && n <= max
    ? n
    : fail('Entier attendu entre ' + min + ' et ' + max + '.');
}
function fmt(n: number, digits = 10) {
  if (!Number.isFinite(n)) fail('Résultat indéfini ou hors limites. Vérifiez vos valeurs.');
  return n !== 0 && Math.abs(n) < 10 ** -digits
    ? n.toExponential(6)
    : n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
}
const nField = (label: string, n: number) => field(label, String(n), 'number');
function calc(name: string, params: Quantity[], formula: Formula, unit = '', business = false) {
  tool(
    name,
    params.map(([k, n]) => nField(k, n)),
    (values) => {
      const result = formula(...values.map(num));
      return typeof result === 'string' ? result : fmt(result) + (unit ? ' ' + unit : '');
    },
    undefined,
    business,
  );
}

const scales: Record<string, Record<string, number>> = {
  Longueur: {
    m: 1,
    km: 1000,
    cm: 0.01,
    mm: 0.001,
    µm: 1e-6,
    nm: 1e-9,
    pouce: 0.0254,
    pied: 0.3048,
    yard: 0.9144,
    mile: 1609.344,
    'mille marin': 1852,
  },
  Masse: {
    kg: 1,
    g: 0.001,
    mg: 1e-6,
    tonne: 1000,
    livre: 0.45359237,
    once: 0.028349523125,
    stone: 6.35029318,
  },
  Température: { '°C': 1, '°F': 1, K: 1 },
  Vitesse: { 'km/h': 1, 'm/s': 3.6, mph: 1.609344, nœud: 1.852, 'ft/s': 1.09728 },
  Surface: {
    'm²': 1,
    'km²': 1e6,
    'cm²': 0.0001,
    'mm²': 1e-6,
    hectare: 10000,
    acre: 4046.8564224,
    'ft²': 0.09290304,
  },
  Volume: {
    L: 1,
    mL: 0.001,
    cL: 0.01,
    'm³': 1000,
    'cm³': 0.001,
    'gallon US': 3.785411784,
    'gallon UK': 4.54609,
    'tasse US': 0.2365882365,
  },
  Stockage: {
    octet: 1,
    bit: 0.125,
    ko: 1e3,
    Mo: 1e6,
    Go: 1e9,
    To: 1e12,
    Po: 1e15,
    Kio: 1024,
    Mio: 1024 ** 2,
    Gio: 1024 ** 3,
    Tio: 1024 ** 4,
  },
  Durée: { s: 1, min: 60, h: 3600, jour: 86400, semaine: 604800, ms: 0.001, µs: 1e-6 },
  Pression: { bar: 1, Pa: 0.00001, kPa: 0.01, atm: 1.01325, psi: 0.0689475729 },
  Énergie: { J: 1, kJ: 1e3, kcal: 4184, Wh: 3600, kWh: 3.6e6 },
  Angle: { degré: 1, radian: 180 / Math.PI, tour: 360, grade: 0.9 },
};
for (const [name, scale] of Object.entries(scales)) {
  tool(
    'Convertir · ' + name,
    [nField('Valeur', 1), select('Unité de départ', ...Object.keys(scale))],
    ([v, u]) => {
      let base = num(v) * scale[u];
      if (name === 'Température') {
        base = u === '°F' ? ((base - 32) * 5) / 9 : u === 'K' ? base - 273.15 : base;
        if (base < -273.15 - 1e-10) fail('Température inférieure au zéro absolu.');
      }
      return Object.entries(scale)
        .map(
          ([k, f]) => fmt(k === '°F' ? (base * 9) / 5 + 32 : k === 'K' ? base + 273.15 : base / f) + ' ' + k,
        )
        .join('\n');
    },
  );
}
function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}
const size: Quantity[] = [
  ['Largeur', 1920],
  ['Hauteur', 1080],
];
calc('Ratio d’image', size, (w, h) => {
  const d = gcd(integer(w, 1), integer(h, 1));
  return w / d + ':' + h / d + ' · ' + fmt(w / h, 4);
});
calc(
  'Résolution et mégapixels',
  [...size, ['Diagonale (pouces)', 24]],
  (w, h, d) =>
    fmt((positive(w) * positive(h)) / 1e6) + ' Mpx\n' + fmt(Math.hypot(w, h) / positive(d), 2) + ' ppp',
);
calc(
  'Dimensions d’impression et DPI',
  [...size, ['Résolution (ppp)', 300]],
  (w, h, d) => fmt((positive(w) * 2.54) / positive(d), 2) + ' × ' + fmt((positive(h) * 2.54) / d, 2) + ' cm',
);
calc(
  'Calculer un pourcentage',
  [
    ['Base', 250],
    ['Part (%)', 20],
  ],
  (b, p) => (b * p) / 100,
);
calc(
  'Variation en pourcentage',
  [
    ['Avant', 150],
    ['Après', 180],
  ],
  (a, b) => ((b - a) / Math.abs(a)) * 100,
  '%',
);
calc(
  'Proportion et règle de trois',
  [
    ['A', 3],
    ['B', 4],
    ['C', 12],
  ],
  (a, b, c) => 'A / B = C / ' + fmt((b * c) / a),
);
calc(
  'Simplifier un rapport',
  [
    ['A', 720],
    ['B', 1080],
  ],
  (a, b) => {
    const d = gcd(integer(a), integer(b, 1));
    return a / d + ':' + b / d;
  },
);
calc(
  'PGCD et PPCM',
  [
    ['A', 54],
    ['B', 24],
  ],
  (a, b) => {
    const d = gcd(integer(a, 1), integer(b, 1));
    return 'PGCD  ' + d + '\nPPCM  ' + BigInt(a / d) * BigInt(b);
  },
);
calc('Vérifier si un nombre est premier', [['Entier', 73]], (n) => {
  integer(n, 0, 1e12);
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return 'Non premier.';
  return n > 1 ? 'Nombre premier.' : 'Non premier.';
});
calc('Factorielle', [['Entier', 10]], (n) => {
  let r = 1n;
  for (let i = 2; i <= integer(n, 0, 3000); i++) r *= BigInt(i);
  return String(r);
});
calc(
  'Puissance',
  [
    ['Base', 2],
    ['Exposant', 10],
  ],
  (a, b) => a ** b,
);
calc(
  'Logarithme',
  [
    ['Nombre', 100],
    ['Base', 10],
  ],
  (a, b) => Math.log(positive(a)) / Math.log(positive(b)),
);
calc(
  'Modulo euclidien',
  [
    ['Nombre', 17],
    ['Diviseur', 5],
  ],
  (a, b) => ((a % positive(b)) + b) % b,
);
calc(
  'Équation du second degré · ax² + bx + c = 0',
  [
    ['a', 1],
    ['b', -3],
    ['c', 2],
  ],
  (a, b, c) => {
    if (!a) return b ? 'x = ' + fmt(-c / b) : c ? 'Aucune solution' : 'Tout réel';
    const d = b * b - 4 * a * c,
      x = -b / (2 * a),
      y = Math.sqrt(Math.abs(d)) / (2 * Math.abs(a));
    return d < 0
      ? 'x = ' + fmt(x) + ' ± ' + fmt(y) + 'i'
      : d === 0
        ? 'x = ' + fmt(x)
        : 'x₁ = ' + fmt(x - y) + '\nx₂ = ' + fmt(x + y);
  },
);
tool(
  'Calcul de fractions',
  [
    nField('Numérateur A', 1),
    nField('Dénominateur A', 3),
    select('Opération', '+', '−', '×', '÷'),
    nField('Numérateur B', 1),
    nField('Dénominateur B', 2),
  ],
  ([a, b, op, c, d]) => {
    const [x, y, z, w] = [a, b, c, d].map((v) => integer(num(v), -1e6, 1e6));
    if (!y || !w || (!z && op === '÷')) fail('Division par zéro.');
    const n = op === '×' ? x * z : op === '÷' ? x * w : x * w + (op === '+' ? 1 : -1) * z * y;
    const den = op === '÷' ? y * z : y * w,
      g = gcd(n, den) * Math.sign(den);
    return n / g + '/' + den / g + ' ≈ ' + fmt(n / den);
  },
);
tool(
  'Bases numériques',
  [field('Entier positif', '255'), select('Base de départ', '10', '2', '8', '16')],
  ([v, b]) => {
    if (!v || v.length > 1024 || !/^[0-9a-f]+$/i.test(v)) fail('Entier invalide.');
    const n = BigInt((b === '10' ? '' : b === '2' ? '0b' : b === '8' ? '0o' : '0x') + v);
    return [2, 8, 10, 16].map((k) => 'Base ' + k + '   ' + n.toString(k).toUpperCase()).join('\n');
  },
);
calc('Chiffres romains', [['Entier de 1 à 3 999', 2026]], (n) => {
  integer(n, 1, 3999);
  let result = '';
  const roman = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];
  [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1].forEach((v, i) => {
    while (n >= v) {
      result += roman[i];
      n -= v;
    }
  });
  return result;
});
function french(n: number): string {
  const units =
    'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(
      ' ',
    );
  if (n < 17) return units[n];
  if (n < 20) return 'dix-' + units[n - 10];
  if (n < 100) {
    const t = Math.floor(n / 10),
      u = t >= 8 ? n - 80 : t === 7 ? n - 60 : n % 10;
    return (
      [
        '',
        '',
        'vingt',
        'trente',
        'quarante',
        'cinquante',
        'soixante',
        'soixante',
        'quatre-vingt',
        'quatre-vingt',
      ][t] + (!u ? (n === 80 ? 's' : '') : ((u === 1 && n < 80) || n === 71 ? ' et ' : '-') + french(u))
    );
  }
  for (const [factor, label] of [
    [1e9, 'milliard'],
    [1e6, 'million'],
    [1000, 'mille'],
    [100, 'cent'],
  ] as const) {
    if (n >= factor) {
      const q = Math.floor(n / factor),
        r = n % factor;
      let prefix = q === 1 && factor <= 1000 ? '' : french(q) + ' ';
      if (factor === 1000) prefix = prefix.replace(/(vingt|cent)s $/, '$1 ');
      return (
        prefix +
        label +
        (q > 1 && (factor >= 1e6 || (factor === 100 && !r)) ? 's' : '') +
        (r ? ' ' + french(r) : '')
      );
    }
  }
  return '';
}
calc('Écrire un nombre en lettres', [['Entier positif', 1572]], (n) => french(integer(n, 0, 999999999999)));
calc('Montant en lettres', [['Montant en euros', 133.54]], (v) => {
  const n = integer(Math.round(v * 100), 0, 999999999999),
    euros = Math.floor(n / 100),
    c = n % 100;
  return (
    french(euros) +
    (euros && euros % 1e6 === 0 ? ' d’euros' : euros >= 2 ? ' euros' : ' euro') +
    (c ? ' et ' + french(c) + (c === 1 ? ' centime' : ' centimes') : '')
  );
});
tool(
  'Calculatrice scientifique',
  [field('Expression', 'sqrt(81) + sin(pi / 2)')],
  async ([expression]) => {
    if (expression.length > 500 || !/^[a-z0-9+\-*/^().,\s]+$/i.test(expression))
      fail('Expression numérique invalide.');
    const { parse } = await import('mathjs');
    const tree = parse(expression);
    tree.traverse((node) => {
      if (
        !['FunctionNode', 'SymbolNode', 'ConstantNode', 'OperatorNode', 'ParenthesisNode'].includes(
          node.type,
        ) ||
        (node.type === 'SymbolNode' &&
          !/^(pi|e|abs|sin|cos|tan|acos|asin|atan|log|log10|exp|sqrt|cbrt|round|ceil|floor|min|max)$/.test(
            node.toString(),
          ))
      )
        fail('Cette opération est indisponible.');
    });
    const result = tree.evaluate();
    if (typeof result !== 'number') fail('Expression réelle attendue.');
    return fmt(result);
  },
  'Angles en radians. Utilisez un point pour les décimales et ^ pour les puissances.',
);
for (const weighted of [false, true]) {
  actions.push({
    name: weighted ? 'Moyenne pondérée' : 'Moyenne arithmétique',
    family: 'Utilitaires',
    hint: weighted
      ? 'Une ligne par valeur, suivie de son coefficient après un point-virgule.'
      : 'Une valeur par ligne.',
    sample: weighted ? '15;2\n12;1' : '12\n18\n14',
    run: (s) => {
      let sum = 0,
        weight = 0;
      for (const row of s.trim().split(/\r?\n/)) {
        const [v, w] = row.split(';'),
          k = weighted ? positive(num(w ?? '')) : 1;
        sum += num(v) * k;
        weight += k;
      }
      return fmt(sum / weight);
    },
  });
}

const capital: Quantity = ['Capital initial', 1000],
  rate: Quantity = ['Taux annuel (%)', 3],
  years: Quantity = ['Durée (années)', 5];
const money = (n: number) => fmt(n, 2) + ' €';
const factor = (r: number, t: number) => positive(1 + r / 100) ** positive(t);
calc(
  'Intérêts simples',
  [capital, rate, years],
  (p, r, t) =>
    'Intérêts  ' + money((p * r * positive(t)) / 100) + '\nTotal  ' + money(p * (1 + (r * t) / 100)),
);
calc('Intérêts composés', [capital, rate, years, ['Capitalisations par an', 12]], (p, r, t, n) => {
  const total = p * factor(r / integer(n, 1), t * n);
  return 'Capital final  ' + money(total) + '\nIntérêts  ' + money(total - p);
});
calc(
  'Taux de croissance annuel composé · CAGR',
  [capital, ['Capital final', 1750], years],
  (p, f, t) => ((positive(f) / positive(p)) ** (1 / positive(t)) - 1) * 100,
  '%',
);
calc('Évolution des prix avec inflation', [['Prix actuel', 100], rate, years], (p, r, t) =>
  money(p * factor(r, t)),
);
calc('Règle de 72 · durée approximative de doublement', [rate], (r) => 72 / positive(r), 'ans');
calc(
  'Versements mensuels cumulés · SIP',
  [['Versement mensuel', 100], rate, ['Nombre de mois', 60]],
  (p, r, n) => {
    integer(n, 1);
    const i = r / 1200;
    const total = i === 0 ? p * n : (p * (factor(r / 12, n) - 1)) / i;
    return 'Capital final  ' + money(total) + '\nVersements en fin de mois  ' + money(n * p);
  },
);
calc(
  'Objectif d’épargne sans intérêts',
  [
    ['Objectif', 2000],
    ['Déjà épargné', 500],
    ['Versement mensuel', 100],
  ],
  (f, p, m) => Math.ceil(Math.max(0, f - p) / positive(m)),
  'mois',
);
function loan(principal: number, r: number, n: number) {
  integer(n, 1, 1200);
  positive(principal);
  if (r < 0) fail('Le taux doit être positif ou nul.');
  const monthly = r === 0 ? principal / n : (principal * r) / 1200 / -Math.expm1(-n * Math.log1p(r / 1200));
  return (
    'Mensualité hors assurance  ' +
    money(monthly) +
    '\nIntérêts  ' +
    money(monthly * n - principal) +
    '\nTotal remboursé  ' +
    money(monthly * n)
  );
}
calc(
  'Mensualité de prêt à taux fixe · EMI',
  [['Montant emprunté', 10000], rate, ['Nombre de mois', 48]],
  loan,
);
calc(
  'Emprunt immobilier à taux fixe',
  [['Prix', 180000], ['Apport', 30000], rate, ['Années', 20]],
  (p, a, r, n) => loan(p - a, r, 12 * n),
);
calc(
  'Remise sur un prix',
  [
    ['Prix initial', 100],
    ['Remise (%)', 15],
  ],
  (p, r) => 'Économie  ' + money((p * r) / 100) + '\nÀ payer  ' + money(p * (1 - r / 100)),
);
calc(
  'Pourboire',
  [
    ['Addition', 65],
    ['Pourboire (%)', 10],
  ],
  (p, r) => 'Pourboire  ' + money((p * r) / 100) + '\nTotal  ' + money(p * (1 + r / 100)),
);
calc(
  'Partage d’une addition',
  [
    ['Total', 72],
    ['Personnes', 3],
  ],
  (p, n) => money(p / integer(n, 1)) + ' par personne',
);
calc(
  'Prix unitaire',
  [
    ['Prix du lot', 25],
    ['Quantité', 10],
  ],
  (p, n) => p / positive(n),
  '€ par unité',
);
tool(
  'TVA · HT et TTC',
  [nField('Montant', 100), select('Montant saisi', 'HT', 'TTC'), nField('Taux (%)', 20)],
  ([p, k, r]) => {
    const factor = positive(1 + num(r) / 100);
    const ht = k === 'HT' ? num(p) : num(p) / factor;
    return 'HT  ' + money(ht) + '\nTVA  ' + money(ht * (factor - 1)) + '\nTTC  ' + money(ht * factor);
  },
  undefined,
  true,
);
calc(
  'Coût d’un trajet',
  [
    ['Distance (km)', 100],
    ['Consommation (L/100 km)', 6.2],
    ['Prix par litre (€)', 1.8],
  ],
  (d, c, p) => money((d * c * p) / 100),
);
calc(
  'Coût de consommation électrique',
  [
    ['Puissance (W)', 800],
    ['Heures par jour', 2],
    ['Nombre de jours', 30],
    ['Prix du kWh (€)', 0.2],
  ],
  (w, h, d, p) => {
    const kWh = (w * h * d) / 1000;
    return fmt(kWh) + ' kWh\n' + money(kWh * p);
  },
);
calc(
  'Allure et vitesse de course',
  [
    ['Distance (km)', 10],
    ['Minutes', 53],
    ['Secondes', 45],
  ],
  (d, m, s) => {
    const t = positive(60 * m + s),
      pace = Math.round(t / positive(d));
    return Math.floor(pace / 60) + ' min ' + (pace % 60) + ' s / km\n' + fmt((d * 3600) / t, 2) + ' km/h';
  },
);
calc(
  'Indice de masse corporelle · IMC',
  [
    ['Masse (kg)', 70],
    ['Taille (cm)', 175],
  ],
  (m, h) => positive(m) / (positive(h) / 100) ** 2,
  'kg/m²',
);
calc(
  'Énergie des macronutriments',
  [
    ['Protéines (g)', 20],
    ['Glucides (g)', 30],
    ['Lipides (g)', 12],
  ],
  (p, c, l) => 4 * (p + c) + 9 * l,
  'kcal estimées',
);

function biz(name: string, params: Quantity[], formula: Formula, unit = '€') {
  calc(name, params, formula, unit, true);
}
const cost: Quantity = ['Coût', 50],
  sale: Quantity = ['Prix de vente', 80],
  volume: Quantity = ['Quantité', 150],
  revenue: Quantity = ['Chiffre d’affaires', 3000],
  budget: Quantity = ['Budget publicitaire', 400];
biz(
  'Marge brute et taux de marque',
  [cost, sale],
  (a, b) =>
    'Marge  ' + money(b - a) + '\nPart du prix de vente  ' + fmt((100 * (b - a)) / positive(b), 2) + ' %',
);
biz('Majoration du coût · taux de marge', [cost, sale], (a, b) => (100 * (b - a)) / positive(a), '%');
biz(
  'Seuil de rentabilité',
  [['Coûts fixes', 1200], cost, sale],
  (f, c, p) => (p <= c ? fail('Le prix doit dépasser le coût variable.') : Math.ceil(f / (p - c))),
  'unités',
);
biz('Chiffre d’affaires', [sale, volume], (p, n) => p * n);
biz('Commission', [revenue, ['Commission (%)', 5]], (r, c) => (r * c) / 100);
biz(
  'Salaire · horaire, mensuel et annuel',
  [
    ['Taux horaire brut (€)', 18],
    ['Heures hebdomadaires', 35],
    ['Semaines payées', 52],
  ],
  (r, h, w) => 'Mois moyen  ' + money((r * h * w) / 12) + '\nAnnée  ' + money(r * h * w),
);
biz(
  'Retour sur investissement · ROI',
  [
    ['Investissement', 1500],
    ['Recettes', 2000],
  ],
  (i, r) => ((r - i) * 100) / positive(i),
  '%',
);
biz('Retour publicitaire · ROAS', [budget, revenue], (b, r) => r / positive(b), '×');
biz(
  'Taux de conversion',
  [
    ['Conversions', 120],
    ['Visites', 5000],
  ],
  (c, n) => (100 * c) / positive(n),
  '%',
);
biz(
  'Taux de clics · CTR',
  [
    ['Clics', 345],
    ['Impressions', 10000],
  ],
  (c, n) => (100 * c) / positive(n),
  '%',
);
biz('Coût par mille impressions · CPM', [budget, ['Impressions', 10000]], (b, n) => (1000 * b) / positive(n));
biz('Coût par clic · CPC', [budget, ['Clics', 345]], (b, n) => b / positive(n));
biz(
  'Facturation horaire',
  [
    ['Heures', 5],
    ['Minutes', 30],
    ['Tarif par heure', 60],
  ],
  (h, m, r) => (h + integer(m, 0, 59) / 60) * r,
);
biz(
  'Tarif journalier indépendant',
  [
    ['Recettes annuelles visées', 48000],
    ['Frais annuels', 3000],
    ['Jours facturés', 180],
  ],
  (r, c, n) => (r + c) / integer(n, 1, 366),
  '€ par jour',
);

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const day = 86400000;
function dateOnly(v: string) {
  const n = Date.parse(v + 'T00:00:00Z');
  if (!Number.isFinite(n)) fail('Indiquez une date valide.');
  return n;
}
const dateField = (label: string, d = today()) => field(label, d, 'date');
const period = [dateField('Début', '2025-01-01'), dateField('Fin')];
tool('Écart entre deux dates', period, ([a, b]) => {
  const n = (dateOnly(b) - dateOnly(a)) / day;
  return fmt(n) + ' jours\n' + fmt(n / 7, 2) + ' semaines\n' + fmt(n * 24) + ' heures';
});
tool(
  'Jours ouvrés du lundi au vendredi',
  period,
  ([a, b]) => {
    const t = dateOnly(a),
      n = (dateOnly(b) - t) / day + 1;
    if (n < 1) fail('La date de fin doit suivre le début.');
    let count = Math.floor(n / 7) * 5;
    for (let i = 0; i < n % 7; i++) if ((new Date(t + i * day).getUTCDay() + 6) % 7 < 5) count++;
    return count + ' jours ouvrés';
  },
  'Les deux dates sont incluses. Les jours fériés sont comptés.',
);
tool('Ajouter ou retrancher des jours', [dateField('Date'), nField('Décalage en jours', 30)], ([date, n]) =>
  new Date(dateOnly(date) + integer(num(n), -1e6, 1e6) * day).toLocaleDateString('fr-FR', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }),
);
tool(
  'Âge à une date donnée',
  [dateField('Naissance', '1990-01-01'), dateField('Date de référence')],
  ([birth, date]) => {
    if (dateOnly(date) < dateOnly(birth)) fail('Dates inversées.');
    const years =
      Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
    return years + ' ans révolus\n' + (dateOnly(date) - dateOnly(birth)) / day + ' jours';
  },
);
tool('Semaine ISO', [dateField('Date')], ([v]) => {
  const d = new Date(dateOnly(v));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear(),
    w = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / day + 1) / 7);
  return y + '-W' + String(w).padStart(2, '0');
});
const stamp = field('Date et heure avec fuseau', today() + 'T12:00:00+01:00');
function moment(v: string) {
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : fail('Indiquez une date ISO avec son décalage horaire.');
}
tool('Horodatage Unix et ISO 8601', [stamp], ([s]) => {
  const n = moment(s);
  return new Date(n).toISOString() + '\n' + Math.floor(n / 1000) + ' s\n' + n + ' ms';
});
tool('Temps relatif', [stamp], ([s]) => {
  const seconds = (moment(s) - Date.now()) / 1000;
  const f = new Intl.RelativeTimeFormat('fr');
  return Math.abs(seconds) > 86400
    ? f.format(Math.round(seconds / 86400), 'day')
    : Math.abs(seconds) > 3600
      ? f.format(Math.round(seconds / 3600), 'hour')
      : f.format(Math.round(seconds / 60), 'minute');
});
function inZone(ts: number, zone: string) {
  return new Date(ts).toLocaleString('fr-FR', { timeZone: zone, dateStyle: 'medium', timeStyle: 'long' });
}
tool('Convertir un fuseau horaire', [stamp, field('Zone IANA', 'America/New_York')], ([s, z]) =>
  inZone(moment(s), z),
);
tool(
  'Horloge mondiale',
  [field('Zones IANA séparées par une virgule', 'Europe/Paris, Africa/Cairo, Asia/Tokyo, America/New_York')],
  ([s]) => {
    const ts = Date.now();
    return s
      .split(',')
      .map((z) => z.trim() + '   ' + inZone(ts, z.trim()))
      .join('\n');
  },
);
tool(
  'Durée entre deux horaires',
  [field('Début', '09:00', 'time'), field('Fin', '17:30', 'time')],
  ([a, b]) => {
    const diff = (moment('2000-01-01T' + b + 'Z') - moment('2000-01-01T' + a + 'Z') + day) % day;
    return (
      Math.floor(diff / 3600000) +
      ' h ' +
      (Math.floor(diff / 60000) % 60) +
      ' min\n' +
      fmt(diff / 3600000, 4) +
      ' heures'
    );
  },
  'Une fin antérieure au début correspond au lendemain.',
);
calc(
  'Additionner des durées',
  [
    ['Heures', 2],
    ['Minutes', 45],
    ['Secondes', 0],
    ['Heures à ajouter', 1],
    ['Minutes à ajouter', 30],
    ['Secondes à ajouter', 0],
  ],
  (a, b, c, d, e, f) => {
    const n = integer((a + d) * 3600 + (b + e) * 60 + c + f);
    return Math.floor(n / 3600) + ' h ' + (Math.floor(n / 60) % 60) + ' min ' + (n % 60) + ' s';
  },
);
function random(max: number) {
  return Math.floor(Math.random() * max);
}
calc(
  'Entier aléatoire',
  [
    ['Minimum', 1],
    ['Maximum', 100],
  ],
  (a, b) => integer(a, -1e9) + random(integer(b, a) + 1 - a),
);
tool('Couleur aléatoire', [], () => '#' + random(16777216).toString(16).padStart(6, '0').toUpperCase());
calc(
  'Lancer des dés',
  [
    ['Nombre de dés', 2],
    ['Faces par dé', 6],
  ],
  (n, m) => {
    const dice = Array.from({ length: integer(n, 1, 100) }, () => 1 + random(integer(m, 2, 1000)));
    return dice.join(' + ') + ' = ' + dice.reduce((a, b) => a + b, 0);
  },
);
actions.push({
  family: 'Utilitaires',
  name: 'Tirage au sort',
  hint: 'Une option par ligne.',
  sample: 'Bleu\nVert\nRouge',
  run: (s) => {
    const lines = s
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    return lines[random(lines.length)] ?? fail('Ajoutez des options.');
  },
});
tool('Générer des noms fictifs', [nField('Quantité', 8)], ([n]) => {
  const pick = (s: string) => {
    const a = s.split(' ');
    return a[random(a.length)];
  };
  return Array.from(
    { length: integer(num(n), 1, 100) },
    () =>
      pick('Maya Lila Noé Lucie Karim Jules Nour Léa Serge Marie Sami Amine') +
      ' ' +
      pick('Laurent Marin Moreau Klein Silva Garnier Brun Duval Aoun Diallo Petit Ali'),
  ).join('\n');
});

async function qr(data: string) {
  if (!data.trim()) fail('Ajoutez le contenu à encoder.');
  const { default: encoder } = await import('qrcode');
  const svg = await encoder.toString(data, { type: 'svg', margin: 4, width: 768, errorCorrectionLevel: 'M' });
  return { blob: new Blob([svg], { type: 'image/svg+xml' }), filename: 'qr-code.svg' };
}
actions.push({
  family: 'Utilitaires',
  name: 'Générateur de QR code',
  hint: 'Texte ou adresse web à encoder en SVG.',
  sample: 'Bonjour',
  run: (s) => qr(s),
});
tool(
  'QR code Wi-Fi',
  [
    field('Nom du réseau', ''),
    field('Mot de passe', '', 'password'),
    select('Protection', 'WPA', 'WEP', 'nopass'),
    select('Réseau masqué', 'Non', 'Oui'),
  ],
  ([ssid, pwd, type, hidden]) => {
    const escape = (s: string) => s.replace(/([\\;,":])/g, '\\$1');
    if (!ssid || (!pwd && type !== 'nopass')) fail('Indiquez le réseau et son mot de passe.');
    return qr(
      'WIFI:T:' +
        type +
        ';S:' +
        escape(ssid) +
        ';P:' +
        (type === 'nopass' ? '' : escape(pwd)) +
        ';H:' +
        (hidden === 'Oui') +
        ';;',
    );
  },
  'Toute personne disposant de ce code peut lire les informations du réseau.',
);
tool(
  'QR code de contact · vCard',
  [field('Prénom', ''), field('Nom', ''), field('Téléphone', ''), field('E-mail', '')],
  (values) => {
    const [first, last, phone, email] = values.map((v) =>
      v.replace(/([\\;,])/g, '\\$1').replace(/[\r\n]/g, ' '),
    );
    if (!first && !last) fail('Indiquez un prénom ou un nom.');
    return qr(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:' + last + ';' + first + ';;;',
        'FN:' + (first + ' ' + last).trim(),
        'TEL:' + phone,
        'EMAIL:' + email,
        'END:VCARD',
        '',
      ].join('\r\n'),
    );
  },
);
actions.push({
  family: 'Utilitaires',
  name: 'Lire un QR code',
  noText: true,
  files: 'image/*',
  run: async (_, __, [file]) => {
    const { default: read } = await import('jsqr');
    const bmp = await createImageBitmap(file);
    try {
      const c = document.createElement('canvas'),
        scale = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
      c.width = Math.max(1, Math.round(bmp.width * scale));
      c.height = Math.max(1, Math.round(bmp.height * scale));
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      return (
        read(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data ??
        fail('Aucun QR code lisible dans cette image.')
      );
    } finally {
      bmp.close();
    }
  },
});
for (const [format, example] of [
  ['CODE128', 'ABC-12345'],
  ['EAN13', '4006381333931'],
  ['EAN8', '96385074'],
  ['UPC', '036000291452'],
]) {
  tool('Code-barres · ' + format, [field('Valeur', example)], async ([value]) => {
    if (!value || value.length > 150) fail('Entrez 1 à 150 caractères.');
    const { default: barcode } = await import('jsbarcode');
    const canvas = document.createElement('canvas');
    try {
      barcode(canvas, value, { format, width: 3, height: 140, margin: 24 });
    } catch {
      fail('Valeur invalide pour le format ' + format + '.');
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export impossible.')))),
    );
    return { blob, filename: 'code-barres-' + format + '.png' };
  });
}
tool(
  'Minuteur et chronomètre',
  [],
  () => new Date().toLocaleTimeString('fr-FR'),
  'Compte à rebours, tours et cycles Pomodoro.',
);

// Document templates share a print engine, with separate input and total rules.
const templates = [
  ['Facture', 'Échéance', 'Net à payer'],
  ['Facture pro forma', 'Validité', 'Montant indicatif'],
  ['Devis', 'Validité', 'Total proposé'],
  ['Reçu de paiement', 'Mode de paiement', 'Somme reçue'],
  ['Note de frais', 'Période', 'À rembourser'],
  ['Bon de livraison', 'Référence de commande', 'Unités livrées'],
  ['Bon de commande', 'Livraison souhaitée', 'Total commandé'],
  ['Avoir', 'Facture d’origine', 'À déduire'],
  ['Note de restaurant', 'Table ou commande', 'Total à régler'],
] as const;
for (const [title, detail, totalLabel] of templates) {
  const packing = title === 'Bon de livraison',
    expenses = title === 'Note de frais';
  const inclusive = expenses || title === 'Reçu de paiement' || title === 'Note de restaurant';
  const priced = !packing;
  const showTax = priced && !inclusive;
  const sourceExample = packing
    ? 'Classeur A4 ; 12\nPochette ; 40'
    : expenses
      ? 'Train ; 45,90\nDéjeuner ; 16,50'
      : 'Prestation ; 2 ; 125,00\nFournitures ; 1 ; 15,50';
  const formatHint = packing
    ? 'article ; quantité'
    : expenses
      ? 'dépense ; montant TTC'
      : 'désignation ; quantité ; prix unitaire ' + (inclusive ? 'TTC' : 'HT');
  const issuerLabel = expenses ? 'Collaborateur' : title === 'Bon de commande' ? 'Acheteur' : 'Émetteur';
  const clientLabel = expenses ? 'Entreprise' : title === 'Bon de commande' ? 'Fournisseur' : 'Destinataire';
  actions.push({
    family: 'Entreprise',
    name: title + ' en PDF',
    sample: sourceExample,
    hint:
      'Une ligne par poste au format « ' +
      formatHint +
      ' ». Utilisez le champ Notes pour vos mentions complémentaires.',
    fields: [
      field(issuerLabel + ' et coordonnées', ''),
      field(clientLabel + ' et coordonnées', ''),
      field('Numéro de document', ''),
      dateField('Date'),
      field(detail, ''),
      field('Notes', ''),
      ...(showTax ? [nField('TVA (%)', 20)] : []),
    ],
    run: async (source, [issuer, client, ref, issued, extra, notes, tax]) => {
      if (!issuer.trim() || !client.trim() || !ref.trim())
        fail('Indiquez les deux parties et un numéro de document.');
      if (!source.trim()) fail('Ajoutez au moins un poste.');
      const rows = source
        .trim()
        .split(/\r?\n/)
        .filter((s) => s.trim());
      if (rows.length > 500) fail('Limite de 500 lignes par document.');
      const lines = rows.map((row, i) => {
        const parts = row.split(';').map((s) => s.trim());
        if (!parts[0] || parts.length !== (packing || expenses ? 2 : 3))
          fail('Format incorrect à la ligne ' + (i + 1) + '.');
        const q = expenses ? 1 : positive(num(parts[1]));
        if (q > 1e6 || Math.abs(q * 1e4 - Math.round(q * 1e4)) > 1e-5 || parts[0].length > 280)
          fail('Quantité invalide (4 décimales maximum) ou libellé trop long à la ligne ' + (i + 1) + '.');
        const price = priced ? num(parts.at(-1)!) : 0;
        const cents = Math.round((price + Number.EPSILON) * 100);
        if (price < 0 || cents > 1e10 || Math.abs(cents - price * 100) > 1e-5)
          fail('Montant positif attendu, à deux décimales au maximum.');
        return { name: parts[0], q, cents, amount: Math.round(cents * q + 1e-6) };
      });
      const base = lines.reduce((s, l) => s + l.amount, 0);
      if (base > 1e11) fail('Montant trop élevé pour ce modèle.');
      const rate = showTax ? num(tax) : 0;
      if (rate < 0 || rate > 100) fail('Taux de TVA attendu entre 0 et 100.');
      const vat = Math.round((base * rate) / 100 + 1e-6);
      const asMoney = (cents: number) =>
        (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
      const total = packing ? fmt(lines.reduce((sum, l) => sum + l.q, 0)) : asMoney(base + vat);
      const date = new Date(dateOnly(issued)).toLocaleDateString('fr-FR', { timeZone: 'UTC' });
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const pdf = await PDFDocument.create();
      pdf.setTitle(title + ' ' + ref);
      const normal = await pdf.embedFont(StandardFonts.Helvetica);
      const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
      const ink = rgb(0.1, 0.16, 0.22),
        secondary = rgb(0.31, 0.38, 0.45),
        accent = rgb(0.02, 0.38, 0.37),
        line = rgb(0.83, 0.88, 0.89);
      const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
      const width = (s: string, size: number, strong = false) => {
        try {
          return (strong ? bold : normal).widthOfTextAtSize(clean(s), size);
        } catch {
          return fail('Certains signes ne figurent pas dans la police latine du modèle.');
        }
      };
      function wrap(text: string, max: number, size: number) {
        let current = '';
        const result: string[] = [];
        for (const word of clean(text).split(' ')) {
          const test = current ? current + ' ' + word : word;
          if (width(test, size) <= max) {
            current = test;
            continue;
          }
          if (current) result.push(current);
          if (width(word, size) > max) fail('Un mot dépasse la largeur de colonne. Ajoutez un espace.');
          current = word;
        }
        if (current) result.push(current);
        return result;
      }
      let page: ReturnType<typeof pdf.addPage>,
        y = 0;
      function write(
        s: string,
        x: number,
        baseline: number,
        size = 10,
        strong = false,
        color = ink,
        right = false,
        max = 508,
      ) {
        const w = width(s, size, strong);
        if (w > max) fail('Le texte « ' + s.slice(0, 30) + ' » dépasse la largeur disponible.');
        page.drawText(clean(s), {
          x: right ? x - w : x,
          y: baseline,
          size,
          font: strong ? bold : normal,
          color,
        });
      }
      function rule(at: number) {
        page.drawLine({ start: { x: 44, y: at }, end: { x: 551, y: at }, thickness: 0.7, color: line });
      }
      function start(table = true) {
        page = pdf.addPage([595, 842]);
        page.drawRectangle({ x: 44, y: 799, width: 44, height: 4, color: accent });
        write(title, 44, 760, 25, true);
        write('N° ' + ref, 551, 774, 11, true, accent, true, 200);
        write(date, 551, 754, 10, false, secondary, true);
        y = 705;
        if (pdf.getPageCount() === 1) {
          const left = wrap(issuer, 230, 10),
            right = wrap(client, 230, 10);
          const height = Math.max(left.length, right.length);
          if (height > 8) fail('Coordonnées trop longues sur ce modèle.');
          write(issuerLabel.toUpperCase(), 44, y, 8, true, secondary);
          write(clientLabel.toUpperCase(), 307, y, 8, true, secondary);
          y -= 20;
          left.forEach((s, i) => write(s, 44, y - i * 14));
          right.forEach((s, i) => write(s, 307, y - i * 14));
          y -= height * 14 + 16;
          if (extra) {
            write(detail + ' · ' + extra, 44, y, 10, true, accent);
            y -= 28;
          }
        }
        if (table) {
          page.drawRectangle({ x: 44, y: y - 10, width: 507, height: 28, color: rgb(0.93, 0.96, 0.96) });
          write(expenses ? 'DÉPENSE' : 'DÉSIGNATION', 53, y, 9, true, secondary);
          if (!expenses) write('QTÉ', packing ? 543 : 336, y, 9, true, secondary, true);
          if (!expenses && priced)
            write(inclusive ? 'P.U. TTC' : 'P.U. HT', 431, y, 9, true, secondary, true);
          if (priced) write(inclusive ? 'TOTAL TTC' : 'TOTAL HT', 543, y, 9, true, secondary, true);
          y -= 31;
        }
      }
      start();
      for (const row of lines) {
        const content = wrap(row.name, packing || expenses ? 370 : 215, 10);
        if (y - 14 * content.length < 80) start();
        content.forEach((s, i) => write(s, 53, y - 14 * i));
        if (!expenses) write(fmt(row.q, 4), packing ? 543 : 336, y, 10, false, ink, true, 60);
        if (priced && !expenses) write(asMoney(row.cents), 431, y, 10, false, ink, true, 90);
        if (priced) write(asMoney(row.amount), 543, y, 10, true, ink, true, 108);
        y -= 14 * content.length + 9;
        rule(y + 9);
        y -= 11;
      }
      const noteLines = wrap(notes, 500, 10);
      if (noteLines.length > 12) fail('Limitez les notes à douze lignes.');
      if (y - (showTax ? 134 : 90) - noteLines.length * 14 < 80) start(false);
      if (showTax) {
        write('Total HT', 295, y, 10, false, secondary);
        write(asMoney(base), 543, y, 10, true, ink, true);
        y -= 21;
        write('TVA ' + fmt(rate) + ' %', 295, y, 10, false, secondary);
        write(asMoney(vat), 543, y, 10, true, ink, true);
        y -= 23;
      }
      write(totalLabel, 295, y, 12, true, accent);
      write(total, 543, y, 12, true, accent, true, 125);
      y -= 44;
      noteLines.forEach((s, i) => write(s, 44, y - 14 * i, 10, false, secondary));
      if (title === 'Devis' || packing)
        write(
          packing ? 'Signature à réception' : 'Bon pour accord, date et signature',
          44,
          y - 14 * noteLines.length - 22,
          10,
          true,
        );
      pdf.getPages().forEach((p, i) => {
        page = p;
        rule(60);
        write(title + ' · ' + ref, 44, 40, 9, false, secondary);
        write(i + 1 + ' / ' + pdf.getPageCount(), 551, 40, 9, true, secondary, true);
      });
      const bytes = await pdf.save();
      const filename =
        (title + '-' + ref)
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .replace(/[^a-zA-Z0-9-]+/g, '-') + '.pdf';
      return {
        text: lines.length + ' poste(s)\n' + totalLabel + ' · ' + total,
        blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
        filename,
      };
    },
  });
}

// Detailed schedules are exported as decimal-comma CSV for desktop spreadsheets.
function schedule(name: string, header: string, entries: number[][], summary: string) {
  const csv = [
    header,
    ...entries.map((row) =>
      row.map((v, i) => (i === 0 ? String(v) : v.toFixed(2).replace('.', ','))).join(';'),
    ),
  ].join('\r\n');
  return {
    text: summary,
    blob: new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
    filename: name + '.csv',
  };
}
tool(
  'Échéancier de prêt en CSV',
  [nField('Capital emprunté (€)', 25000), nField('Taux annuel (%)', 3), nField('Nombre de mois', 60)],
  (values) => {
    const [p, r, n] = values.map(num);
    integer(n, 1, 1200);
    if (r < 0 || r > 100 || p <= 0 || p > 1e10) fail('Vérifiez le montant et le taux annuel (0 à 100 %).');
    const i = r / 1200;
    let remaining = Math.round(p * 100),
      interest = 0;
    const payment = Math.round(i === 0 ? remaining / n : (remaining * i) / -Math.expm1(-n * Math.log1p(i)));
    const entries: number[][] = [];
    for (let m = 1; m <= n; m++) {
      const fee = Math.round(remaining * i);
      const paid = m === n ? remaining : Math.min(remaining, payment - fee);
      interest += fee;
      remaining -= paid;
      entries.push([m, (paid + fee) / 100, fee / 100, paid / 100, remaining / 100]);
    }
    return schedule(
      'echeancier',
      'Mois;Mensualité;Intérêts;Capital remboursé;Solde',
      entries,
      'Mensualité initiale  ' + money(entries[0][1]) + '\nIntérêts  ' + money(interest / 100),
    );
  },
  'Taux fixe hors assurance. La dernière échéance régularise les écarts d’arrondi.',
  true,
);
tool(
  'Projection de trésorerie en CSV',
  [
    nField('Trésorerie initiale (€)', 5000),
    nField('Encaissements mensuels (€)', 1500),
    nField('Décaissements mensuels (€)', 1200),
    nField('Durée (mois)', 12),
  ],
  (values) => {
    const [initial, plus, minus, n] = values.map(num);
    const rows = Array.from({ length: integer(n, 1, 600) }, (_, i) => [
      i + 1,
      plus,
      minus,
      initial + (i + 1) * (plus - minus),
    ]);
    return schedule(
      'tresorerie',
      'Mois;Encaissements;Décaissements;Trésorerie',
      rows,
      'Solde final  ' + money(rows.at(-1)![3]),
    );
  },
  'Projection avec des flux mensuels constants.',
  true,
);
biz(
  'Coût d’acquisition client',
  [
    ['Dépenses commerciales et marketing', 2000],
    ['Nouveaux clients', 40],
  ],
  (p, n) => p / integer(n, 1),
  '€ par client',
);
biz('Panier moyen', [revenue, ['Commandes', 125]], (r, n) => r / integer(n, 1), '€ par commande');
biz(
  'Taux de fidélisation',
  [
    ['Clients au départ', 100],
    ['Nouveaux clients', 30],
    ['Clients à la fin', 105],
  ],
  (a, b, c) => {
    if (c < b || c - b > a) fail('Vérifiez les effectifs de clients.');
    return ((integer(c) - integer(b)) / integer(a, 1)) * 100;
  },
  '%',
);
biz('Prix pour un taux de marque cible', [cost, ['Taux visé (%)', 30]], (p, r) => p / positive(1 - r / 100));
biz(
  'Coût d’un projet',
  [
    ['Durée par personne (h)', 35],
    ['Effectif', 3],
    ['Coût horaire (€)', 45],
    ['Frais fixes (€)', 650],
  ],
  (h, n, r, f) => h * integer(n, 1) * r + f,
);
biz(
  'Écart au budget',
  [
    ['Budget prévu', 1500],
    ['Dépenses réelles', 1760],
  ],
  (p, r) => 'Écart  ' + money(r - p) + '\nVariation  ' + fmt(((r - p) / positive(p)) * 100, 2) + ' %',
);

calc(
  'Résoudre un système de deux équations',
  [
    ['a dans ax + by = c', 2],
    ['b', 1],
    ['c', 7],
    ['d dans dx + ey = f', 1],
    ['e', -1],
    ['f', 2],
  ],
  (a, b, c, d, e, f) => {
    const det = a * e - b * d;
    return det === 0
      ? 'Pas de solution unique.'
      : 'x = ' + fmt((c * e - b * f) / det) + '\ny = ' + fmt((a * f - c * d) / det);
  },
);
calc(
  'Triangle rectangle et hypoténuse',
  [
    ['Côté adjacent', 3],
    ['Côté opposé', 4],
  ],
  (a, b) => {
    const angle = (Math.atan2(positive(b), positive(a)) * 180) / Math.PI;
    return (
      'Hypoténuse  ' +
      fmt(Math.hypot(a, b)) +
      '\nAngles  ' +
      fmt(angle, 4) +
      '° et ' +
      fmt(90 - angle, 4) +
      '°\nAire  ' +
      fmt((a * b) / 2)
    );
  },
);
calc(
  'Dimensions à ratio constant',
  [...size, ['Nouvelle largeur', 1280]],
  (w, h, n) => positive(n) + ' × ' + Math.round((n * positive(h)) / positive(w)) + ' px',
);
calc(
  'Durée de transfert théorique',
  [
    ['Taille (Mo)', 250],
    ['Débit (Mbit/s)', 40],
  ],
  (n, s) => {
    const t = Math.ceil((8 * positive(n)) / positive(s));
    return Math.floor(t / 3600) + ' h ' + (Math.floor(t / 60) % 60) + ' min ' + (t % 60) + ' s';
  },
);
calc(
  'Dimensionner une image pour impression',
  [
    ['Largeur (cm)', 21],
    ['Hauteur (cm)', 29.7],
    ['Résolution (ppp)', 300],
  ],
  (w, h, d) =>
    Math.round((positive(w) * positive(d)) / 2.54) + ' × ' + Math.round((positive(h) * d) / 2.54) + ' px',
);
calc(
  'Taille cible et taux de compression',
  [
    ['Taille initiale (Mo)', 12],
    ['Taille finale (Mo)', 3],
  ],
  (a, b) => {
    positive(a);
    positive(b);
    return (
      'Rapport  ' +
      fmt(a / b, 3) +
      ' : 1\nGain  ' +
      fmt(((a - b) / a) * 100, 2) +
      ' %\nEspace économisé  ' +
      fmt(a - b, 4) +
      ' Mo'
    );
  },
);
