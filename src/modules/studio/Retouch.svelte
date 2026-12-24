<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ImagePlus, Paintbrush, Eraser, Undo2, Download, WandSparkles } from 'lucide-svelte';
  import { decode, encode, formats } from './photos';
  import { exportResult } from './export';

  type Point = { x: number; y: number };
  type Stroke = { points: Point[]; size: number; erase: boolean };
  let photo: HTMLCanvasElement;
  let mask: HTMLCanvasElement;
  let input: HTMLInputElement;
  let width = $state(0),
    height = $state(0),
    name = $state('');
  let zoom = $state(100),
    size = $state(32),
    erase = $state(false);
  let cursor = $state<Point>();
  let strokes = $state.raw<Stroke[]>([]);
  let active = $state<number>();
  let undo = $state.raw<{ x: number; y: number; image: ImageData }>();
  let busy = $state(false),
    message = $state(''),
    error = $state('');
  let method = $state('texture');
  let radius = $state(4);
  let reach = $state(64);
  let progress = $state(0);
  let worker = $state.raw<Worker>();
  let disposed = false;
  onDestroy(() => {
    disposed = true;
    worker?.terminate();
  });
  function context(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Canevas indisponible.');
    return ctx;
  }
  function clearMask() {
    context(mask).clearRect(0, 0, width, height);
    strokes = [];
    error = '';
    message = '';
  }
  async function load() {
    const file = input.files?.[0];
    input.value = '';
    if (!file || busy) return;
    busy = true;
    error = '';
    message = '';
    try {
      const image = await decode(file);
      try {
        if (disposed) return;
        width = photo.width = mask.width = image.width;
        height = photo.height = mask.height = image.height;
        context(photo).drawImage(image, 0, 0);
        name = file.name.replace(/\.[^.]+$/, '');
        undo = undefined;
        cursor = undefined;
        erase = false;
        zoom = 100;
        size = Math.max(2, Math.min(96, Math.round(width / 30)));
        clearMask();
      } finally {
        image.close();
      }
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  function paint(a: Point, b: Point, stroke: Stroke) {
    const ctx = context(mask);
    ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
    ctx.fillStyle = ctx.strokeStyle = '#ff5943';
    ctx.lineWidth = stroke.size;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (a === b) {
      ctx.arc(a.x, a.y, stroke.size / 2, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  function point(e: PointerEvent) {
    const r = mask.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * width) / r.width, y: ((e.clientY - r.top) * height) / r.height };
  }
  function begin(e: PointerEvent) {
    if (busy || active !== undefined || e.button !== 0) return;
    message = error = '';
    active = e.pointerId;
    mask.setPointerCapture(active);
    const p = (cursor = point(e));
    const stroke = { points: [p], size, erase };
    strokes = [...strokes, stroke];
    paint(p, p, stroke);
  }
  function move(e: PointerEvent) {
    cursor = point(e);
    if (active !== e.pointerId) return;
    const stroke = strokes[strokes.length - 1];
    paint(stroke.points[stroke.points.length - 1], cursor, stroke);
    stroke.points.push(cursor);
  }
  function finish(e: PointerEvent) {
    if (e.pointerId === active) active = undefined;
  }
  function revert() {
    error = message = '';
    if (strokes.length) {
      const retained = strokes.slice(0, -1);
      clearMask();
      for (const stroke of retained)
        stroke.points.forEach((p, i) => paint(stroke.points[Math.max(0, i - 1)], p, stroke));
      strokes = retained;
    } else if (undo) {
      context(photo).putImageData(undo.image, undo.x, undo.y);
      undo = undefined;
    }
  }
  function repair() {
    busy = true;
    progress = 0;
    error = message = '';
    try {
      let x = width,
        y = height,
        right = 0,
        bottom = 0;
      for (const stroke of strokes) {
        if (stroke.erase) continue;
        const pad = Math.ceil(stroke.size / 2) + (method === 'texture' ? reach + radius : 3);
        for (const p of stroke.points) {
          x = Math.min(x, p.x - pad);
          y = Math.min(y, p.y - pad);
          right = Math.max(right, p.x + pad);
          bottom = Math.max(bottom, p.y + pad);
        }
      }
      x = Math.max(0, Math.floor(x));
      y = Math.max(0, Math.floor(y));
      const w = Math.min(width, Math.ceil(right)) - x,
        h = Math.min(height, Math.ceil(bottom)) - y;
      if (w <= 0 || h <= 0) throw Error('Utilisez le pinceau pour sélectionner une zone.');
      if (w * h > 4_000_000)
        throw Error('Divisez la retouche en plusieurs zones proches de moins de 4 mégapixels.');
      const image = context(photo).getImageData(x, y, w, h);
      const paint = context(mask).getImageData(x, y, w, h);
      worker = new Worker(new URL('./retouch.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (typeof data.progress === 'number') {
          progress = data.progress;
          return;
        }
        worker?.terminate();
        worker = undefined;
        busy = false;
        if (data.error) {
          error = data.error;
          return;
        }
        context(photo).putImageData(data.image, x, y);
        undo = { x, y, image };
        clearMask();
        message = 'Correction appliquée. Vous pouvez annuler cette dernière correction.';
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = undefined;
        busy = false;
        error = 'Restauration impossible.';
      };
      worker.postMessage({ image, paint, method, radius, reach });
    } catch (e) {
      worker?.terminate();
      worker = undefined;
      busy = false;
      error = (e as Error).message;
    }
  }
  function cancel() {
    worker?.terminate();
    worker = undefined;
    busy = false;
    message = 'Correction annulée. La sélection est conservée.';
  }
  async function save() {
    busy = true;
    error = message = '';
    try {
      if (await exportResult(await encode(photo), name + '-retouche.png')) message = 'Image enregistrée.';
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<p>
  Peignez toute la marque à retirer sur votre image, en couvrant aussi ses bords. Travaillez par petites
  zones. Les détails masqués sont reconstitués à partir des alentours.
</p>
<input hidden type="file" accept={formats} bind:this={input} onchange={load} />
<div class="bar">
  <button class="btn btn-secondary" disabled={busy || active !== undefined} onclick={() => input.click()}>
    <ImagePlus size={16} />
    {width ? 'Changer d’image' : 'Choisir une image'}
  </button>
  {#if width}
    <span>{width} × {height} px</span>
    <button class="btn btn-secondary" disabled={busy || !!strokes.length} onclick={save}>
      <Download size={16} /> Exporter en PNG
    </button>
  {/if}
</div>
{#if width}
  <fieldset disabled={busy || active !== undefined}>
    <div class="bar">
      <button class="btn btn-secondary" aria-pressed={!erase} onclick={() => (erase = false)}>
        <Paintbrush size={15} /> Pinceau
      </button>
      <button class="btn btn-secondary" aria-pressed={erase} onclick={() => (erase = true)}>
        <Eraser size={15} /> Gomme
      </button>
      <label>Diamètre · {size} px <input type="range" min="1" max="300" bind:value={size} /></label>
      <label>Zoom · {zoom} % <input type="range" min="25" max="600" step="25" bind:value={zoom} /></label>
    </div>
    <div class="bar">
      <label>
        Méthode
        <select class="select" bind:value={method}>
          <option value="texture">Texture locale</option>
          <option value="smooth">Lissage</option>
        </select>
      </label>
      {#if method === 'texture'}
        <label>
          Taille des motifs
          <select class="select" bind:value={radius}>
            <option value={2}>Fin · 5 × 5 px</option>
            <option value={4}>Standard · 9 × 9 px</option>
            <option value={6}>Large · 13 × 13 px</option>
          </select>
        </label>
        <label>
          Recherche · {reach} px <input type="range" min="24" max="192" step="8" bind:value={reach} />
        </label>
      {/if}
    </div>
    <p>
      {method === 'texture'
        ? 'Les motifs voisins prolongent les lignes et les textures. Élargissez la recherche si la marque est épaisse.'
        : 'Le lissage prolonge progressivement les couleurs. Utilisez-le sur les fonds unis et les dégradés.'}
    </p>
    <div class="bar">
      <button class="btn btn-primary" disabled={!strokes.length} onclick={repair}>
        <WandSparkles size={16} /> Restaurer la zone
      </button>
      <button class="btn btn-secondary" disabled={!strokes.length && !undo} onclick={revert}>
        <Undo2 size={15} />
        {strokes.length ? 'Annuler le trait' : 'Annuler la correction'}
      </button>
      <button class="btn btn-secondary" disabled={!strokes.length} onclick={clearMask}>
        Effacer la sélection
      </button>
    </div>
  </fieldset>
{/if}
{#if worker}
  <div class="bar">
    <progress aria-label="Restauration" value={progress} max="100"></progress>
    <span>{progress} %</span>
    <button class="btn btn-secondary" onclick={cancel}>Arrêter</button>
  </div>
{:else if busy}<progress aria-label="Traitement"></progress>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if message}<p role="status">{message}</p>{/if}
<div class="viewport" hidden={!width}>
  <div class="board" style:width={zoom + '%'}>
    <canvas bind:this={photo}></canvas>
    <canvas
      class="mask"
      bind:this={mask}
      onpointerdown={begin}
      onpointermove={move}
      onpointerup={finish}
      onpointercancel={finish}
      onlostpointercapture={finish}
      onpointerleave={() => (cursor = undefined)}
    ></canvas>
    {#if cursor && width}
      <span
        class="cursor"
        style:left={(cursor.x / width) * 100 + '%'}
        style:top={(cursor.y / height) * 100 + '%'}
        style:width={(size / width) * 100 + '%'}
      ></span>
    {/if}
  </div>
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin: 14px 0;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  p,
  label,
  .bar span {
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.55;
  }
  p[role='alert'] {
    color: var(--danger, #dc4545);
  }
  input,
  select {
    display: block;
    accent-color: var(--accent);
  }
  button[aria-pressed='true'] {
    color: var(--accent);
    background: var(--accent-soft);
  }
  .viewport {
    max-height: 60vh;
    overflow: auto;
    background: var(--bg-surface);
    direction: ltr;
  }
  .board {
    position: relative;
    margin: auto;
    overflow: hidden;
    background: repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0/24px 24px;
  }
  canvas {
    display: block;
    width: 100%;
    max-width: none;
  }
  .mask {
    position: absolute;
    inset: 0;
    opacity: 0.54;
    touch-action: none;
    cursor: crosshair;
  }
  .cursor {
    position: absolute;
    pointer-events: none;
    aspect-ratio: 1;
    border: 1px solid white;
    box-shadow: 0 0 0 1px #222;
    border-radius: 50%;
    transform: translate(-50%, -50%);
  }
</style>
