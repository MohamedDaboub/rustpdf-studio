import { field } from './types';
import type { Action, Field, Output } from './types';
import { wav } from './sounds';

export const actions: Action[] = [];
const number = (label: string, value: number) => field(label, String(value), 'number');
function range(value: string, min: number, max: number) {
  if (!value.trim() || !Number.isFinite(+value) || +value < min || +value > max)
    throw Error('Valeur attendue entre ' + min + ' et ' + max + '.');
  return +value;
}
const describe = (file: File, seconds: number) =>
  [
    file.name,
    file.type || 'Type inconnu',
    file.size.toLocaleString('fr-FR') + ' octets',
    seconds.toFixed(3) + ' s',
    Math.round((file.size * 8) / seconds / 1000) + ' kbit/s en moyenne',
  ].join('\n');
const start = number('Début (s)', 0);
const duration = number('Durée (s, 0 pour aller à la fin)', 0);
function interval(seconds: number, from: string, span: string) {
  const offset = range(from, 0, seconds);
  if (offset >= seconds) throw Error('Le début doit précéder la fin du média.');
  return [offset, Math.min(range(span, 0, 1e9) || seconds, seconds - offset)];
}

// Keep the underlying media element detached and revoke its local URL on every exit.
function waitForMedia(media: HTMLMediaElement, event: 'loadedmetadata' | 'loadeddata' | 'seeked') {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(fail, 12000);
    function clean() {
      clearTimeout(timer);
      media.removeEventListener(event, ready);
      media.removeEventListener('error', fail);
    }
    function ready() {
      clean();
      resolve();
    }
    function fail() {
      clean();
      reject(Error('Média illisible ou codec indisponible. Essayez le module multimédia.'));
    }
    media.addEventListener(event, ready);
    media.addEventListener('error', fail);
  });
}
function videoAction(
  name: string,
  fields: Field[],
  fn: (video: HTMLVideoElement, values: string[], file: File) => Output | Promise<Output>,
) {
  actions.push({
    name,
    fields,
    family: 'Médias',
    files: 'video/*',
    noText: true,
    hint: 'Lecture locale avec les codecs disponibles sur cet appareil.',
    async run(_, values, [file]) {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      try {
        video.muted = true;
        video.preload = 'auto';
        const loaded = waitForMedia(video, 'loadeddata');
        video.src = url;
        await loaded;
        // Some WebM recorders omit the duration from the header.
        if (video.duration === Infinity) {
          await seek(video, 1e9);
          await seek(video, 0);
        }
        if (
          !video.videoWidth ||
          !video.videoHeight ||
          !(video.duration > 0) ||
          !Number.isFinite(video.duration)
        )
          throw Error('Dimensions ou durée vidéo indisponibles.');
        return await fn(video, values, file);
      } finally {
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(url);
      }
    },
  });
}
async function seek(video: HTMLMediaElement, time: number) {
  if (Math.abs(video.currentTime - time) < 0.00001) return;
  const ready = waitForMedia(video, 'seeked');
  video.currentTime = time;
  await ready;
}
function surface(width: number, height: number) {
  if (width * height > 16e6 || width > 8192 || height > 8192)
    throw Error('Dimensions trop grandes. Réduisez la résolution ou le nombre de miniatures.');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Surface de dessin indisponible.');
  return ctx;
}
function png(ctx: CanvasRenderingContext2D) {
  return new Promise<Blob>((resolve, reject) =>
    ctx.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('Export PNG impossible.')))),
  );
}
function scaled(v: HTMLVideoElement, bound: number) {
  const k = Math.min(1, bound / Math.max(v.videoWidth, v.videoHeight));
  return [Math.max(1, Math.round(v.videoWidth * k)), Math.max(1, Math.round(v.videoHeight * k))];
}
videoAction('Inspecter une vidéo', [], (v, _, file) =>
  [
    describe(file, v.duration),
    v.videoWidth + ' × ' + v.videoHeight + ' px',
    'Rapport largeur / hauteur ' + (v.videoWidth / v.videoHeight).toFixed(3),
    v.videoWidth === v.videoHeight ? 'Carré' : v.videoWidth > v.videoHeight ? 'Paysage' : 'Portrait',
  ].join('\n'),
);

videoAction('Capturer une image de vidéo', [number('Position (s)', 0)], async (v, [time]) => {
  const [offset] = interval(v.duration, time, '0');
  await seek(v, offset);
  const ctx = surface(v.videoWidth, v.videoHeight);
  ctx.drawImage(v, 0, 0);
  return {
    blob: await png(ctx),
    filename: 'capture-' + Math.round(offset * 1000) + 'ms.png',
  };
});

for (const sheet of [true, false]) {
  videoAction(
    sheet ? 'Planche de miniatures vidéo' : 'Extraire les images d’une vidéo en ZIP',
    [
      start,
      duration,
      number('Nombre d’images (1 à 64)', 12),
      number('Grand côté maximal (px)', sheet ? 320 : 1280),
      ...(sheet ? [number('Colonnes (1 à 8)', 4)] : []),
    ],
    async (v, [from, span, amount, bound, columns]) => {
      const [offset, len] = interval(v.duration, from, span);
      const count = Math.floor(range(amount, 1, 64));
      const cols = sheet ? Math.min(count, Math.floor(range(columns, 1, 8))) : 1;
      const [w, h] = scaled(v, range(bound, 80, 4096));
      if (!sheet && w * h * count > 32e6) throw Error('Limitez le total à 32 mégapixels.');
      const ctx = surface(w * cols, sheet ? (h + 24) * Math.ceil(count / cols) : h);
      const files: Record<string, Uint8Array> = {};
      ctx.fillStyle = '#13171e';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = 'white';
      ctx.font = '13px monospace';
      for (let i = 0; i < count; i++) {
        const t = offset + (len * i) / count;
        await seek(v, t);
        const x = sheet ? (i % cols) * w : 0,
          y = sheet ? Math.floor(i / cols) * (h + 24) : 0;
        if (!sheet) ctx.clearRect(0, 0, w, h);
        ctx.drawImage(v, x, y, w, h);
        if (sheet) ctx.fillText(t.toFixed(2) + ' s', x + 4, y + h + 16, w - 8);
        else
          files[String(i + 1).padStart(2, '0') + '-' + Math.round(t * 1000) + 'ms.png'] = new Uint8Array(
            await (await png(ctx)).arrayBuffer(),
          );
      }
      if (sheet) return { blob: await png(ctx), filename: 'miniatures.png' };
      const { zipSync } = await import('fflate');
      return {
        blob: new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
          type: 'application/zip',
        }),
        filename: 'captures.zip',
      };
    },
  );
}

videoAction(
  'Vidéo vers GIF animé',
  [
    start,
    number('Durée (1 à 15 s)', 3),
    number('Images par seconde', 10),
    number('Grand côté maximal (px)', 480),
  ],
  async (v, [from, span, fps, bound]) => {
    range(span, 1, 15);
    const [offset, len] = interval(v.duration, from, span);
    const count = Math.ceil(len * range(fps, 1, 25));
    const [w, h] = scaled(v, range(bound, 64, 1024));
    if (w * h * count > 24e6 || count > 240)
      throw Error('Limitez la séquence à 240 images et 24 mégapixels au total.');
    const ctx = surface(w, h);
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
    const gif = GIFEncoder();
    for (let i = 0; i < count; i++) {
      await seek(v, offset + (len * i) / count);
      ctx.drawImage(v, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      const palette = quantize(pixels, 256);
      const delay = Math.max(
        20,
        10 * (Math.round(((i + 1) * len * 100) / count) - Math.round((i * len * 100) / count)),
      );
      gif.writeFrame(applyPalette(pixels, palette), w, h, { palette, delay });
    }
    gif.finish();
    return {
      blob: new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' }),
      filename: 'sequence.gif',
      text: count + ' images · ' + w + ' × ' + h + ' px',
    };
  },
);

const hz = 44100;
type Tracks = Float32Array[];
function audioAction(
  name: string,
  fields: Field[],
  fn: (tracks: Tracks, values: string[], file: File) => Output | Promise<Output>,
  hint = '',
) {
  actions.push({
    name,
    fields,
    files: 'audio/*',
    family: 'Médias',
    noText: true,
    hint: hint + 'Audio mono ou stéréo, 90 s et 16 Mo maximum. Décodage à 44,1 kHz.',
    async run(_, values, [file]) {
      if (file.size > 16e6) throw Error('Limitez le fichier à 16 Mo.');
      // Check compressed clips before allocating a full PCM buffer.
      const audio = document.createElement('audio');
      const url = URL.createObjectURL(file);
      try {
        audio.preload = 'metadata';
        const loaded = waitForMedia(audio, 'loadedmetadata');
        audio.src = url;
        await loaded;
        if (audio.duration === Infinity) await seek(audio, 1e9);
        if (!(audio.duration > 0) || audio.duration > 90)
          throw Error('Durée audio inconnue ou supérieure à 90 secondes.');
      } finally {
        audio.removeAttribute('src');
        audio.load();
        URL.revokeObjectURL(url);
      }
      const ctx = new OfflineAudioContext(2, 1, hz);
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => {
        throw Error('Audio illisible ou codec indisponible.');
      });
      if (buffer.duration > 90 || !buffer.length || buffer.numberOfChannels > 2)
        throw Error('Utilisez un extrait mono ou stéréo de 90 secondes au maximum.');
      const tracks = Array.from({ length: buffer.numberOfChannels }, (_, ch) => buffer.getChannelData(ch));
      return fn(tracks, values, file);
    },
  });
}
const decibels = (x: number) => (x === 0 ? '−∞ dBFS' : (20 * Math.log10(x)).toFixed(2) + ' dBFS');
audioAction('Inspecter un son', [], (tracks, _, file) => {
  const len = tracks[0].length;
  return [
    describe(file, len / hz),
    tracks.length === 1 ? 'Mono' : 'Stéréo',
    len + ' échantillons par canal après décodage à 44,1 kHz',
    ...tracks.map((row, ch) => {
      let sum = 0,
        peak = 0;
      for (const sample of row) {
        sum += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      return (
        'Canal ' + (ch + 1) + ' · crête ' + decibels(peak) + ' · niveau RMS ' + decibels(Math.sqrt(sum / len))
      );
    }),
  ].join('\n');
});
audioAction('Régler le volume audio', [number('Gain (−60 à +24 dB)', -3)], (tracks, [db]) => {
  const gain = 10 ** (range(db, -60, 24) / 20);
  let clipped = 0;
  const out = wav(tracks.length, tracks[0].length, (i, ch) => {
    const sample = tracks[ch][i] * gain;
    if (Math.abs(sample) > 1) clipped++;
    return sample;
  });
  if (clipped && typeof out !== 'string')
    out.text += '\nAttention, ' + clipped + ' échantillons écrêtés. Réduisez le gain.';
  return out;
});
audioAction('Découper un extrait audio', [start, duration], (tracks, [from, span]) => {
  const [offset, len] = interval(tracks[0].length / hz, from, span);
  const first = Math.round(offset * hz),
    last = Math.round((offset + len) * hz);
  return wav(tracks.length, last - first, (i, ch) => tracks[ch][i + first]);
});

// Waveform similarity overlap-add. Pick the same alignment for both channels
// to preserve the stereo image. Search around the absolute source clock
// instead of accumulating offsets, so edits keep the requested duration.
async function stretch(tracks: Tracks, length: number) {
  const size = tracks[0].length;
  if (size === length) return tracks;
  const hop = 768;
  if (Math.min(size, length) < hop * 4) throw Error('Utilisez un extrait plus long (au moins 0,15 s).');
  const out = tracks.map(() => new Float32Array(length));
  const channel = tracks.length === 2 && !tracks[0].some((x) => Math.abs(x) > 1e-4) ? 1 : 0;
  const source = tracks[channel],
    dest = out[channel];
  for (let i = 0; i < length; i += hop) {
    const block = Math.min(2 * hop, length - i);
    const center = Math.min(size - block, Math.round((i * size) / length));
    let best = center;
    if (i > 0) {
      let score = 0;
      const low = Math.max(0, center - 512),
        high = Math.min(size - block, center + 512);
      function match(pos: number, step: number) {
        let dot = 0,
          power = 0;
        for (let j = 0; j < Math.min(block, hop); j += step) {
          const x = source[pos + j];
          dot += x * dest[i + j];
          power += x * x;
        }
        const quality = (dot / Math.sqrt(power + 1e-12)) * (1 - Math.abs(pos - center) * 0.00004);
        if (quality > score) {
          score = quality;
          best = pos;
        }
      }
      for (let pos = low; pos <= high; pos += 4) match(pos, 16);
      const rough = best;
      score = 0;
      for (let pos = Math.max(low, rough - 4); pos <= Math.min(high, rough + 4); pos++) match(pos, 2);
    }
    for (let ch = 0; ch < tracks.length; ch++) {
      const row = out[ch];
      for (let j = 0; j < block; j++) {
        const weight = i === 0 ? 1 : Math.min(1, j / hop);
        row[i + j] += weight * (tracks[ch][best + j] - row[i + j]);
      }
    }
    if (i % (hop * 128) === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return out;
}
const voice = 'Traitement adapté à la voix. Des artefacts sont possibles sur la musique. ';
audioAction(
  'Changer le tempo sans modifier la hauteur',
  [number('Tempo (%)', 125)],
  async (tracks, [percent]) => {
    const length = Math.round((tracks[0].length * 100) / range(percent, 50, 200));
    const out = await stretch(tracks, length);
    return wav(out.length, length, (i, ch) => out[ch][i]);
  },
  voice,
);
audioAction(
  'Transposer la hauteur à durée constante',
  [number('Demi-tons (−12 à +12)', 2)],
  async (tracks, [steps]) => {
    const ratio = 2 ** (range(steps, -12, 12) / 12);
    const length = tracks[0].length;
    const ctx = new OfflineAudioContext(tracks.length, Math.round(length / ratio), hz);
    const node = ctx.createBufferSource();
    const input = ctx.createBuffer(tracks.length, length, hz);
    tracks.forEach((row, ch) => input.getChannelData(ch).set(row));
    node.buffer = input;
    node.playbackRate.value = ratio;
    node.connect(ctx.destination);
    node.start();
    const pitched = await ctx.startRendering();
    const out = await stretch(
      tracks.map((_, ch) => pitched.getChannelData(ch)),
      length,
    );
    return wav(out.length, length, (i, ch) => out[ch][i]);
  },
  voice,
);
