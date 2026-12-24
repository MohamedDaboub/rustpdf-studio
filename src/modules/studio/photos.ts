import { field, select, type Action } from './types';

export const formats = 'image/png,image/jpeg,image/webp,image/bmp,image/avif';

export async function decode(file: File) {
  if (file.size > 64 * 1024 * 1024) throw Error(file.name + ' dépasse 64 Mo.');
  const image = await createImageBitmap(file).catch(() => {
    throw Error('Image non lisible — ' + file.name);
  });
  if (image.width * image.height > 24_000_000 || Math.max(image.width, image.height) > 16384) {
    image.close();
    throw Error(file.name + ' dépasse 24 mégapixels ou 16 384 px par côté.');
  }
  return image;
}

export function encode(canvas: HTMLCanvasElement, type = 'image/png', quality = 1) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.type === type ? resolve(blob) : reject(Error('Format de sortie indisponible.')),
      type,
      quality,
    ),
  );
}

type Operation = 'recadrage' | 'rotation' | 'compression';
function percent(value: string, min: number) {
  if (!value.trim() || !Number.isFinite(+value) || +value < min || +value > 100)
    throw Error('Pourcentage attendu entre ' + min + ' et 100.');
  return +value / 100;
}

async function batch(op: Operation, values: string[], files: File[]) {
  if (!files.length || files.length > 200) throw Error('Choisissez entre 1 et 200 photos.');
  const { zipSync } = await import('fflate');
  const archive: Record<string, Uint8Array> = {};
  const report: string[] = [];
  let bytes = 0;
  for (const [i, file] of files.entries()) {
    const image = await decode(file);
    const canvas = document.createElement('canvas');
    try {
      let { width: w, height: h } = image;
      let x = 0,
        y = 0,
        degrees = 0;
      if (op === 'recadrage') {
        const [left, top, right, bottom] = values.map((v) => percent(v, 0));
        if (left + right >= 1 || top + bottom >= 1)
          throw Error('Réduisez les marges pour conserver une zone visible.');
        x = Math.floor(left * w);
        y = Math.floor(top * h);
        w -= x + Math.floor(right * w);
        h -= y + Math.floor(bottom * h);
      }
      if (op === 'rotation') degrees = Number.parseInt(values[0], 10);
      const swap = degrees % 180 !== 0;
      canvas.width = swap ? h : w;
      canvas.height = swap ? w : h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('Mémoire insuffisante.');
      const compress = op === 'compression';
      const ext = compress ? (values[0] === 'JPEG' ? 'jpg' : 'webp') : 'png';
      if (ext === 'jpg') {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((degrees * Math.PI) / 180);
      ctx.drawImage(image, x, y, w, h, -w / 2, -h / 2, w, h);
      const blob = await encode(
        canvas,
        ext === 'jpg' ? 'image/jpeg' : 'image/' + ext,
        compress ? percent(values[1], 1) : 1,
      );
      bytes += blob.size;
      if (bytes > 192 * 1024 * 1024)
        throw Error('Sortie supérieure à 192 Mo. Traitez les photos par groupes plus petits.');
      const base = file.name
        .replace(/\.[^.]*$/, '')
        .replace(/[^\p{L}\p{N}_. -]/gu, '_')
        .slice(0, 100);
      const name = String(i + 1).padStart(3, '0') + '-' + base + '.' + ext;
      archive[name] = new Uint8Array(await blob.arrayBuffer());
      report.push(
        name +
          ' · ' +
          canvas.width +
          ' × ' +
          canvas.height +
          ' px · ' +
          file.size.toLocaleString('fr') +
          ' → ' +
          blob.size.toLocaleString('fr') +
          ' octets',
      );
    } finally {
      image.close();
      canvas.width = 0;
    }
  }
  const blob = new Blob([zipSync(archive, { level: 0 })], {
    type: 'application/zip',
  });
  return { blob, filename: op + '.zip', text: report.join('\n') };
}

const common = {
  family: 'Images',
  files: formats,
  noText: true,
  multiple: true,
} as const;
export const actions: Action[] = [
  {
    family: 'Images',
    name: 'Éditeur de calques',
    hint: 'Montage photo, déplacement, transparence, redimensionnement et retouche au tampon de duplication.',
    run: () => '',
  },
  {
    ...common,
    name: 'Recadrer des photos en lot',
    hint: 'Retirez un pourcentage sur chaque bord de chaque image. Export PNG dans une archive ZIP.',
    fields: ['Gauche', 'Haut', 'Droite', 'Bas'].map((edge) => field(edge + ' (%)', '5', 'number')),
    run: (_, v, f) => batch('recadrage', v, f),
  },
  {
    ...common,
    name: 'Rotation de photos en lot',
    hint: 'Rotation dans le sens horaire. Export PNG dans une archive ZIP.',
    fields: [select('Rotation', '90°', '180°', '270°')],
    run: (_, v, f) => batch('rotation', v, f),
  },
  {
    ...common,
    name: 'Compresser des photos en lot',
    hint: 'Réencodage avec perte en ZIP. Le JPEG remplace la transparence par du blanc. Vérifiez le poids obtenu pour chaque image.',
    fields: [select('Format', 'WebP', 'JPEG'), field('Qualité (%)', '78', 'number')],
    run: (_, v, f) => batch('compression', v, f),
  },
];
