<script lang="ts">
  import { exportResult } from './export';
  let side = $state(32),
    color = $state('#de4b29'),
    mode = $state('Crayon'),
    scale = $state(16),
    grid = $state(true);
  let canvas = $state<HTMLCanvasElement>()!;
  let pixels = $state<string[]>(Array(32 * 32).fill(''));
  let history = $state.raw<string[][]>([]);
  let previous: number | undefined;
  let error = $state('');
  function remember() {
    history = [...history.slice(-39), [...pixels]];
  }
  function draw(ctx: CanvasRenderingContext2D, mult: number, showGrid: boolean) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    pixels.forEach((value, i) => {
      const x = (i % side) * mult,
        y = Math.floor(i / side) * mult;
      if (value) {
        ctx.fillStyle = value;
        ctx.fillRect(x, y, mult, mult);
      }
      if (showGrid) {
        ctx.strokeStyle = '#88888840';
        ctx.strokeRect(x + 0.5, y + 0.5, mult, mult);
      }
    });
  }
  $effect(() => {
    if (canvas) draw(canvas.getContext('2d')!, 1024 / side, grid);
  });
  function cell(e: PointerEvent) {
    const b = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) * side) / b.width),
      y = Math.floor(((e.clientY - b.top) * side) / b.height);
    return x >= 0 && x < side && y >= 0 && y < side ? y * side + x : -1;
  }
  function paint(e: PointerEvent) {
    const i = cell(e);
    if (i < 0 || !canvas.hasPointerCapture(e.pointerId)) return;
    const a = previous ?? i,
      dx = (i % side) - (a % side),
      dy = Math.floor(i / side) - Math.floor(a / side),
      steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    for (let j = 0; j <= steps; j++)
      pixels[a + Math.round((dx * j) / steps) + side * Math.round((dy * j) / steps)] =
        mode === 'Gomme' ? '' : color;
    previous = i;
  }
  function start(e: PointerEvent) {
    const i = cell(e);
    if (i < 0) return;
    if (mode === 'Pipette') {
      if (pixels[i]) color = pixels[i];
      mode = 'Crayon';
      return;
    }
    remember();
    if (mode === 'Remplir') {
      const old = pixels[i];
      if (old === color) return;
      const todo = [i];
      while (todo.length) {
        const p = todo.pop()!;
        if (pixels[p] !== old) continue;
        pixels[p] = color;
        if (p % side) todo.push(p - 1);
        if (p % side < side - 1) todo.push(p + 1);
        todo.push(p - side, p + side);
      }
      return;
    }
    previous = undefined;
    canvas.setPointerCapture(e.pointerId);
    paint(e);
  }
  function undo() {
    const last = history.at(-1);
    if (!last) return;
    side = Math.sqrt(last.length);
    pixels = last;
    history = history.slice(0, -1);
  }
  async function save() {
    error = '';
    try {
      const out = document.createElement('canvas');
      out.width = out.height = side * scale;
      draw(out.getContext('2d')!, scale, false);
      const blob = await new Promise<Blob>((ok, no) =>
        out.toBlob((b) => (b ? ok(b) : no(Error('Export PNG impossible.')))),
      );
      await exportResult(blob, 'pixel-art.png');
    } catch (e) {
      error = String(e);
    }
  }
</script>

<div class="tools">
  <label>
    Grille <select
      value={side}
      onchange={(e) => {
        remember();
        side = +e.currentTarget.value;
        pixels = Array(side * side).fill('');
      }}
    >
      {#each [8, 16, 32, 64] as n}<option value={n}>{n} × {n}</option>{/each}
    </select>
  </label>
  <input aria-label="Couleur" type="color" bind:value={color} />
  {#each ['Crayon', 'Gomme', 'Pipette', 'Remplir'] as m}
    <button
      class="btn"
      class:btn-primary={mode === m}
      class:btn-secondary={mode !== m}
      onclick={() => (mode = m)}
    >
      {m}
    </button>
  {/each}
  <button class="btn btn-secondary" disabled={!history.length} onclick={undo}>Annuler</button>
  <button
    class="btn btn-secondary"
    onclick={() => {
      remember();
      pixels.fill('');
    }}
  >
    Effacer
  </button>
  <label><input type="checkbox" bind:checked={grid} /> Quadrillage</label>
</div>
<canvas
  aria-label="Grille de dessin"
  bind:this={canvas}
  width="1024"
  height="1024"
  onpointerdown={start}
  onpointermove={paint}
></canvas>
<div class="tools">
  <label>
    Échelle <select bind:value={scale}>
      {#each [1, 2, 4, 8, 16, 32] as n}<option value={n}>× {n}</option>{/each}
    </select>
  </label>
  <button class="btn btn-primary" onclick={save}>Exporter en PNG · {scale * side} × {scale * side}</button>
</div>
{#if error}<p role="alert">{error}</p>{/if}

<style>
  .tools {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin: 18px 0;
  }
  select {
    background: var(--bg-input);
    border: 1px solid var(--border-strong);
    padding: 7px;
    border-radius: 6px;
  }
  canvas {
    width: min(100%, 55vh);
    background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0/24px 24px;
    cursor: crosshair;
    touch-action: none;
    image-rendering: pixelated;
  }
</style>
