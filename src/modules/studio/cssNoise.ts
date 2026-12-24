import { field, select, type Action } from './types';
import { decode } from './photos';

function css(canvas: HTMLCanvasElement, mode: string) {
  const src = canvas.toDataURL('image/png');
  if (!src.startsWith('data:image/png;base64,') || src.length > 8_000_000)
    throw Error('Texture trop volumineuse pour une feuille CSS.');
  const text =
    '.texture {\n  background-image: url("' +
    src +
    '");\n  background-repeat: ' +
    (mode === 'Mosaïque' ? 'repeat' : 'no-repeat') +
    ';\n  background-position: center;\n  background-size: ' +
    (mode === 'Mosaïque' ? 'auto' : 'cover') +
    ';\n}\n';
  return { text, filename: 'texture.css', blob: new Blob([text], { type: 'text/css;charset=utf-8' }) };
}
const mode = select('Disposition', 'Mosaïque', 'Couvrir');
export const actions: Action[] = [
  {
    family: 'Design',
    name: 'Générer du bruit en CSS',
    hint: 'Générez une texture PNG intégrée à la classe .texture. La même graine reproduit le même grain.',
    noText: true,
    fields: [
      field('Fond', '#e1e4eb', 'color'),
      field('Intensité (%)', '25', 'number'),
      field('Opacité (%)', '100', 'number'),
      select('Taille (px)', '128', '64', '256', '512'),
      field('Graine entière', '42', 'number'),
      mode,
    ],
    run(_, [color, amount, opacity, size, seed, layout]) {
      if (
        !/^#[a-f0-9]{6}$/i.test(color) ||
        ![amount, opacity].every((s) => s.trim() && +s >= 0 && +s <= 100) ||
        !seed.trim() ||
        !Number.isSafeInteger(+seed) ||
        !['64', '128', '256', '512'].includes(size)
      )
        throw Error('Vérifiez les pourcentages de 0 à 100 et la graine entière.');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = +size;
      const ctx = canvas.getContext('2d')!;
      const image = ctx.createImageData(+size, +size);
      const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
      let state = +seed >>> 0;
      for (let i = 0; i < image.data.length; i += 4) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const delta = (state / 4294967296 - 0.5) * +amount * 2.55;
        for (let k = 0; k < 3; k++) image.data[i + k] = rgb[k] + delta;
        image.data[i + 3] = (255 * +opacity) / 100;
      }
      ctx.putImageData(image, 0, 0);
      return css(canvas, layout);
    },
  },
  {
    family: 'Design',
    name: 'Texture PNG vers CSS',
    hint: 'Intègre une image PNG dans un fichier CSS autonome. Utilisez la classe .texture. Les métadonnées sont supprimées.',
    noText: true,
    files: 'image/png',
    fields: [mode],
    async run(_, [layout], [file]) {
      const bytes = new Uint8Array(await file.slice(0, 24).arrayBuffer());
      if (bytes.length !== 24 || ![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v))
        throw Error('Choisissez une image PNG.');
      const view = new DataView(bytes.buffer);
      if (file.size > 8_000_000 || view.getUint32(16) * view.getUint32(20) > 4_000_000)
        throw Error('Limite de 8 Mo et 4 mégapixels.');
      const bitmap = await decode(file);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
        return css(canvas, layout);
      } finally {
        bitmap.close();
      }
    },
  },
];
