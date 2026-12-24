import type { Action, Field, Output } from './types';
import { field, select } from './types';
export const sounds: Action[] = [];
const number = (label: string, x: number) => field(label, x + '', 'number');
const rate = 44100,
  tau = 2 * Math.PI;
function check(v: string, min: number, max: number) {
  if (v.trim() === '' || !Number.isFinite(+v) || +v < min || +v > max)
    throw Error('Valeur attendue entre ' + min + ' et ' + max + '.');
  return +v;
}
export function wav(channels: number, length: number, sample: (frame: number, ch: number) => number): Output {
  if (length < 1 || length * channels > 56_000_000)
    throw Error('Durée hors limites. Utilisez le module audio pour les fichiers longs.');
  const bytes = 2 * length * channels,
    buffer = new ArrayBuffer(44 + bytes),
    view = new DataView(buffer);
  function tag(name: string, offset: number) {
    for (let i = 0; i < name.length; i++) view.setUint8(offset + i, name.charCodeAt(i));
  }
  tag('RIFF', 0);
  view.setUint32(4, bytes + 36, true);
  tag('WAVEfmt ', 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  tag('data', 36);
  view.setUint32(40, bytes, true);
  let pos = 44;
  for (let i = 0; i < length; i++)
    for (let ch = 0; ch < channels; ch++) {
      view.setInt16(pos, Math.round(32767 * Math.max(-1, Math.min(1, sample(i, ch)))), true);
      pos += 2;
    }
  return {
    blob: new Blob([buffer], { type: 'audio/wav' }),
    filename: 'audio.wav',
    text: (length / rate).toFixed(2) + ' s · 44,1 kHz · PCM 16 bits · ' + channels + ' canal(aux)',
  };
}
function synth(
  name: string,
  fields: Field[],
  make: (v: string[], duration: number) => (t: number, ch: number) => number,
  stereo = false,
) {
  sounds.push({
    name,
    family: 'Médias',
    fields: [number('Durée (secondes)', 5), ...fields, number('Amplitude (%)', 15)],
    noText: true,
    run(_, [seconds, ...v]) {
      const duration = check(seconds, 0.01, 180),
        volume = check(v.pop()!, 0, 100) / 100,
        fn = make(v, duration);
      return wav(stereo ? 2 : 1, Math.round(rate * duration), (i, ch) => {
        const t = i / rate;
        return volume * fn(t, ch) * Math.min(1, t * 200, (duration - t) * 200);
      });
    },
  });
}
const hz = number('Fréquence (Hz)', 440);
synth(
  'Générateur de tonalité',
  [hz, select('Onde', 'Sinus', 'Carré', 'Triangle', 'Dent de scie')],
  ([x, kind]) => {
    const f = check(x, 1, 20000);
    return (t) => {
      const p = (f * t) % 1;
      return kind === 'Sinus'
        ? Math.sin(tau * p)
        : kind === 'Triangle'
          ? 4 * Math.abs(0.5 - p) - 1
          : kind === 'Carré'
            ? p < 0.5
              ? 1
              : -1
            : 2 * p - 1;
    };
  },
);
synth('Balayage de fréquence', [number('Départ (Hz)', 110), number('Arrivée (Hz)', 880)], ([x, y], s) => {
  const a = check(x, 1, 20000),
    k = (check(y, 1, 20000) - a) / s;
  return (t) => Math.sin(tau * (a * t + (k * t * t) / 2));
});
synth(
  'Battements binauraux',
  [hz, number('Écart (Hz)', 6)],
  ([x, d]) => {
    const a = check(x, 1, 18000),
      b = check(d, 0, 500);
    return (t, ch) => Math.sin(tau * t * (a + ch * b));
  },
  true,
);
synth('Métronome', [number('Tempo (bpm)', 96), number('Temps par mesure', 4)], ([x, n]) => {
  const beat = 60 / check(x, 20, 400),
    size = Math.round(check(n, 1, 32));
  return (t) =>
    Math.sin(tau * (Math.floor(t / beat) % size === 0 ? 1200 : 800) * (t % beat)) *
    Math.exp(-90 * (t % beat));
});
synth('Générateur de bruit', [select('Couleur', 'Blanc', 'Brun', 'Rose')], ([kind]) => {
  let last = 0;
  const rows = new Float32Array(14);
  let index = 1;
  return () => {
    const x = Math.random() * 2 - 1;
    if (kind === 'Blanc') return x;
    if (kind === 'Brun') {
      last = (last + x * 0.08) * 0.99;
      return last;
    }
    const k = Math.min(13, 31 - Math.clz32(index & -index));
    index++;
    last += x - rows[k];
    rows[k] = x;
    return last / 6;
  };
});
sounds.push({
  name: 'Tonalités DTMF',
  family: 'Médias',
  noText: true,
  fields: [field('Séquence', '123#'), number('Durée par touche (ms)', 180)],
  run(_, [keys, d]) {
    const pattern = '123A456B789C*0#D',
      values = Array.from(keys.toUpperCase(), (c) => pattern.indexOf(c));
    if (!values.length || values.length > 128 || values.includes(-1))
      throw Error('Utilisez 1 à 128 touches de 0 à 9, A à D, * ou #.');
    const s = check(d, 50, 1000) / 1000,
      tick = s + 0.06;
    return wav(1, Math.round(rate * tick * values.length), (i) => {
      const t = i / rate,
        u = t % tick,
        key = values[Math.floor(t / tick)];
      return u >= s
        ? 0
        : 0.1 *
            (Math.sin(tau * [697, 770, 852, 941][key >> 2] * u) +
              Math.sin(tau * [1209, 1336, 1477, 1633][key % 4] * u)) *
            Math.min(1, u * 200, (s - u) * 200);
    });
  },
});
function audio(
  name: string,
  fields: Field[],
  fn: (buffer: AudioBuffer, v: string[]) => Output | Promise<Output>,
) {
  sounds.push({
    name,
    family: 'Médias',
    files: 'audio/*',
    fields,
    noText: true,
    hint: 'Audio court, jusqu’à 10 minutes et 32 Mo. Traitement à 44,1 kHz.',
    async run(_, v, [f]) {
      if (!f || f.size > 32e6) throw Error('Sélectionnez un fichier audio de 32 Mo maximum.');
      const ctx = new OfflineAudioContext(2, 1, rate);
      const buffer = await ctx.decodeAudioData(await f.arrayBuffer());
      if (buffer.duration > 600 || buffer.length * buffer.numberOfChannels > 56_000_000)
        throw Error('Fichier trop long. Utilisez le module audio.');
      return fn(buffer, v);
    },
  });
}
function tracks(b: AudioBuffer) {
  return Array.from({ length: b.numberOfChannels }, (_, ch) => b.getChannelData(ch));
}
audio('Mixer en mono', [], (b) => {
  const c = tracks(b);
  return wav(1, b.length, (i) => c.reduce((x, k) => x + k[i], 0) / c.length);
});
audio('Inverser le son', [], (b) => {
  const c = tracks(b);
  return wav(c.length, b.length, (i, k) => c[k][b.length - i - 1]);
});
audio('Fondus audio', [number('Entrée (s)', 1), number('Sortie (s)', 1)], (b, [x, y]) => {
  const c = tracks(b),
    start = check(x, 0, 600) * rate,
    end = check(y, 0, 600) * rate;
  return wav(
    c.length,
    b.length,
    (i, k) => c[k][i] * Math.min(1, start ? i / start : 1, end ? (b.length - i - 1) / end : 1),
  );
});
audio('Normaliser le niveau de crête', [number('Crête (dBFS)', -2)], (b, [x]) => {
  const c = tracks(b);
  let max = 0;
  for (const row of c) for (const y of row) max = Math.max(max, Math.abs(y));
  const gain = 10 ** (check(x, -96, 0) / 20) / (max || 1);
  return wav(c.length, b.length, (i, k) => c[k][i] * gain);
});
audio('Retirer les silences aux extrémités', [number('Seuil (dBFS)', -50)], (b, [x]) => {
  const c = tracks(b),
    t = 10 ** (check(x, -96, 0) / 20);
  let start = 0,
    end = b.length;
  while (start < end && c.every((row) => Math.abs(row[start]) < t)) start++;
  while (end > start && c.every((row) => Math.abs(row[end - 1]) < t)) end--;
  if (start === end) throw Error('Aucun signal détecté à ce seuil.');
  return wav(c.length, end - start, (i, k) => c[k][i + start]);
});
audio('Vitesse et hauteur audio', [number('Demi-tons', 2)], (b, [x]) => {
  const c = tracks(b),
    speed = 2 ** (check(x, -24, 24) / 12);
  return wav(c.length, Math.floor(b.length / speed), (i, k) => {
    const p = i * speed,
      j = Math.floor(p),
      d = p - j;
    return c[k][j] * (1 - d) + c[k][Math.min(j + 1, b.length - 1)] * d;
  });
});
function graph(draw: (ctx: CanvasRenderingContext2D) => void, text: string): Promise<Output> {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 400;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#182038';
  ctx.fillRect(0, 0, 1200, 400);
  draw(ctx);
  return new Promise((resolve, reject) =>
    c.toBlob((blob) =>
      blob ? resolve({ blob, filename: 'analyse.png', text }) : reject(Error('Encodage impossible.')),
    ),
  );
}
audio('Forme d’onde audio', [field('Couleur', '#f4805a', 'color')], (b, [c]) => {
  const data = b.getChannelData(0);
  return graph(
    (ctx) => {
      ctx.fillStyle = c;
      for (let x = 0; x < 1200; x++) {
        let a = 0,
          z = 0;
        for (let i = Math.floor((x * b.length) / 1200); i < ((x + 1) * b.length) / 1200; i++) {
          a = Math.min(a, data[i]);
          z = Math.max(z, data[i]);
        }
        ctx.fillRect(x, 200 - z * 190, 1, Math.max(1, (z - a) * 190));
      }
    },
    'Premier canal · ' + b.duration.toFixed(3) + ' secondes',
  );
});
// Radix-2 Fourier transform of Hann-windowed blocks.
function spectrum(data: Float32Array, offset: number) {
  const N = 1024,
    real = new Float64Array(N),
    imag = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let j = 0;
    for (let k = 0; k < 10; k++) j = (j << 1) | ((i >> k) & 1);
    real[j] = (data[offset + i] || 0) * (0.5 - 0.5 * Math.cos((tau * i) / (N - 1)));
  }
  for (let step = 2; step <= N; step *= 2) {
    for (let k = 0; k < step / 2; k++) {
      const cos = Math.cos((-tau * k) / step),
        sin = Math.sin((-tau * k) / step);
      for (let i = k; i < N; i += step) {
        const j = i + step / 2,
          a = real[j] * cos - imag[j] * sin,
          b = real[j] * sin + imag[j] * cos;
        real[j] = real[i] - a;
        imag[j] = imag[i] - b;
        real[i] += a;
        imag[i] += b;
      }
    }
  }
  return real.slice(0, N / 2).map((v, i) => Math.hypot(v, imag[i]) / 256);
}
audio('Spectrogramme audio', [number('Fréquence maximale (Hz)', 11025)], (b, [x]) => {
  const hz = check(x, 44, 22050),
    samples = b.getChannelData(0);
  return graph(
    (ctx) => {
      const im = ctx.createImageData(1200, 400);
      for (let col = 0; col < 1200; col++) {
        const bins = spectrum(samples, Math.floor((col * Math.max(0, b.length - 1024)) / 1199));
        for (let row = 0; row < 400; row++) {
          const i = (col + (399 - row) * 1200) * 4,
            level = Math.max(
              0,
              1 + Math.log10(bins[Math.floor(((row / 400) * hz * 1024) / rate)] || 1e-8) / 4,
            );
          im.data[i] = 17 + level * 340;
          im.data[i + 1] = 20 + level * level * 220;
          im.data[i + 2] = 50 + level * 70;
          im.data[i + 3] = 255;
        }
      }
      ctx.putImageData(im, 0, 0);
    },
    'Premier canal · 0 à ' + hz + ' Hz de bas en haut · ' + b.duration.toFixed(2) + ' s · −80 à 0 dBFS',
  );
});
