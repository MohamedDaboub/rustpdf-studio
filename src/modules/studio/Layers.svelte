<script lang="ts">
  import { onDestroy } from 'svelte';
  import { exportResult } from './export';
  import { decode, encode, formats } from './photos';
  import { saveProject, openProject } from './layerProject';
  import { ArrowUp, ArrowDown, Trash2, Plus, Download, FolderOpen, Save } from 'lucide-svelte';

  type Point = { x: number; y: number };
  type Stroke = { path: Path2D; dx: number; dy: number };
  type Layer = Point & {
    name: string;
    image: ImageBitmap;
    scale: number;
    opacity: number;
    visible: boolean;
    edits: Stroke[];
    retouched?: HTMLCanvasElement;
  };
  let layers = $state<Layer[]>([]);
  let index = $state(0);
  let current = $derived(layers[index]);
  let canvas = $state<HTMLCanvasElement>()!;
  let input: HTMLInputElement;
  let projectInput: HTMLInputElement;
  let pending = $state<File>();
  let width = $state(0),
    height = $state(0);
  let busy = $state(false),
    error = $state(''),
    saved = $state(false);
  let mode = $state<'move' | 'source' | 'clone'>('move');
  let source = $state<Point>();
  let diameter = $state(36);
  let drag: Point | undefined, previous: Point | undefined;
  let disposed = false;
  let revision = $state(0);
  onDestroy(() => {
    disposed = true;
    for (const layer of layers) layer.image.close();
  });

  function choose(i: number) {
    index = i;
    mode = 'move';
    source = undefined;
    drag = previous = undefined;
    error = '';
  }
  function fit(layer: Layer) {
    layer.scale = Math.min(1, width / layer.image.width, height / layer.image.height);
    layer.x = Math.round((width - layer.image.width * layer.scale) / 2);
    layer.y = Math.round((height - layer.image.height * layer.scale) / 2);
  }
  async function add() {
    const files = Array.from(input.files ?? []);
    input.value = '';
    busy = true;
    error = '';
    try {
      for (const file of files) {
        const image = await decode(file);
        if (disposed) {
          image.close();
          return;
        }
        const total =
          layers.reduce((sum, l) => sum + l.image.width * l.image.height, 0) + image.width * image.height;
        if (total > 48_000_000 || layers.length >= 24) {
          image.close();
          throw Error('Limite du montage atteinte (48 mégapixels ou 24 calques).');
        }
        if (!layers.length) {
          width = image.width;
          height = image.height;
        }
        const layer: Layer = {
          name: file.name,
          image,
          scale: 1,
          opacity: 100,
          visible: true,
          x: 0,
          y: 0,
          edits: [],
        };
        fit(layer);
        layers.push(layer);
        choose(layers.length - 1);
      }
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  function reorder(step: number) {
    const next = index + step;
    const layer = current;
    layers.splice(index, 1);
    layers.splice(next, 0, layer);
    choose(next);
  }
  function remove() {
    current.image.close();
    layers.splice(index, 1);
    choose(Math.max(0, Math.min(index, layers.length - 1)));
  }
  function resize(value: number) {
    const ratio = value / 100;
    current.x += Math.round(((current.scale - ratio) * current.image.width) / 2);
    current.y += Math.round(((current.scale - ratio) * current.image.height) / 2);
    current.scale = ratio;
  }
  $effect(() => {
    // The retouch buffers change in place after a brush stroke.
    void revision;
    saved = false;
    if (!canvas || !layers.length) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    for (const l of layers)
      if (l.visible) {
        ctx.globalAlpha = l.opacity / 100;
        ctx.drawImage(l.retouched ?? l.image, l.x, l.y, l.image.width * l.scale, l.image.height * l.scale);
      }
    ctx.globalAlpha = 1;
  });
  function paint(stroke: Stroke) {
    const ctx = current.retouched!.getContext('2d')!;
    ctx.save();
    ctx.clip(stroke.path);
    ctx.drawImage(current.image, stroke.dx, stroke.dy);
    ctx.restore();
    revision++;
  }
  function undo() {
    current.edits.pop();
    if (!current.edits.length) {
      current.retouched = undefined;
      return;
    }
    const ctx = current.retouched!.getContext('2d')!;
    ctx.clearRect(0, 0, current.image.width, current.image.height);
    ctx.drawImage(current.image, 0, 0);
    current.edits.forEach(paint);
  }
  function point(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) * width) / r.width;
    const y = ((e.clientY - r.top) * height) / r.height;
    return mode === 'move'
      ? { x, y }
      : {
          x: (x - current.x) / current.scale,
          y: (y - current.y) / current.scale,
        };
  }
  function stamp(p: Point) {
    const stroke = current.edits.at(-1)!;
    const radius = diameter / 2 / current.scale;
    const a = previous ?? p;
    const dx = p.x - a.x,
      dy = p.y - a.y;
    const count = Math.max(1, Math.ceil((Math.hypot(dx, dy) / radius) * 2));
    const section = new Path2D();
    for (let i = 1; i <= count; i++) {
      const x = a.x + (dx * i) / count,
        y = a.y + (dy * i) / count;
      section.moveTo(x + radius, y);
      section.arc(x, y, radius, 0, 2 * Math.PI);
    }
    stroke.path.addPath(section);
    paint({ ...stroke, path: section });
    previous = p;
  }
  function start(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || !current.visible || busy) return;
    error = '';
    const p = point(e);
    if (mode === 'move') {
      drag = { x: p.x - current.x, y: p.y - current.y };
    } else {
      const { image } = current;
      if (p.x < 0 || p.y < 0 || p.x >= image.width || p.y >= image.height) {
        error = 'Cliquez sur le calque sélectionné.';
        return;
      }
      if (mode === 'source' || !source) {
        source = p;
        mode = 'clone';
        return;
      }
      if (!current.retouched) {
        const buffer = document.createElement('canvas');
        buffer.width = image.width;
        buffer.height = image.height;
        buffer.getContext('2d')!.drawImage(image, 0, 0);
        current.retouched = buffer;
      }
      previous = undefined;
      current.edits.push({
        path: new Path2D(),
        dx: p.x - source.x,
        dy: p.y - source.y,
      });
      stamp(p);
    }
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    const p = point(e);
    if (mode === 'move' && drag) {
      current.x = Math.round(p.x - drag.x);
      current.y = Math.round(p.y - drag.y);
    } else if (mode === 'clone' && previous) stamp(p);
  }
  function pickProject() {
    pending = projectInput.files?.[0];
    projectInput.value = '';
    if (!layers.length && pending) void loadProject();
  }
  async function loadProject() {
    if (!pending || busy) return;
    const file = pending;
    pending = undefined;
    busy = true;
    error = '';
    try {
      const restored = await openProject(file);
      if (disposed) {
        restored.layers.forEach((l) => l.image.close());
        return;
      }
      layers.forEach((l) => l.image.close());
      width = restored.width;
      height = restored.height;
      layers = restored.layers.map((l) => ({ ...l, edits: [] }));
      choose(restored.index);
    } catch {
      error =
        'Impossible d’ouvrir ce projet. Vérifiez le fichier .calques.zip et sa taille (224 Mio maximum).';
    } finally {
      busy = false;
    }
  }
  async function save(project = false) {
    error = '';
    busy = true;
    try {
      const data = project ? await saveProject(layers, width, height, index) : await encode(canvas);
      if (!disposed) saved = await exportResult(data, project ? 'montage.calques.zip' : 'montage.png');
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
</script>

<div class="bar">
  <input hidden type="file" accept={formats} multiple bind:this={input} onchange={add} />
  <button class="btn btn-secondary" disabled={busy} onclick={() => input.click()}>
    <Plus size={16} /> Ajouter des images
  </button>
  <input hidden type="file" accept=".zip" bind:this={projectInput} onchange={pickProject} />
  <button class="btn btn-secondary" disabled={busy} onclick={() => projectInput.click()}>
    <FolderOpen size={16} /> Ouvrir un projet
  </button>
  {#if layers.length}
    <button class="btn btn-secondary" disabled={busy} onclick={() => save(true)}>
      <Save size={16} /> Enregistrer le projet
    </button>
    <button
      class="btn btn-primary"
      disabled={busy || !layers.some((l) => l.visible && l.opacity)}
      onclick={() => save()}
    >
      <Download size={16} /> Exporter en PNG · {width} × {height}
    </button>
    {#if saved}<span role="status">Enregistré</span>{/if}
  {/if}
</div>
{#if pending}
  <div class="bar" role="alert">
    <span>
      Remplacer le montage actuel par « {pending.name} » ? Les modifications non enregistrées seront perdues.
    </span>
    <button class="btn btn-primary" disabled={busy} onclick={loadProject}>Remplacer le montage</button>
    <button class="btn btn-secondary" disabled={busy} onclick={() => (pending = undefined)}>Annuler</button>
  </div>
{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if !layers.length}
  <p>
    La première image fixe les dimensions du montage. Ajoutez vos autres photos au-dessus et déplacez-les
    directement dans l’aperçu.
  </p>
{:else}
  <p>
    Le projet ZIP conserve les calques, même masqués, et les retouches sans leur historique. Le PNG fusionne
    les calques visibles.
  </p>
  <div class="layout" inert={busy}>
    <div class="workspace">
      <div class="bar">
        <button class="btn btn-secondary" aria-pressed={mode === 'move'} onclick={() => (mode = 'move')}>
          Déplacer
        </button>
        <button
          class="btn btn-secondary"
          aria-pressed={mode !== 'move'}
          onclick={() => {
            mode = 'source';
            source = undefined;
          }}
        >
          {mode === 'clone' ? 'Changer la source' : 'Tampon de duplication'}
        </button>
        <button class="btn btn-secondary" disabled={!current.edits.length} onclick={undo}>
          Annuler le trait
        </button>
      </div>
      {#if mode !== 'move'}
        <label>
          Diamètre · {diameter} px
          <input type="range" min="1" max={Math.max(100, Math.ceil(width / 4))} bind:value={diameter} />
        </label>
      {/if}
      <p>
        {!current.visible
          ? 'Affichez le calque sélectionné pour le modifier.'
          : mode === 'source'
            ? 'Cliquez sur la zone à copier dans le calque sélectionné.'
            : mode === 'clone'
              ? 'Peignez pour copier les pixels d’origine depuis le repère.'
              : 'Faites glisser le calque sélectionné ou ajustez ses coordonnées.'}
      </p>
      <div class="stage" style:width={'min(100%, ' + (60 * width) / height + 'vh)'}>
        <canvas
          aria-label="Montage photo"
          class:brush={mode !== 'move'}
          bind:this={canvas}
          {width}
          {height}
          onpointerdown={start}
          onpointermove={move}
        ></canvas>
        {#if current.visible}
          <div
            class="outline"
            style:left={(current.x / width) * 100 + '%'}
            style:top={(current.y / height) * 100 + '%'}
            style:width={((current.image.width * current.scale) / width) * 100 + '%'}
            style:height={((current.image.height * current.scale) / height) * 100 + '%'}
          >
            {#if mode === 'clone' && source}<span
                style:left={(source.x / current.image.width) * 100 + '%'}
                style:top={(source.y / current.image.height) * 100 + '%'}
              ></span>{/if}
          </div>
        {/if}
      </div>
    </div>
    <aside>
      <strong>Calques · {layers.length}</strong>
      <div class="list">
        {#each layers.slice().reverse() as layer, i (layer.image)}
          <div>
            <input aria-label={'Afficher ' + layer.name} type="checkbox" bind:checked={layer.visible} />
            <button
              title={layer.name}
              aria-pressed={index === layers.length - 1 - i}
              onclick={() => choose(layers.length - 1 - i)}
            >
              {layer.name}
            </button>
          </div>
        {/each}
      </div>
      <div class="bar">
        <button
          class="btn btn-secondary"
          aria-label="Monter"
          disabled={index === layers.length - 1 || busy}
          onclick={() => reorder(1)}
        >
          <ArrowUp size={16} />
        </button>
        <button
          class="btn btn-secondary"
          aria-label="Descendre"
          disabled={!index || busy}
          onclick={() => reorder(-1)}
        >
          <ArrowDown size={16} />
        </button>
        <button class="btn btn-secondary" aria-label="Supprimer le calque" disabled={busy} onclick={remove}>
          <Trash2 size={16} />
        </button>
      </div>
      <label>
        Opacité · {current.opacity} %
        <input type="range" min="0" max="100" bind:value={current.opacity} />
      </label>
      <label>
        Échelle · {Math.round(current.scale * 100)} %
        <input
          type="range"
          min="1"
          max="300"
          value={current.scale * 100}
          oninput={(e) => resize(+e.currentTarget.value)}
        />
      </label>
      <div class="bar">
        <label>
          X <input type="number" value={current.x} oninput={(e) => (current.x = +e.currentTarget.value)} />
        </label>
        <label>
          Y <input type="number" value={current.y} oninput={(e) => (current.y = +e.currentTarget.value)} />
        </label>
      </div>
      <button class="btn btn-secondary" onclick={() => fit(current)}> Ajuster et centrer </button>
    </aside>
  </div>
{/if}

<style>
  .bar,
  .list div {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .bar {
    flex-wrap: wrap;
    margin: 14px 0;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 248px;
    gap: 20px;
    align-items: start;
  }
  aside {
    min-width: 0;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    padding: 14px;
  }
  .list {
    max-height: 23vh;
    overflow: auto;
    margin-top: 12px;
  }
  .list button {
    padding: 8px;
    width: 100%;
    text-align: start;
    font-size: 13px;
    border-radius: 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button[aria-pressed='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }
  p,
  label {
    font-size: 13px;
    color: var(--text-secondary);
    display: block;
    margin: 10px 0;
  }
  input {
    accent-color: var(--accent);
  }
  input[type='range'] {
    display: block;
    width: 100%;
    margin-top: 8px;
  }
  input[type='number'] {
    width: 83px;
    background: var(--bg-input);
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    padding: 6px;
  }
  .stage {
    position: relative;
    overflow: hidden;
    margin: auto;
    direction: ltr;
  }
  canvas {
    display: block;
    width: 100%;
    touch-action: none;
    cursor: move;
    background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0/24px 24px;
  }
  canvas.brush {
    cursor: crosshair;
  }
  .outline {
    position: absolute;
    pointer-events: none;
    outline: 1px dashed var(--accent);
    outline-offset: -1px;
  }
  .outline span {
    position: absolute;
    width: 14px;
    height: 14px;
    border: 2px solid white;
    box-shadow: 0 0 0 1px black;
    border-radius: 50%;
    transform: translate(-50%, -50%);
  }
  @media (max-width: 980px) {
    .layout {
      grid-template-columns: 1fr;
    }
  }
</style>
