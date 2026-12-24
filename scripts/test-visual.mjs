import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
// Vite transforms the actual TypeScript and Svelte units used in production.
const server = await createServer({
  cacheDir: 'node_modules/.vite-visual-tests',
  server: { port: 37212, host: '127.0.0.1', strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: true,
    include: ['svelte', 'fflate', 'exifr', 'gifenc', 'svgo/browser', 'heic-to/csp', '@tauri-apps/api/core'],
  },
  plugins: [
    {
      name: 'capture-test',
      resolveId(id) {
        if (id === '/capture-test.js') return id;
      },
      load(id) {
        if (id === '/capture-test.js')
          return "import {mount} from 'svelte';import Capture from '/src/modules/studio/Capture.svelte';mount(Capture,{target:document.body});";
      },
    },
  ],
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route('**/test.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }),
  );
  await page.goto(server.resolvedUrls.local[0] + 'test.html');
  const font = (
    await readFile('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2')
  ).toString('base64');
  const out = await page.evaluate(async (font) => {
    const { actions } = await import('/src/modules/studio/visual.ts');
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3366dd';
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = '#eee';
    ctx.fillRect(160, 160, 320, 260);
    const file = new File([await new Promise((r) => c.toBlob(r))], 'Demo.png', { type: 'image/png' });
    const generator = actions.find((a) => a.name === 'Générateur de tonalité');
    const sound = new File(
      [
        (
          await generator.run(
            '',
            generator.fields.map((f) => f.value),
            [],
          )
        ).blob,
      ],
      'demo.wav',
      { type: 'audio/wav' },
    );
    const svg = new File(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="120"><circle cx="20" cy="50" r="15" /></svg>',
      ],
      'source.svg',
      { type: 'image/svg+xml' },
    );
    const typeface = new File([Uint8Array.from(atob(font), (x) => x.charCodeAt(0))], 'demo.woff2');
    const failures = [],
      families = {};
    let gif;
    for (const item of actions) {
      families[item.family] = 1 + (families[item.family] || 0);
      if (['Capturer écran, caméra ou micro', 'Dessin pixel par pixel'].includes(item.name)) continue;
      try {
        const files =
          item.files === 'image/gif'
            ? [gif]
            : item.multiple
              ? [file, file]
              : item.files === 'audio/*'
                ? [sound]
                : item.files?.includes('ttf')
                  ? [typeface]
                  : item.name.includes('SVG')
                    ? [svg]
                    : [file];
        const result = await item.run('', item.fields?.map((f) => f.value) || [], files);
        if (!result || (!result.blob && !result.text && typeof result !== 'string')) throw Error('empty');
        if (result.blob) {
          if (!result.blob.size) throw Error('empty blob');
          if (result.blob.type === 'image/gif')
            gif = new File([result.blob], 'test.gif', { type: 'image/gif' });
          if (result.blob.type === 'application/zip') {
            const d = new Uint8Array(await result.blob.arrayBuffer());
            if (d[0] !== 80 || d[1] !== 75) throw Error('ZIP signature');
          }
          if (result.blob.type.startsWith('image/') && result.blob.type !== 'image/x-icon') {
            let im;
            if (result.blob.type === 'image/svg+xml') {
              const img = new Image();
              img.src = URL.createObjectURL(result.blob);
              await img.decode();
              im = await createImageBitmap(img);
              URL.revokeObjectURL(img.src);
            } else im = await createImageBitmap(result.blob);
            if (item.name === 'Niveaux de gris') {
              ctx.drawImage(im, 0, 0);
              const [r, g, b] = ctx.getImageData(5, 5, 1, 1).data;
              if (r !== g || g !== b || r === 0 || r === 255) throw Error('Incorrect gray value');
            }
            if (item.name === 'Publication Instagram' && (im.width !== 1080 || im.height !== 1080))
              throw Error('Incorrect social image dimensions');
            im.close();
          }
          if (result.blob.type === 'audio/wav') {
            const audio = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(
              await result.blob.arrayBuffer(),
            );
            if (!audio.duration) throw Error('Invalid WAV');
            if (item.name === 'Générateur de tonalité') {
              const data = audio.getChannelData(0);
              let transitions = 0;
              for (let i = 1; i < 44100; i++) if (data[i - 1] <= 0 && data[i] > 0) transitions++;
              if (Math.abs(transitions - 440) > 1) throw Error('Incorrect frequency');
            }
          }
        }
      } catch (e) {
        failures.push([item.name, String(e), e.stack?.slice(0, 180)]);
      }
    }
    return { families, failures };
  }, font);
  console.log(out);
  assert.deepEqual(out.failures, []);
  // Only generated samples and canvas frames. Never request a real capture device.
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    let frame = 0;
    setInterval(() => {
      ctx.fillStyle = frame++ % 2 ? '#362758' : '#817585';
      ctx.fillRect(0, 0, 320, 240);
    }, 50);
    let audio;
    window.fakeTracks = [];
    const keep = (stream) => {
      window.fakeTracks.push(...stream.getTracks());
      return stream;
    };
    const camera = () => keep(canvas.captureStream(12));
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        async getDisplayMedia() {
          return camera();
        },
        async getUserMedia({ video }) {
          if (video) return camera();
          audio = new AudioContext();
          await audio.resume();
          const dest = audio.createMediaStreamDestination();
          const oscillator = audio.createOscillator();
          oscillator.connect(dest);
          oscillator.start();
          return keep(dest.stream);
        },
      },
    });
    await import('/capture-test.js');
  });
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  for (const mode of ['Photo', 'Micro', 'Caméra', 'Écran']) {
    await click(mode);
    if (mode === 'Photo') {
      await click('Ouvrir la caméra');
      await click('Prendre la photo');
    } else {
      await click('Démarrer l’enregistrement');
      await page.getByText('Enregistrement ·', { exact: false }).waitFor();
      await page.waitForTimeout(740);
      await click('Arrêter');
    }
    const download = page.waitForEvent('download');
    await click('Enregistrer');
    assert.equal((await download).suggestedFilename(), mode === 'Photo' ? 'photo.png' : 'capture.webm');
    assert.equal(await page.evaluate(() => window.fakeTracks.every((t) => t.readyState === 'ended')), true);
    await click('Effacer et recommencer');
  }
  console.log('Photo, audio, caméra et écran simulés OK.');
} finally {
  await browser?.close();
  await server.close();
}
