import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const server = await createServer({
  cacheDir: 'node_modules/.vite-media-studio-tests',
  server: { port: 37219, host: '127.0.0.1', strictPort: false, hmr: false },
  optimizeDeps: { noDiscovery: true, include: ['fflate', 'gifenc'] },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const page = await browser.newPage();
  await page.route('**/test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body></body>',
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + 'test.html');
  const results = await page.evaluate(async () => {
    const { actions } = await import('/src/modules/studio/media.ts');
    const { sounds } = await import('/src/modules/studio/sounds.ts');
    const sound = new File([(await sounds[0].run('', ['2', '440', 'Sinus', '20'], [])).blob], 'demo.wav', {
      type: 'audio/wav',
    });
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(20);
    const recorder = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp8',
    });
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const saved = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = i < 10 ? 'red' : 'blue';
      ctx.fillRect(0, 0, 160, 90);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    recorder.stop();
    await saved;
    stream.getTracks().forEach((t) => t.stop());
    const video = new File(chunks, 'demo.webm', { type: 'video/webm' });
    const results = {};
    for (const action of actions) {
      const { name } = action;
      const args = action.fields.map((f) => f.value);
      if (name.startsWith('Transposer')) args[0] = '12';
      if (name.startsWith('Découper')) args.splice(0, 2, '0.5', '0.75');
      const output = await action.run('', args, [action.files === 'audio/*' ? sound : video]);
      if (typeof output === 'string') results[name] = output;
      else if (output.blob.type === 'audio/wav') {
        const samples = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(
          await output.blob.arrayBuffer(),
        );
        const row = samples.getChannelData(0);
        let cycles = 0,
          peak = 0;
        for (let i = 1; i < row.length; i++) {
          if (row[i - 1] < 0 && row[i] >= 0) cycles++;
          peak = Math.max(peak, Math.abs(row[i]));
        }
        results[name] = [samples.duration, Math.round(cycles / samples.duration), peak];
      } else if (output.blob.type === 'application/zip') {
        const { unzipSync } = await import('/node_modules/fflate/esm/browser.js');
        results[name] = Object.keys(unzipSync(new Uint8Array(await output.blob.arrayBuffer()))).length;
      } else if (output.blob.type === 'image/png') {
        const image = await createImageBitmap(output.blob);
        results[name] = [image.width, image.height];
        if (name.startsWith('Planche')) {
          canvas.width = image.width;
          canvas.height = image.height;
          ctx.drawImage(image, 0, 0);
          if (ctx.getImageData(10, 10, 1, 1).data[0] < 150 || ctx.getImageData(530, 250, 1, 1).data[2] < 150)
            throw Error('Mauvais ordre des miniatures.');
        }
        image.close();
      } else if (output.blob.type === 'image/gif') {
        const img = new Image();
        img.src = URL.createObjectURL(output.blob);
        await img.decode();
        results[name] = [img.width, img.height];
        URL.revokeObjectURL(img.src);
      }
    }
    return results;
  });
  console.log(results);
  assert.match(results['Inspecter une vidéo'], /160 × 90/);
  assert.match(results['Inspecter un son'], /Mono/);
  assert.deepEqual(results['Capturer une image de vidéo'], [160, 90]);
  assert.deepEqual(results['Planche de miniatures vidéo'], [640, 342]);
  assert.equal(results['Extraire les images d’une vidéo en ZIP'], 12);
  assert.deepEqual(results['Vidéo vers GIF animé'], [160, 90]);
  assert.equal(results['Découper un extrait audio'][0], 0.75);
  assert.ok(Math.abs(results['Régler le volume audio'][2] - 0.1416) < 0.001);
  const [length, frequency] = results['Changer le tempo sans modifier la hauteur'];
  assert.equal(length, 1.6);
  assert.ok(Math.abs(frequency - 440) < 4);
  const [pitched, tone] = results['Transposer la hauteur à durée constante'];
  assert.equal(pitched, 2);
  assert.ok(Math.abs(tone - 880) < 7);
} finally {
  await browser?.close();
  await server.close();
}
