import { decode, encode } from './photos';

type Placement = {
  name: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  visible: boolean;
};
type Frame = Placement & { image: ImageBitmap; retouched?: HTMLCanvasElement };
const manifestName = 'montage.json';
const format = 'RustPDF-Studio-Layers/1';
const maxBytes = 224 * 1024 * 1024;
const layerPath = (i: number) => 'layers/' + i + '.png';

function check(valid: unknown): asserts valid {
  if (!valid) throw Error('Projet de calques invalide, endommagé ou incompatible.');
}

function dimensions(width: number, height: number) {
  check(
    Number.isInteger(width) &&
      Number.isInteger(height) &&
      width > 0 &&
      height > 0 &&
      width <= 16384 &&
      height <= 16384 &&
      width * height <= 24_000_000,
  );
}

function placement(item: Placement): Placement {
  check(
    item && typeof item.name === 'string' && item.name.length <= 512 && typeof item.visible === 'boolean',
  );
  const { name, x, y, scale, opacity, visible } = item;
  check(
    [x, y, scale, opacity].every(Number.isFinite) &&
      Math.abs(x) <= 1e7 &&
      Math.abs(y) <= 1e7 &&
      scale >= 1 / 16384 &&
      scale <= 3 &&
      opacity >= 0 &&
      opacity <= 100,
  );
  return { name, x, y, scale, opacity, visible };
}

export async function saveProject(layers: Frame[], width: number, height: number, index: number) {
  const { strToU8, zipSync } = await import('fflate');
  const manifest = { format, width, height, index, layers: layers.map(placement) };
  const files: Record<string, Uint8Array> = { [manifestName]: strToU8(JSON.stringify(manifest)) };
  const scratch = document.createElement('canvas');
  for (const [i, layer] of layers.entries()) {
    if (!layer.retouched) {
      scratch.width = layer.image.width;
      scratch.height = layer.image.height;
      scratch.getContext('2d')!.drawImage(layer.image, 0, 0);
    }
    // Keep retouched pixels, never a hidden copy of the pre-retouch image.
    const png = await encode(layer.retouched ?? scratch);
    if (png.size > 64 * 1024 * 1024) throw Error('Un calque dépasse 64 Mo en PNG. Réduisez sa résolution.');
    files[layerPath(i)] = new Uint8Array(await png.arrayBuffer());
  }
  scratch.width = 0;
  const zip = new Uint8Array(zipSync(files, { level: 0 }));
  check(zip.length <= maxBytes);
  return new Blob([zip], { type: 'application/zip' });
}

export async function openProject(file: File) {
  check(file.size <= maxBytes);
  const { strFromU8, unzipSync } = await import('fflate');
  const names = new Set<string>();
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({ name, size, originalSize, compression }) {
      // The writer stores PNGs without a second compression pass. Refuse all
      // other methods and arbitrary paths before allocating entry contents.
      check(compression === 0 && size === originalSize && !names.has(name));
      check(
        name === manifestName
          ? size <= 131072
          : /^layers\/(?:[0-9]|1[0-9]|2[0-3])\.png$/.test(name) && size <= 64 * 1024 * 1024,
      );
      names.add(name);
      total += size;
      check(total <= maxBytes);
      return true;
    },
  });
  check(files[manifestName]);
  const meta = JSON.parse(strFromU8(files[manifestName]));
  check(meta?.format === format && Array.isArray(meta.layers));
  const { width, height, index } = meta;
  dimensions(width, height);
  check(
    meta.layers.length + 1 === names.size &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < meta.layers.length,
  );
  const layers: Frame[] = [];
  let pixels = 0;
  try {
    for (let i = 0; i < meta.layers.length; i++) {
      const item = placement(meta.layers[i]);
      const png = files[layerPath(i)];
      check(png && png.length >= 33);
      const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
      check(
        view.getUint32(0) === 0x89504e47 &&
          view.getUint32(4) === 0x0d0a1a0a &&
          view.getUint32(12) === 0x49484452,
      );
      const w = view.getUint32(16),
        h = view.getUint32(20);
      dimensions(w, h);
      pixels += w * h;
      check(pixels <= 48_000_000);
      const image = await decode(new File([new Uint8Array(png)], layerPath(i), { type: 'image/png' }));
      layers.push({ ...item, image });
      check(image.width === w && image.height === h);
    }
    return { width: Number(width), height: Number(height), index: Number(index), layers };
  } catch (e) {
    for (const layer of layers) layer.image.close();
    throw e;
  }
}
