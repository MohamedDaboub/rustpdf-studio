import type { Action, Field, Output } from './types';
import { field, select } from './types';
export const design: Action[] = [];
const number = (label: string, v: number) => field(label, v + '', 'number');
const color = (label: string, v = '#5663d7') => field(label, v, 'color');
const base = color('Couleur'),
  pair = [color('Départ', '#101537'), color('Arrivée', '#eb7955')];
function add(name: string, fields: Field[], run: (v: string[]) => Output | Promise<Output>) {
  design.push({
    family: 'Design',
    name,
    fields,
    noText: true,
    run: (_, v) => {
      fields.forEach(({ type, label }, i) => {
        if (type === 'number' && (v[i] === '' || !Number.isFinite(+v[i]) || Math.abs(+v[i]) > 1_000_000))
          throw Error('Valeur incorrecte pour « ' + label + ' ».');
      });
      return run(v);
    },
  });
}
function positive(value: string, max = 1e6) {
  if (+value <= 0 || +value > max) throw Error('Une valeur positive jusqu’à ' + max + ' est requise.');
  return +value;
}
const round = (v: number) => Number(v.toFixed(4));
function preview(
  draw: (ctx: CanvasRenderingContext2D) => void,
  text: string,
  w = 840,
  h = 280,
): Promise<Output> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw Error('Canevas indisponible.');
  draw(ctx);
  return new Promise((resolve, reject) =>
    c.toBlob((blob) =>
      blob ? resolve({ blob, filename: 'creation.png', text }) : reject(Error('Encodage impossible.')),
    ),
  );
}
function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function hsl(c: string) {
  const [r, g, b] = rgb(c).map((n) => n / 255),
    v = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = v - min,
    l = (v + min) / 2;
  const h =
    d === 0 ? 0 : (60 * ((v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4) + 6)) % 360;
  return [h, d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0, l * 100, v ? (d / v) * 100 : 0, v * 100].map(
    round,
  );
}
function luminance(c: string) {
  const [r, g, b] = rgb(c)
    .map((n) => n / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
add('Couleurs HEX, RVB, HSL et HSV', [base], ([c]) => {
  const [h, s, l, a, b] = hsl(c);
  return preview(
    (ctx) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 840, 280);
    },
    [
      c,
      'rgb(' + rgb(c).join(', ') + ')',
      'hsl(' + h + ' ' + s + '% ' + l + '%)',
      'HSV ' + h + '°, ' + a + '%, ' + b + '%',
    ].join('\n'),
  );
});
add('Contraste WCAG', [color('Texte', '#18374a'), color('Fond', '#fafafa')], ([a, b]) => {
  const x = luminance(a),
    y = luminance(b),
    ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  return preview(
    (ctx) => {
      ctx.fillStyle = b;
      ctx.fillRect(0, 0, 840, 280);
      ctx.fillStyle = a;
      ctx.textAlign = 'center';
      ctx.font = 'bold 54px sans-serif';
      ctx.fillText('Lisibilité', 420, 120);
      ctx.font = '22px sans-serif';
      ctx.fillText('Lecture du texte sur cet arrière-plan', 420, 175);
    },
    ratio.toFixed(2) +
      ' : 1\nTexte normal  ' +
      (ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'insuffisant') +
      '\nGrand texte  ' +
      (ratio >= 4.5 ? 'AAA' : ratio >= 3 ? 'AA' : 'insuffisant'),
  );
});
add(
  'Harmonies et nuancier',
  [base, select('Palette', 'Nuances', 'Complémentaires', 'Analogues', 'Triade', 'Tétrade')],
  ([c, mode]) => {
    const [h, s, l] = hsl(c),
      offsets: Record<string, number[]> = {
        Complémentaires: [0, 180],
        Analogues: [-60, -30, 0, 30, 60],
        Triade: [0, 120, 240],
        Tétrade: [0, 90, 180, 270],
      };
    const colors =
      mode === 'Nuances'
        ? Array.from({ length: 10 }, (_, i) => 'hsl(' + h + ' ' + s + '% ' + (95 - i * 10) + '%)')
        : offsets[mode].map((delta) => 'hsl(' + round(h + delta) + ' ' + s + '% ' + l + '%)');
    return preview(
      (ctx) =>
        colors.forEach((v, i) => {
          ctx.fillStyle = v;
          ctx.fillRect((i * 840) / colors.length, 0, 840 / colors.length + 1, 280);
        }),
      colors.map((v, i) => '--color-' + (i + 1) + ': ' + v + ';').join('\n'),
    );
  },
);
add(
  'Dégradé CSS et PNG',
  [...pair, select('Type', 'Linéaire', 'Radial', 'Conique'), number('Angle (°)', 120)],
  ([a, b, kind, x]) => {
    const angle = ((+x - 90) * Math.PI) / 180,
      dx = Math.cos(angle),
      dy = Math.sin(angle),
      r = 600 * Math.abs(dx) + 380 * Math.abs(dy);
    const css =
      kind === 'Linéaire'
        ? 'linear-gradient(' + x + 'deg, '
        : kind === 'Radial'
          ? 'radial-gradient(circle, '
          : 'conic-gradient(from ' + x + 'deg, ';
    return preview(
      (ctx) => {
        const g =
          kind === 'Linéaire'
            ? ctx.createLinearGradient(600 - r * dx, 380 - r * dy, 600 + r * dx, 380 + r * dy)
            : kind === 'Radial'
              ? ctx.createRadialGradient(600, 380, 0, 600, 380, Math.hypot(600, 380))
              : ctx.createConicGradient(angle, 600, 380);
        g.addColorStop(0, a);
        g.addColorStop(1, b);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1200, 760);
      },
      'background: ' + css + a + ', ' + b + ');',
      1200,
      760,
    );
  },
);
add('Fond dégradé maillé', [...pair, color('Accent', '#887ce6')], ([a, b, c]) =>
  preview(
    (ctx) => {
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, 1600, 900);
      for (const [x, y, col] of [
        [400, 225, b],
        [1200, 675, c],
      ] as const) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 900);
        g.addColorStop(0, col);
        g.addColorStop(1, col + '00');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1600, 900);
      }
    },
    'background: radial-gradient(circle 900px at 75% 75%, ' +
      c +
      ', transparent), radial-gradient(circle 900px at 25% 25%, ' +
      b +
      ', transparent), ' +
      a +
      ';',
    1600,
    900,
  ),
);
add(
  'Motifs CSS',
  [...pair, select('Dessin', 'Points', 'Rayures', 'Quadrillage'), number('Pas (px)', 24)],
  ([a, b, mode, x]) => {
    const step = Math.max(4, positive(x, 800)),
      css =
        mode === 'Points'
          ? 'radial-gradient(' + b + ' 2px, transparent 2px)'
          : mode === 'Rayures'
            ? 'linear-gradient(90deg, ' + b + ' 50%, transparent 50%)'
            : 'linear-gradient(' +
              b +
              ' 1px, transparent 1px), linear-gradient(90deg, ' +
              b +
              ' 1px, transparent 1px)';
    return preview(
      (ctx) => {
        ctx.fillStyle = a;
        ctx.fillRect(0, 0, 1200, 800);
        ctx.fillStyle = b;
        for (let i = 0; i < 1200; i += step) {
          if (mode === 'Points') {
            for (let j = 0; j < 800; j += step) {
              ctx.beginPath();
              ctx.arc(i + step / 2, j + step / 2, 2, 0, 2 * Math.PI);
              ctx.fill();
            }
          } else {
            ctx.fillRect(i, 0, mode === 'Rayures' ? step / 2 : 1, 800);
            if (mode === 'Quadrillage') ctx.fillRect(0, i, 1200, 1);
          }
        }
      },
      'background: ' +
        css +
        ';\nbackground-color: ' +
        a +
        ';\nbackground-size: ' +
        step +
        'px ' +
        step +
        'px;',
      1200,
      800,
    );
  },
);
add('Texture de bruit', [base, number('Grain (0 à 255)', 55)], ([c, n]) =>
  preview(
    (ctx) => {
      const data = ctx.createImageData(512, 512),
        values = rgb(c),
        amount = positive(n, 255);
      for (let i = 0; i < data.data.length; i += 4) {
        const x = (Math.random() - 0.5) * amount;
        for (let j = 0; j < 3; j++) data.data[i + j] = values[j] + x;
        data.data[i + 3] = 255;
      }
      ctx.putImageData(data, 0, 0);
    },
    'Fond ' + c + ' · 512 × 512 px',
    512,
    512,
  ),
);
for (const [title, prop] of [
  ['Ombre de boîte CSS', 'box-shadow'],
  ['Ombre de texte CSS', 'text-shadow'],
]) {
  add(
    title,
    [number('Décalage X', 3), number('Décalage Y', 6), number('Flou', 12), color('Ombre', '#344154')],
    ([x, y, b, c]) => prop + ': ' + x + 'px ' + y + 'px ' + Math.max(0, +b) + 'px ' + c + ';',
  );
}
add(
  'Rayon des angles CSS',
  ['Haut gauche', 'Haut droit', 'Bas droit', 'Bas gauche'].map((t) => number(t, 20)),
  (v) => 'border-radius: ' + v.map((x) => Math.max(0, +x) + 'px').join(' ') + ';',
);
add(
  'Bouton CSS',
  [base, color('Texte', '#ffffff'), number('Rayon', 8), number('Taille', 16)],
  ([bg, fg, r, s]) =>
    'button {\n  background: ' +
    bg +
    ';\n  color: ' +
    fg +
    ';\n  font-size: ' +
    positive(s) +
    'px;\n  padding: .65em 1.25em;\n  border: none;\n  border-radius: ' +
    Math.max(0, +r) +
    'px;\n  cursor: pointer;\n}',
);
add(
  'Verre dépoli CSS',
  [base, number('Opacité (%)', 34), number('Flou', 18)],
  ([c, x, b]) =>
    'background: rgba(' +
    rgb(c).join(', ') +
    ', ' +
    positive(x, 100) / 100 +
    ');\nbackdrop-filter: blur(' +
    positive(b) +
    'px);\nborder: 1px solid #ffffff50;\nborder-radius: 16px;',
);
add('Relief doux CSS', [color('Fond', '#e3edf5'), number('Décalage', 12)], ([c, x]) => {
  const k = positive(x);
  return (
    'background: ' +
    c +
    ';\nborder-radius: 20px;\nbox-shadow: ' +
    k +
    'px ' +
    k +
    'px ' +
    k * 2 +
    'px #0002, -' +
    k +
    'px -' +
    k +
    'px ' +
    k * 2 +
    'px #fff9;'
  );
});
add(
  'Bloc néo-brutaliste CSS',
  [base, color('Contour', '#181818'), number('Ombre', 6)],
  ([a, b, n]) =>
    'background: ' + a + ';\nborder: 3px solid ' + b + ';\nbox-shadow: ' + n + 'px ' + n + 'px ' + b + ';',
);
add('Forme organique CSS', [base, number('Courbure (%)', 63)], ([c, x]) => {
  const y = 100 - positive(x, 100);
  return (
    'aspect-ratio: 1;\nbackground: ' +
    c +
    ';\nborder-radius: ' +
    x +
    '% ' +
    y +
    '% 70% 30% / 30% 44% 56% 70%;'
  );
});
add(
  'Pixels et rem',
  [number('Valeur', 24), number('Racine en px', 16), select('Conversion', 'px vers rem', 'rem vers px')],
  ([x, y, mode]) =>
    mode.startsWith('px') ? round(+x / positive(y)) + 'rem' : round(+x * positive(y)) + 'px',
);
add(
  'Unités de fenêtre CSS',
  [number('Largeur écran', 1440), number('Hauteur écran', 900), number('Longueur (px)', 200)],
  ([w, h, x]) => round((100 * +x) / positive(w)) + 'vw\n' + round((100 * +x) / positive(h)) + 'vh',
);
add(
  'Grille de colonnes',
  [number('Largeur', 1200), number('Colonnes', 12), number('Gouttière', 20)],
  ([w, cols, g]) => {
    const n = Math.floor(positive(cols, 120)),
      s = (+w - +g * (n - 1)) / n;
    if (n === 0 || +g < 0 || s <= 0) throw Error('Grille impossible.');
    return (
      'Colonne de ' +
      round(s) +
      ' px\n\ndisplay: grid;\ngrid-template-columns: repeat(' +
      n +
      ', minmax(0, 1fr));\ngap: ' +
      g +
      'px;'
    );
  },
);
add('Nombre d’or', [number('Longueur', 1000)], ([x]) => {
  const phi = (1 + Math.sqrt(5)) / 2;
  return 'Partie longue  ' + round(positive(x) / phi) + '\nPartie courte  ' + round(+x / phi ** 2);
});
add(
  'Taille fluide avec clamp',
  [
    number('Taille minimale (px)', 16),
    number('Taille maximale (px)', 32),
    number('Fenêtre minimale (px)', 360),
    number('Fenêtre maximale (px)', 1280),
  ],
  ([a, b, w, h]) => {
    if (+a < 0 || +b < +a || +w < 0 || +h <= +w) throw Error('Vérifiez les bornes.');
    const slope = (+b - +a) / (+h - +w);
    return (
      'font-size: clamp(' +
      a +
      'px, ' +
      round(+a - +w * slope) +
      'px + ' +
      round(100 * slope) +
      'vw, ' +
      b +
      'px);'
    );
  },
);
for (const [name, prop] of [
  ['Échelle typographique', 'font'],
  ['Échelle d’espacement', 'space'],
]) {
  add(name, [number('Base (px)', 16), number('Rapport', 1.25)], ([x, k]) =>
    Array.from(
      { length: 9 },
      (_, i) => '--' + prop + '-' + (i + 1) + ': ' + round(positive(x) * positive(k, 10) ** (i - 2)) + 'px;',
    ).join('\n'),
  );
}
const fonts = ['IBM Plex Sans', 'Bricolage Grotesque', 'JetBrains Mono', 'Georgia', 'Arial'];
add(
  'Associer des polices',
  [
    select('Titre', ...fonts),
    select('Texte', 'Georgia', ...fonts.slice(0, 3)),
    field('Titre à tester', 'Le langage des formes'),
    field('Phrase', 'Les couleurs, les lignes et les rythmes.'),
  ],
  ([a, b, title, phrase]) =>
    preview(
      (ctx) => {
        ctx.fillStyle = '#fffbf6';
        ctx.fillRect(0, 0, 840, 280);
        ctx.fillStyle = '#17233d';
        ctx.font = 'bold 54px "' + a + '"';
        ctx.fillText(title, 48, 124, 740);
        ctx.font = '26px "' + b + '"';
        ctx.fillText(phrase, 48, 185, 740);
      },
      'h1 { font-family: "' + a + '"; }\np { font-family: "' + b + '"; }',
    ),
);
design.push({
  name: 'Tester une police locale',
  family: 'Design',
  files: '.ttf,.otf,.woff,.woff2',
  noText: true,
  fields: [field('Phrase', 'Les beaux jours · 0123456789')],
  async run(_, [t], [f]) {
    if (!f || f.size > 16e6) throw Error('Sélectionnez une police de 16 Mo maximum.');
    const font = await new FontFace('StudioPreview', await f.arrayBuffer()).load();
    document.fonts.add(font);
    try {
      return await preview(
        (ctx) => {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, 840, 280);
          ctx.fillStyle = '#151929';
          [28, 48, 64].forEach((size, i) => {
            ctx.font = size + 'px StudioPreview';
            ctx.fillText(t, 30, 62 + i * 82, 780);
          });
        },
        f.name + ' · ' + f.size + ' octets',
      );
    } finally {
      document.fonts.delete(font);
    }
  },
});
design.push({
  name: 'Inspecter la structure SVG',
  family: 'Design',
  files: '.svg',
  noText: true,
  async run(_, _v, [f]) {
    if (!f || f.size > 4e6) throw Error('Sélectionnez un SVG de 4 Mo maximum.');
    const doc = new DOMParser().parseFromString(await f.text(), 'image/svg+xml'),
      root = doc.documentElement;
    if (root.localName !== 'svg') throw Error('SVG invalide.');
    const tags = new Map<string, number>();
    for (const node of Array.from(root.querySelectorAll('*')))
      tags.set(node.localName, 1 + (tags.get(node.localName) || 0));
    return JSON.stringify(
      {
        largeur: root.getAttribute('width'),
        hauteur: root.getAttribute('height'),
        viewBox: root.getAttribute('viewBox'),
        elements: Object.fromEntries(tags),
      },
      null,
      2,
    );
  },
});

// Keep the exported SVG self-contained. No HTML, scripting, stylesheets or external IRIs.
const shapes = new Set(
  (
    'svg g defs desc title path rect line ellipse polygon polyline circle text tspan textPath ' +
    'clipPath mask linearGradient radialGradient stop symbol use pattern marker filter feGaussianBlur feColorMatrix ' +
    'feBlend feOffset feFlood feMerge feMergeNode feComposite feDropShadow feTurbulence feDisplacementMap'
  ).split(' '),
);
function staticSvg(source: string) {
  const unsupported = 'Utilisez un SVG statique sans scripts, feuilles de style ni ressources externes.';
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw Error(unsupported);
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
    root = doc.documentElement;
  if (root?.localName !== 'svg' || doc.getElementsByTagName('parsererror').length)
    throw Error('Fichier SVG non valide.');
  if (doc.createTreeWalker(doc, NodeFilter.SHOW_PROCESSING_INSTRUCTION).nextNode()) throw Error(unsupported);
  const elements = doc.getElementsByTagName('*');
  if (elements.length > 30000) throw Error('Dessin trop complexe.');
  for (const el of Array.from(elements)) {
    if (el.namespaceURI !== 'http://www.w3.org/2000/svg' || !shapes.has(el.localName))
      throw Error(unsupported);
    for (const a of Array.from(el.attributes)) {
      const key = a.localName.toLowerCase(),
        v = a.value.trim();
      if (/^on|^(base|src|cursor)$/.test(key) || (key === 'href' && !/^#[\w.:-]+$/.test(v)))
        throw Error(unsupported);
      if (a.namespaceURI === 'http://www.w3.org/2000/xmlns/') continue;
      // Local paint references such as fill="url(#gradient)" are allowed.
      const rest = v.replace(/url\(\s*(['"]?)#[\w.:-]+\1\s*\)/gi, '');
      if (/url\s*\(|image-set\s*\(|[\\@]|\/\*|(?:https?|javascript|file|data):/i.test(rest))
        throw Error(unsupported);
    }
  }
  return new XMLSerializer().serializeToString(root);
}
design.push({
  name: 'Optimiser un SVG',
  family: 'Design',
  files: '.svg',
  noText: true,
  hint: 'Dessin vectoriel statique sans ressources externes. Le réglage précis conserve davantage de décimales.',
  fields: [select('Précision', 'Précis', 'Compact')],
  async run(_, [mode], [f]) {
    if (!f || f.size > 2e6) throw Error('Choisissez un dessin de 2 Mo maximum.');
    const source = staticSvg(await f.text());
    const { optimize } = await import('svgo/browser');
    const result = optimize(source, {
      multipass: true,
      floatPrecision: mode === 'Précis' ? 5 : 2,
      plugins: ['preset-default'],
    });
    const checked = staticSvg(result.data);
    const data = new Blob([checked], { type: 'image/svg+xml' });
    if (data.size >= f.size)
      return {
        blob: f,
        filename: 'dessin.svg',
        text: 'Fichier initial conservé. Aucun gain avec ce réglage.',
      };
    return { blob: data, filename: 'dessin-optimise.svg', text: f.size + ' → ' + data.size + ' octets' };
  },
});
