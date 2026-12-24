import type { Action, Field, Output } from './types';
import { field, select } from './types';
import { design } from './design';
import { sounds } from './sounds';

export const actions: Action[] = [...design, ...sounds];
type Context = CanvasRenderingContext2D;
type Source = ImageBitmap | HTMLCanvasElement;
const n = (label: string, v: number) => field(label, String(v), 'number');
const color = (label: string, v = '#273057') => field(label, v, 'color');
const accent = color('Couleur', '#ed6244');
function bounded(value: string, min: number, max: number) {
  const x = Number(value);
  if (!Number.isFinite(x) || value.trim() === '' || x < min || x > max)
    throw Error('Valeur attendue entre ' + min + ' et ' + max + '.');
  return x;
}
function canvas(width: number, height: number) {
  const w = Math.round(width),
    h = Math.round(height);
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 16384 ||
    h > 16384 ||
    w * h > 24_000_000
  )
    throw Error('Dimensions hors limites (24 mégapixels, 16 384 px par côté).');
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Mémoire insuffisante.');
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}
function png(ctx: Context, name = 'image.png', text?: string): Promise<Output> {
  return new Promise((resolve, reject) =>
    ctx.canvas.toBlob((blob) =>
      blob ? resolve({ blob, filename: name, text }) : reject(Error('Encodage PNG impossible.')),
    ),
  );
}
function place(ctx: Context, img: Source, x: number, y: number, w: number, h: number, fit = false) {
  const factor = (fit ? Math.min : Math.max)(w / img.width, h / img.height);
  const iw = img.width * factor,
    ih = img.height * factor;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  ctx.restore();
}
async function load(file: File) {
  if (!file || file.size > 64 * 1024 * 1024) throw Error('Choisissez une image de 64 Mo maximum.');
  try {
    if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
      const image = new Image(),
        url = URL.createObjectURL(file);
      try {
        image.src = url;
        await image.decode();
        return await createImageBitmap(image);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type)) {
      const { heicTo } = await import('heic-to/csp');
      return await heicTo({ blob: file, type: 'bitmap' });
    }
    return await createImageBitmap(file);
  } catch {
    throw Error('Image non lisible. Vérifiez le format et les dimensions.');
  }
}
function imageTool(
  name: string,
  fields: Field[],
  run: (image: ImageBitmap, v: string[], file: File) => Output | Promise<Output>,
  family: Action['family'] = 'Images',
) {
  actions.push({
    family,
    name,
    fields,
    noText: true,
    files: 'image/*',
    async run(_, v, [file]) {
      const img = await load(file);
      try {
        return await run(img, v, file);
      } finally {
        img.close();
      }
    },
  });
}
function paint(
  name: string,
  fields: Field[],
  draw: (ctx: Context, w: number, h: number, v: string[], img: ImageBitmap) => void,
) {
  imageTool(name, fields, (img, v) => {
    const { width: w, height: h } = img,
      ctx = canvas(w, h);
    ctx.drawImage(img, 0, 0);
    draw(ctx, w, h, v, img);
    return png(ctx);
  });
}
function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function gray(r: number, g: number, b: number) {
  return r * 0.299 + g * 0.587 + b * 0.114;
}
const slider = n('Intensité (%)', 60);
function pixels(
  name: string,
  fields: Field[],
  op: (v: string[]) => (r: number, g: number, b: number) => number[],
) {
  paint(name, fields, (ctx, w, h, v) => {
    const effect = op(v),
      im = ctx.getImageData(0, 0, w, h),
      d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = effect(d[i], d[i + 1], d[i + 2]);
      d[i] = a[0];
      d[i + 1] = a[1];
      d[i + 2] = a[2];
      if (a.length === 4) d[i + 3] *= a[3];
    }
    ctx.putImageData(im, 0, 0);
  });
}
for (const [name, filter] of Object.entries({
  'Niveaux de gris': 'grayscale',
  Sépia: 'sepia',
  Négatif: 'invert',
  'Régler la saturation': 'saturate',
  'Régler la luminosité': 'brightness',
  'Régler le contraste': 'contrast',
  Teinte: 'hue-rotate',
  'Flou gaussien': 'blur',
})) {
  const unit = filter === 'blur' ? 'px' : filter === 'hue-rotate' ? 'deg' : '%';
  paint(
    name,
    [
      n(
        'Intensité (' + unit + ')',
        unit === 'px' ? 3 : ['contrast', 'brightness', 'saturate'].includes(filter) ? 125 : 100,
      ),
    ],
    (ctx, w, h, [x], img) => {
      ctx.clearRect(0, 0, w, h);
      ctx.filter = filter + '(' + bounded(x, 0, unit === 'px' ? 80 : 360) + unit + ')';
      ctx.drawImage(img, 0, 0);
    },
  );
}
pixels('Bichromie', [color('Ombres'), color('Lumières', '#ffcd88')], ([low, high]) => {
  const a = rgb(low),
    b = rgb(high);
  return (r, g, bl) => {
    const t = gray(r, g, bl) / 255;
    return a.map((k, i) => k + (b[i] - k) * t);
  };
});
pixels('Postérisation', [n('Niveaux par canal', 4)], ([x]) => {
  const step = 255 / (Math.round(bounded(x, 2, 256)) - 1);
  return (...c) => c.map((k) => Math.round(k / step) * step);
});
pixels('Seuillage noir et blanc', [n('Seuil (0 à 255)', 128)], ([x]) => {
  const t = bounded(x, 0, 255);
  return (...c) => Array(3).fill(gray(...c) >= t ? 255 : 0);
});
pixels('Correction gamma', [n('Gamma', 1.4)], ([x]) => {
  const exp = 1 / bounded(x, 0.05, 12);
  return (...c) => c.map((k) => 255 * (k / 255) ** exp);
});
pixels('Solarisation', [n('Seuil (0 à 255)', 128)], ([x]) => {
  const t = bounded(x, 0, 255);
  return (...c) => c.map((k) => (k >= t ? 255 - k : k));
});
pixels('Grain argentique', [slider], ([x]) => {
  const intensity = bounded(x, 0, 100);
  return (...c) => {
    const a = (Math.random() - 0.5) * intensity;
    return c.map((k) => k + a);
  };
});
pixels('Coloriser', [accent, slider], ([hex, x]) => {
  const target = rgb(hex),
    a = bounded(x, 0, 100) / 100;
  return (...c) => c.map((k, i) => k * (1 - a) + target[i] * a);
});
pixels(
  'Simulation du daltonisme',
  [select('Vision simulée', 'Protanopie', 'Deutéranopie', 'Tritanopie')],
  ([mode]) => {
    const matrix =
      mode === 'Protanopie'
        ? [
            [0.567, 0.433, 0],
            [0.558, 0.442, 0],
            [0, 0.242, 0.758],
          ]
        : mode === 'Deutéranopie'
          ? [
              [0.625, 0.375, 0],
              [0.7, 0.3, 0],
              [0, 0.3, 0.7],
            ]
          : [
              [0.95, 0.05, 0],
              [0, 0.433, 0.567],
              [0, 0.475, 0.525],
            ];
    return (r, g, b) => matrix.map((m) => r * m[0] + g * m[1] + b * m[2]);
  },
);
for (const [name, bg] of [
  ['Retirer le fond blanc', '#ffffff'],
  ['Incrustation sur fond vert', '#00ff00'],
  ['Effacer une couleur', '#000000'],
]) {
  pixels(name, [color('Fond', bg), n('Tolérance', 60)], ([hex, x]) => {
    const [r, g, b] = rgb(hex),
      t = bounded(x, 0, 440);
    return (a, c, d) => [a, c, d, Math.hypot(a - r, c - g, d - b) <= t ? 0 : 1];
  });
}
pixels(
  'Extraire une signature sur fond clair',
  [color('Encre', '#171a29'), n('Blanc du papier', 225)],
  ([hex, x]) => {
    const c = rgb(hex),
      t = bounded(x, 1, 255);
    return (...v) => [...c, Math.max(0, 1 - gray(...v) / t)];
  },
);
for (const [name, kernel, bias] of [
  ['Relief', [-2, -1, 0, -1, 1, 1, 0, 1, 2], 128],
  ['Accentuer la netteté', [0, -1, 0, -1, 5, -1, 0, -1, 0], 0],
  ['Détection des contours', [-1, -1, -1, -1, 8, -1, -1, -1, -1], 0],
  ['Croquis au crayon', [-1, -1, -1, -1, 8, -1, -1, -1, -1], 255],
] as const) {
  paint(name, [], (ctx, w, h) => {
    const im = ctx.getImageData(0, 0, w, h),
      d = im.data.slice();
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          for (let j = 0; j < 9; j++)
            acc += kernel[j] * d[i + c + 4 * ((j % 3) - 1 + (Math.floor(j / 3) - 1) * w)];
          im.data[i + c] = bias === 255 ? 255 - Math.abs(acc) : bias + acc;
        }
        if (bias === 255) im.data.fill(gray(im.data[i], im.data[i + 1], im.data[i + 2]), i, i + 3);
      }
    ctx.putImageData(im, 0, 0);
  });
}
paint('Trame de points', [n('Pas (px)', 12), color('Encre')], (ctx, w, h, [x, ink]) => {
  const size = Math.round(bounded(x, 3, 512)),
    data = ctx.getImageData(0, 0, w, h).data;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ink;
  for (let y = 0; y < h; y += size)
    for (let x = 0; x < w; x += size) {
      const i = (y * w + x) * 4,
        t = gray(data[i], data[i + 1], data[i + 2]) / 255;
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, Math.sqrt(1 - t) * size * 0.6, 0, 2 * Math.PI);
      ctx.fill();
    }
});
paint('Vignettage', [slider], (ctx, w, h, [v]) => {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0.3, 'transparent');
  g.addColorStop(1, 'rgba(0,0,0,' + bounded(v, 0, 100) / 100 + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
});
paint('Pixelliser', [n('Bloc (px)', 10)], (ctx, w, h, [v], img) => {
  const d = bounded(v, 1, 512),
    small = canvas(Math.max(1, w / d), Math.max(1, h / d));
  small.drawImage(img, 0, 0, small.canvas.width, small.canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(small.canvas, 0, 0, w, h);
});
paint(
  'Masquer une zone',
  [n('X (%)', 25), n('Y (%)', 40), n('Largeur (%)', 50), n('Hauteur (%)', 20), color('Masque', '#000000')],
  (ctx, w, h, [x, y, a, b, c]) => {
    ctx.fillStyle = c;
    ctx.fillRect(
      Math.floor((w * bounded(x, 0, 99)) / 100),
      Math.floor((h * bounded(y, 0, 99)) / 100),
      Math.ceil((w * bounded(a, 0.1, 100)) / 100),
      Math.ceil((h * bounded(b, 0.1, 100)) / 100),
    );
  },
);
imageTool('Bordure', [n('Épaisseur (px)', 32), color('Cadre', '#ffffff')], (img, [x, c]) => {
  const k = Math.round(bounded(x, 1, 2000)),
    ctx = canvas(img.width + 2 * k, img.height + 2 * k);
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(img, k, k);
  return png(ctx);
});
paint('Coins arrondis', [n('Rayon (px)', 64)], (ctx, w, h, [x], img) => {
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, bounded(x, 0, 16384));
  ctx.clip();
  ctx.drawImage(img, 0, 0);
});
imageTool('Découpe circulaire', [], (img) => {
  const w = Math.min(img.width, img.height),
    ctx = canvas(w, w);
  ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
  ctx.clip();
  place(ctx, img, 0, 0, w, w);
  return png(ctx);
});
function caption(ctx: Context, text: string, y: number, size: number, ink: string) {
  const w = ctx.canvas.width;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + size + 'px "IBM Plex Sans", sans-serif';
  ctx.lineWidth = Math.max(2, size * 0.065);
  ctx.strokeStyle = '#0009';
  ctx.strokeText(text, w / 2, y, w * 0.94);
  ctx.fillStyle = ink;
  ctx.fillText(text, w / 2, y, w * 0.94);
}
paint('Mème', [field('Haut', 'AVANT'), field('Bas', 'APRÈS')], (ctx, w, h, [a, b]) => {
  const size = Math.min(w / 10, h / 7);
  caption(ctx, a, size, size, '#fff');
  caption(ctx, b, h - size, size, '#fff');
});
for (const name of ['Filigrane en diagonale', 'Légende et texte']) {
  paint(
    name,
    [
      field('Texte', name.startsWith('F') ? 'Confidentiel' : 'Souvenir'),
      color('Encre', '#ffffff'),
      n('Taille (% de la hauteur)', 8),
      n('Position verticale (%)', name.startsWith('F') ? 50 : 90),
    ],
    (ctx, w, h, [t, c, s, pos]) => {
      if (name.startsWith('F')) {
        ctx.globalAlpha = 0.5;
        ctx.translate(w / 2, h / 2);
        ctx.rotate(-0.5);
        ctx.translate(-w / 2, -h / 2);
      }
      caption(ctx, t, (bounded(pos, 0, 100) * h) / 100, (bounded(s, 0.1, 100) * h) / 100, c);
    },
  );
}
imageTool('Image vers ASCII', [n('Colonnes', 100)], (img, [x]) => {
  const w = Math.round(bounded(x, 5, 500)),
    h = Math.min(3000, Math.max(1, Math.round((w * 0.5 * img.height) / img.width))),
    ctx = canvas(w, h);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  let out = '';
  for (let i = 0; i < d.length; i += 4) {
    out += '@%#*+=-:. '[Math.round((gray(d[i], d[i + 1], d[i + 2]) / 255) * 9)];
    if (i % (4 * w) === 4 * w - 4) out += '\n';
  }
  return out;
});
imageTool('Couleurs dominantes', [n('Couleurs', 8)], (img, [n]) => {
  const k = Math.round(bounded(n, 1, 40)),
    ctx = canvas(200, 200);
  ctx.drawImage(img, 0, 0, 200, 200);
  const d = ctx.getImageData(0, 0, 200, 200).data,
    counts = new Map<string, number>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const hex =
      '#' +
      [d[i], d[i + 1], d[i + 2]]
        .map((c) =>
          Math.min(255, Math.round(c / 16) * 16)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    counts.set(hex, (counts.get(hex) || 0) + 1);
  }
  const colors = [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([key]) => key);
  if (!colors.length) throw Error('Image transparente.');
  const swatch = canvas(80 * colors.length, 120);
  colors.forEach((c, i) => {
    swatch.fillStyle = c;
    swatch.fillRect(i * 80, 0, 80, 120);
  });
  return png(swatch, 'palette.png', colors.join('\n'));
});
imageTool('Dimensions et aperçu', [], (img, _, file) => {
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height)),
    ctx = canvas(Math.max(1, img.width * scale), Math.max(1, img.height * scale));
  ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return png(
    ctx,
    'apercu.png',
    [file.name, img.width + ' × ' + img.height + ' px', file.type, file.size + ' octets'].join('\n'),
  );
});
imageTool('SVG vers PNG', [n('Largeur (px)', 1024)], (img, [x]) => {
  const w = bounded(x, 1, 16384),
    ctx = canvas(w, (w * img.height) / img.width);
  ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return png(ctx);
});

for (const [name, w, h] of [
  ['Publication Instagram', 1080, 1080],
  ['Story Instagram', 1080, 1920],
  ['Publication X', 1600, 900],
  ['Bannière X', 1500, 500],
  ['Publication LinkedIn', 1200, 627],
  ['Bannière LinkedIn', 1584, 396],
  ['Miniature YouTube', 1280, 720],
  ['Bannière YouTube', 2560, 1440],
  ['Carte Open Graph', 1200, 630],
  ['Photo de profil', 800, 800],
  ['Publication Facebook', 1200, 630],
  ['Épingle Pinterest', 1000, 1500],
  ['Couverture TikTok', 1080, 1920],
  ['Format personnalisé', 1200, 1200],
] as const) {
  imageTool(
    name,
    [
      n('Largeur (px)', w),
      n('Hauteur (px)', h),
      select('Cadrage', 'Remplir', 'Contenir'),
      color('Fond', '#faf5f0'),
      field('Titre facultatif', ''),
      color('Texte', '#ffffff'),
    ],
    (img, [a, b, fit, bg, label, ink]) => {
      const w = bounded(a, 1, 16384),
        h = bounded(b, 1, 16384),
        ctx = canvas(w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      place(ctx, img, 0, 0, w, h, fit === 'Contenir');
      if (label) {
        const g = ctx.createLinearGradient(0, 0.5 * h, 0, h);
        g.addColorStop(0, 'transparent');
        g.addColorStop(1, '#000a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        caption(ctx, label, h * 0.84, Math.min(w, h) * 0.1, ink);
      }
      return png(ctx, 'publication.png');
    },
    'Réseaux sociaux',
  );
}
for (const [name, style] of [
  ['Cadre de navigateur', 'web'],
  ['Fenêtre macOS', 'mac'],
  ['Fenêtre Windows', 'win'],
  ['Maquette de téléphone', 'phone'],
  ['Maquette d’ordinateur', 'pc'],
  ['Mise en scène de capture', 'capture'],
]) {
  imageTool(
    name,
    [color('Fond', '#c9daf4'), n('Marge (px)', 100), field('Titre facultatif', '')],
    (img, [bg, x, label]) => {
      const margin = bounded(x, 0, 1024),
        device = ['phone', 'pc'].includes(style),
        border = device ? 20 : 0,
        top = device ? 20 : style === 'capture' ? 0 : 54,
        r = style === 'phone' ? 48 : 18;
      const w = img.width,
        h = img.height,
        left = margin + border,
        y = margin + top,
        ctx = canvas(w + 2 * left, h + y + left + (style === 'pc' ? 30 : 0));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.shadowColor = '#18284055';
      ctx.shadowBlur = margin * 0.38;
      ctx.shadowOffsetY = margin * 0.15;
      ctx.beginPath();
      ctx.roundRect(margin, margin, w + border * 2, h + top + border, r);
      ctx.fillStyle = device ? '#10131c' : '#f9fafc';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      if (style === 'pc') {
        ctx.fillStyle = '#b8bec8';
        ctx.beginPath();
        ctx.roundRect(margin * 0.45, y + h + border, w + 2 * border + margin * 1.1, 24, [0, 0, 20, 20]);
        ctx.fill();
      }
      if (top === 54) {
        if (style === 'win') {
          ctx.fillStyle = '#445';
          ctx.font = '20px sans-serif';
          ctx.fillText('−    □    ×', left + w - 105, 34 + margin);
        } else
          ['#ff5e58', '#febb2e', '#29c941'].forEach((c, i) => {
            ctx.beginPath();
            ctx.arc(left + 22 + i * 23, margin + 27, 7, 0, Math.PI * 2);
            ctx.fillStyle = c;
            ctx.fill();
          });
        if (style === 'web' && w > 240) {
          ctx.fillStyle = '#e7eaf0';
          ctx.beginPath();
          ctx.roundRect(left + 106, margin + 10, w - 160, 34, 10);
          ctx.fill();
        }
        if (w > 240) {
          ctx.fillStyle = '#223';
          ctx.font = '16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(label, left + w / 2, margin + 33, w - 220);
        }
      } else if (label && margin >= 32) caption(ctx, label, margin / 2, Math.min(32, margin / 3), '#fff');
      ctx.beginPath();
      ctx.roundRect(left, y, w, h, top === 54 ? [0, 0, r, r] : device ? r / 2 : r);
      ctx.clip();
      ctx.drawImage(img, left, y);
      return png(ctx, 'cadre.png');
    },
  );
}
function icons(img: Source, size: number) {
  const ctx = canvas(size, size);
  place(ctx, img, 0, 0, size, size, true);
  return ctx;
}
async function archive(data: Record<string, Uint8Array>, name: string) {
  const { zipSync } = await import('fflate');
  const bytes = zipSync(data, { level: 0 });
  return { blob: new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), filename: name + '.zip' };
}
async function encode(c: Context, type = 'image/png', quality = 0.9) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    c.canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Encodage impossible.'))), type, quality),
  );
  if (blob.type !== type) throw Error('Format non pris en charge.');
  return new Uint8Array(await blob.arrayBuffer());
}
imageTool('Icônes d’application', [], async (img) => {
  const data: Record<string, Uint8Array> = {};
  for (const size of [16, 32, 48, 64, 96, 128, 180, 192, 256, 512, 1024])
    data['icon-' + size + '.png'] = await encode(icons(img, size));
  return archive(data, 'icones');
});
imageTool('Image vers ICO', [select('Taille', '64', '16', '32', '48', '128', '256')], async (img, [x]) => {
  const size = Number(x),
    bytes = await encode(icons(img, size)),
    ico = new Uint8Array(22 + bytes.length),
    header = new DataView(ico.buffer);
  ico.set([0, 0, 1, 0, 1, 0, size % 256, size % 256, 0, 0, 1, 0, 32, 0]);
  header.setUint32(14, bytes.length, true);
  header.setUint32(18, 22, true);
  ico.set(bytes, 22);
  return { blob: new Blob([ico], { type: 'image/x-icon' }), filename: 'favicon.ico' };
});
imageTool('Favicon PNG', [select('Taille', '32', '16', '48', '64', '128')], (img, [x]) =>
  png(icons(img, +x), 'favicon.png'),
);
for (const [name, w, h, label] of [
  ['Favicon typographique', 64, 64, 'R'],
  ['Image de substitution', 1200, 720, '1200 × 720'],
  ['Créer un visuel de publication', 1080, 1080, 'L’atelier'],
] as const) {
  actions.push({
    name,
    family: w === 1080 ? 'Réseaux sociaux' : 'Images',
    noText: true,
    fields: [
      n('Largeur', w),
      n('Hauteur', h),
      field('Texte', label),
      color('Fond'),
      color('Texte', '#ffffff'),
    ],
    run(_, [x, y, t, bg, c]) {
      const ctx = canvas(+x, +y);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, +x, +y);
      caption(ctx, t, +y / 2, Math.min(+x, +y) * (t.length > 2 ? 0.16 : 0.68), c);
      return png(ctx);
    },
  });
}
imageTool('Découper en grille ZIP', [n('Colonnes', 3), n('Lignes', 3)], async (img, [a, b]) => {
  const cols = Math.floor(bounded(a, 1, Math.min(20, img.width))),
    rows = Math.floor(bounded(b, 1, Math.min(20, img.height)));
  const parts: Record<string, Uint8Array> = {};
  let bytes = 0;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const x0 = Math.floor((img.width * x) / cols),
        y0 = Math.floor((img.height * y) / rows),
        ctx = canvas(
          Math.floor((img.width * (x + 1)) / cols) - x0,
          Math.floor((img.height * (y + 1)) / rows) - y0,
        );
      ctx.drawImage(img, -x0, -y0);
      const data = await encode(ctx);
      bytes += data.length;
      if (bytes > 120_000_000) throw Error('Archive supérieure à 120 Mo.');
      parts[y + 1 + '-' + (x + 1) + '.png'] = data;
    }
  return archive(parts, 'grille');
});
actions.push({
  name: 'Comparer deux images',
  family: 'Images',
  files: 'image/*',
  multiple: true,
  noText: true,
  fields: [select('Vue', 'Différence absolue', 'Côte à côte')],
  async run(_, [mode], files) {
    if (files.length !== 2) throw Error('Choisissez deux images.');
    const a = await load(files[0]);
    try {
      const b = await load(files[1]);
      try {
        const { width: w, height: h } = a,
          ctx = canvas(w, h);
        if (mode === 'Côte à côte') {
          const pair = canvas(w + b.width, Math.max(h, b.height));
          pair.drawImage(a, 0, 0);
          pair.drawImage(b, w, 0);
          return png(pair);
        }
        if (w !== b.width || h !== b.height) throw Error('La différence requiert des dimensions identiques.');
        ctx.drawImage(a, 0, 0);
        const d = ctx.getImageData(0, 0, w, h);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(b, 0, 0);
        const e = ctx.getImageData(0, 0, w, h).data;
        let count = 0;
        for (let i = 0; i < e.length; i += 4) {
          const alpha = Math.abs(e[i + 3] - d.data[i + 3]);
          let delta = 0;
          for (let j = i; j < i + 3; j++) {
            d.data[j] = Math.max(alpha, Math.abs(d.data[j] - e[j]));
            delta += d.data[j];
          }
          d.data[i + 3] = 255;
          if (delta) count++;
        }
        ctx.putImageData(d, 0, 0);
        return png(ctx, 'difference.png', count + ' pixels différents sur ' + w * h);
      } finally {
        b.close();
      }
    } finally {
      a.close();
    }
  },
});
for (const [name, layout] of [
  ['Assembler verticalement', 'vertical'],
  ['Assembler horizontalement', 'horizontal'],
  ['Planche-contact', 'grid'],
  ['Feuille de sprites', 'sprite'],
]) {
  const grid = ['grid', 'sprite'].includes(layout);
  actions.push({
    name,
    family: 'Images',
    files: 'image/*',
    multiple: true,
    noText: true,
    fields: grid ? [n('Colonnes', 4), n('Taille de cellule (px)', 256)] : [],
    async run(_, [a, b], files) {
      if (!files.length || files.length > 100) throw Error('Choisissez de 1 à 100 images.');
      const dims = [];
      for (const f of files) {
        const im = await load(f);
        dims.push([im.width, im.height]);
        im.close();
      }
      const cols = grid ? Math.floor(bounded(a, 1, 100)) : 1,
        size = grid ? Math.floor(bounded(b, 1, 4096)) : 1;
      const vertical = layout === 'vertical',
        w = grid
          ? cols * size
          : vertical
            ? Math.max(...dims.map((d) => d[0]))
            : dims.reduce((t, d) => t + d[0], 0),
        h = grid
          ? Math.ceil(files.length / cols) * size
          : vertical
            ? dims.reduce((t, d) => t + d[1], 0)
            : Math.max(...dims.map((d) => d[1]));
      const ctx = canvas(w, h);
      let offset = 0;
      if (layout === 'grid') {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#152942';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
      }
      for (const [i, f] of files.entries()) {
        const im = await load(f);
        try {
          if (grid) {
            const x = (i % cols) * size,
              y = Math.floor(i / cols) * size,
              pad = layout === 'grid' ? Math.min(size / 8, 12) : 0;
            place(ctx, im, x + pad, y + pad, size - pad * 2, size - pad * 3, true);
            if (pad) ctx.fillText(f.name, x + size / 2, y + size - 5, size - pad * 2);
          } else {
            ctx.drawImage(im, vertical ? 0 : offset, vertical ? offset : 0);
            offset += vertical ? im.height : im.width;
          }
        } finally {
          im.close();
        }
      }
      return png(ctx, 'assemblage.png');
    },
  });
}
actions.push({
  name: 'Convertir et redimensionner en lot',
  family: 'Images',
  files: 'image/*',
  multiple: true,
  noText: true,
  fields: [
    select('Format', 'webp', 'jpeg', 'png'),
    n('Côté maximal (px)', 1920),
    n('Qualité hors PNG (%)', 85),
    select('Rotation horaire', '0', '90', '180', '270'),
    select('Recadrage', 'Original', 'Carré', '16:9', '4:3'),
  ],
  async run(_, [type, w, q, r, crop], files) {
    if (!files.length || files.length > 200) throw Error('Choisissez de 1 à 200 images.');
    const size = bounded(w, 1, 16384),
      quality = bounded(q, 1, 100) / 100,
      parts: Record<string, Uint8Array> = {};
    let total = 0;
    for (const [i, f] of files.entries()) {
      const img = await load(f);
      try {
        const ratio =
          crop === '16:9' ? 16 / 9 : crop === '4:3' ? 4 / 3 : crop === 'Carré' ? 1 : img.width / img.height;
        const width = Math.min(img.width, img.height * ratio, size, size * ratio),
          height = width / ratio,
          rotate = +r % 180 !== 0,
          ctx = canvas(rotate ? height : width, rotate ? width : height);
        if (type === 'jpeg') {
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        }
        ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
        ctx.rotate((+r * Math.PI) / 180);
        place(ctx, img, -width / 2, -height / 2, width, height);
        const data = await encode(ctx, 'image/' + type, quality);
        total += data.length;
        if (total > 120_000_000) throw Error('Archive supérieure à 120 Mo.');
        parts[i + 1 + '-' + f.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}0-9_-]+/gu, '_') + '.' + type] =
          data;
      } finally {
        img.close();
      }
    }
    return archive(parts, 'images');
  },
});

imageTool('Nettoyer les métadonnées EXIF', [], (img) => {
  const ctx = canvas(img.width, img.height);
  ctx.drawImage(img, 0, 0);
  return png(
    ctx,
    'image-sans-exif.png',
    'Copie PNG à partir des pixels visibles. Seule la première image des animations est conservée.',
  );
});
actions.push({
  name: 'Lire les métadonnées EXIF et GPS',
  family: 'Images',
  files: '.jpg,.jpeg,.png,.tif,.tiff,.heic,.avif,.webp',
  noText: true,
  async run(_, _values, [f]) {
    const { parse } = await import('exifr');
    const tags = await parse(f, { gps: true, exif: true, jfif: true, ihdr: true, iptc: true });
    return tags
      ? JSON.stringify(tags, (_k, v) => (v instanceof Uint8Array ? v.length + ' octets' : v), 2)
      : 'Aucune métadonnée reconnue.';
  },
});
imageTool('Image vers Base64', [], async (_img, _v, f) => {
  if (f.size > 4_000_000) throw Error('Choisissez une image de moins de 4 Mo.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return 'data:' + (f.type || 'application/octet-stream') + ';base64,' + btoa(binary);
});
imageTool(
  'Édition photo et recadrage',
  [
    n('Marge gauche (%)', 0),
    n('Marge droite (%)', 0),
    n('Marge haute (%)', 0),
    n('Marge basse (%)', 0),
    n('Luminosité (%)', 100),
    n('Contraste (%)', 100),
    n('Saturation (%)', 100),
    n('Rotation (°)', 0),
    field('Texte facultatif', ''),
    color('Texte', '#ffffff'),
  ],
  (img, [l, r, t, b, light, contrast, saturation, angle, label, ink]) => {
    const x = (bounded(l, 0, 99) / 100) * img.width,
      y = (bounded(t, 0, 99) / 100) * img.height,
      w = img.width * (1 - bounded(r, 0, 99) / 100) - x,
      h = img.height * (1 - bounded(b, 0, 99) / 100) - y;
    const crop = canvas(w, h);
    crop.drawImage(img, x, y, w, h, 0, 0, w, h);
    const rad = (bounded(angle, -360, 360) * Math.PI) / 180,
      cs = Math.abs(Math.cos(rad)),
      sn = Math.abs(Math.sin(rad));
    const ctx = canvas(w * cs + h * sn, w * sn + h * cs);
    ctx.save();
    ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.rotate(rad);
    ctx.filter =
      'brightness(' +
      bounded(light, 0, 300) +
      '%) contrast(' +
      bounded(contrast, 0, 300) +
      '%) saturate(' +
      bounded(saturation, 0, 300) +
      '%)';
    ctx.drawImage(crop.canvas, -w / 2, -h / 2);
    ctx.restore();
    if (label) caption(ctx, label, ctx.canvas.height * 0.8, Math.min(w, h) * 0.08, ink);
    return png(ctx);
  },
);
actions.push({
  name: 'Superposer des calques',
  family: 'Images',
  files: 'image/*',
  multiple: true,
  noText: true,
  fields: [
    n('Opacité des calques (%)', 70),
    select('Fusion', 'Normale', 'Produit', 'Écran', 'Superposition', 'Différence'),
    n('Largeur des calques (%)', 100),
    n('Centre X (%)', 50),
    n('Centre Y (%)', 50),
  ],
  async run(_, [alpha, mode, size, x, y], files) {
    if (files.length < 2) throw Error('Choisissez un fond et au moins un calque.');
    const bg = await load(files[0]);
    const { width: w, height: h } = bg;
    const ctx = canvas(w, h);
    ctx.drawImage(bg, 0, 0);
    bg.close();
    const modes: Record<string, GlobalCompositeOperation> = {
      Normale: 'source-over',
      Produit: 'multiply',
      Écran: 'screen',
      Superposition: 'overlay',
      Différence: 'difference',
    };
    ctx.globalCompositeOperation = modes[mode];
    ctx.globalAlpha = bounded(alpha, 0, 100) / 100;
    for (const f of files.slice(1)) {
      const im = await load(f);
      try {
        const a = (w * bounded(size, 1, 200)) / 100,
          b = (a * im.height) / im.width;
        ctx.drawImage(
          im,
          (w * bounded(x, 0, 100)) / 100 - a / 2,
          (h * bounded(y, 0, 100)) / 100 - b / 2,
          a,
          b,
        );
      } finally {
        im.close();
      }
    }
    return png(ctx);
  },
});
for (const [name, type] of [
  ['Compression JPEG avec aperçu', 'jpeg'],
  ['Optimisation WebP avec aperçu', 'webp'],
]) {
  imageTool(name, [n('Qualité (%)', 80), n('Côté maximal (px)', 2400)], async (img, [q, m], f) => {
    const k = Math.min(1, bounded(m, 1, 16384) / Math.max(img.width, img.height)),
      ctx = canvas(k * img.width, k * img.height);
    if (type === 'jpeg') {
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
    const bytes = await encode(ctx, 'image/' + type, bounded(q, 1, 100) / 100);
    return {
      text: f.size + ' → ' + bytes.length + ' octets',
      filename: 'image.' + type,
      blob: new Blob([bytes], { type: 'image/' + type }),
    };
  });
}

actions.push({
  name: 'Créer un GIF animé',
  family: 'Images',
  files: 'image/*',
  multiple: true,
  noText: true,
  fields: [
    n('Largeur (px)', 480),
    n('Hauteur (px)', 360),
    n('Durée par image (ms)', 250),
    color('Fond', '#ffffff'),
  ],
  async run(_, [x, y, d, bg], files) {
    const w = Math.round(bounded(x, 1, 2048)),
      h = Math.round(bounded(y, 1, 2048)),
      delay = bounded(d, 20, 60000);
    if (files.length < 2 || files.length > 300 || files.length * w * h > 60e6)
      throw Error('Choisissez de 2 à 300 images et limitez le total à 60 mégapixels.');
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
    const gif = GIFEncoder(),
      ctx = canvas(w, h);
    for (const f of files) {
      const img = await load(f);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      place(ctx, img, 0, 0, w, h, true);
      img.close();
      const data = ctx.getImageData(0, 0, w, h).data,
        palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay });
    }
    gif.finish();
    return {
      blob: new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' }),
      filename: 'animation.gif',
    };
  },
});
actions.push({
  name: 'Extraire les images d’un GIF',
  family: 'Médias',
  files: 'image/gif',
  noText: true,
  async run(_, _v, [f]) {
    if (typeof ImageDecoder === 'undefined')
      throw Error('Décodage des animations indisponible sur ce système.');
    const decoder = new ImageDecoder({ type: 'image/gif', data: await f.arrayBuffer() });
    try {
      await decoder.tracks.ready;
      const count = decoder.tracks.selectedTrack?.frameCount;
      if (!count || count > 500) throw Error('Choisissez un GIF de 1 à 500 images.');
      const data: Record<string, Uint8Array> = {};
      let ctx: Context | undefined,
        total = 0;
      for (let i = 0; i < count; i++) {
        const { image } = await decoder.decode({ frameIndex: i });
        try {
          if (!ctx) ctx = canvas(image.displayWidth, image.displayHeight);
          const { width: w, height: h } = ctx.canvas;
          if (w * h * count > 100e6) throw Error('Animation supérieure à 100 mégapixels.');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(image, 0, 0);
          const bytes = await encode(ctx);
          total += bytes.length;
          if (total > 120e6) throw Error('Archive supérieure à 120 Mo.');
          data['image-' + String(i + 1).padStart(3, '0') + '.png'] = bytes;
        } finally {
          image.close();
        }
      }
      return archive(data, 'images');
    } finally {
      decoder.close();
    }
  },
});
actions.push({
  name: 'Capturer écran, caméra ou micro',
  family: 'Médias',
  hint: 'Enregistreur, photo webcam et dictaphone',
  run: () => {
    throw Error('Utilisez la vue de capture dédiée.');
  },
});

for (const [name, files] of [
  ['HEIC et HEIF vers JPG ou PNG', '.heic,.heif'],
  ['AVIF vers PNG ou JPG', '.avif'],
]) {
  actions.push({
    name,
    family: 'Images',
    files,
    noText: true,
    fields: [
      name.startsWith('HEIC') ? select('Format', 'JPG', 'PNG') : select('Format', 'PNG', 'JPG'),
      n('Qualité JPG (%)', 90),
      color('Fond JPG', '#ffffff'),
    ],
    hint: 'Conversion de la première image. Le PNG conserve les zones transparentes.',
    async run(_, [format, q, bg], [file]) {
      const img = await load(file);
      try {
        const w = img.width,
          h = img.height,
          ctx = canvas(w, h);
        if (format === 'JPG') {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0);
        if (format === 'PNG') return png(ctx);
        const data = await encode(ctx, 'image/jpeg', bounded(q, 1, 100) / 100);
        return { blob: new Blob([data], { type: 'image/jpeg' }), filename: 'image.jpg' };
      } finally {
        img.close();
      }
    },
  });
}
actions.push({
  name: 'Image d’un GIF vers PNG',
  family: 'Images',
  files: 'image/gif',
  noText: true,
  fields: [n('Numéro de l’image', 1)],
  async run(_, [v], [f]) {
    const index = Math.floor(bounded(v, 1, 10000)) - 1;
    if (typeof ImageDecoder === 'undefined') {
      if (index !== 0) throw Error('Seule la première image est accessible sur ce système.');
      const img = await load(f);
      try {
        const ctx = canvas(img.width, img.height);
        ctx.drawImage(img, 0, 0);
        return png(ctx);
      } finally {
        img.close();
      }
    }
    const decoder = new ImageDecoder({ type: 'image/gif', data: await f.arrayBuffer() });
    try {
      await decoder.tracks.ready;
      const count = decoder.tracks.selectedTrack?.frameCount;
      if (!count || index >= count)
        throw Error('Numéro invalide. Ce GIF contient ' + (count || 0) + ' images.');
      const { image } = await decoder.decode({ frameIndex: index });
      try {
        const ctx = canvas(image.displayWidth, image.displayHeight);
        ctx.drawImage(image, 0, 0);
        return png(ctx, 'image-' + (index + 1) + '.png', 'Image ' + (index + 1) + ' sur ' + count);
      } finally {
        image.close();
      }
    } finally {
      decoder.close();
    }
  },
});
actions.push({
  name: 'Dessin pixel par pixel',
  family: 'Images',
  hint: 'Pixel art, grille, pipette et export PNG',
  run: () => {
    throw Error('Utilisez la vue de dessin dédiée.');
  },
});
