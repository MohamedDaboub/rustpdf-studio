<script lang="ts">
  import {
    getDocument,
    GlobalWorkerOptions,
    type PDFDocumentLoadingTask,
    type PDFDocumentProxy,
  } from 'pdfjs-dist';
  import { onDestroy } from 'svelte';
  import { exportResult } from './export';
  import { ChevronRight, ChevronLeft, Maximize2, Search } from 'lucide-svelte';
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  let task: PDFDocumentLoadingTask | undefined;
  let doc = $state.raw<PDFDocumentProxy>();
  let canvas = $state<HTMLCanvasElement>()!;

  import { paint, annotate, type Mark } from './annotations';
  let marks = $state<Mark[]>([]);
  let draft = $state<Mark>();
  let color = $state('#db4525'),
    size = $state(15),
    note = $state('Note'),
    kind = $state('Lecture');
  let overlay = $state<HTMLCanvasElement>()!;
  let dimensions = $state({ w: 1, h: 1 });
  let ready = $state(false);
  function point(e: PointerEvent) {
    const b = overlay.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height };
  }
  function start(e: PointerEvent) {
    if (kind === 'Lecture' || !ready || busy || draft) return;
    overlay.setPointerCapture(e.pointerId);
    draft = { page, kind, points: [point(e)], label: note, color, size };
  }
  function move(e: PointerEvent) {
    if (draft && overlay.hasPointerCapture(e.pointerId)) {
      if (draft.kind === 'Stylo') draft.points.push(point(e));
      if (draft.kind === 'Surligner') draft.points[1] = point(e);
    }
  }
  function finish(e: PointerEvent) {
    if (!draft || !overlay.hasPointerCapture(e.pointerId)) return;
    move(e);
    marks.push(draft);
    draft = undefined;
  }
  $effect(() => {
    if (!overlay || !ready) return;
    if (overlay.width !== canvas.width) overlay.width = canvas.width;
    if (overlay.height !== canvas.height) overlay.height = canvas.height;
    paint(
      overlay,
      [...marks, ...(draft ? [draft] : [])].filter((m) => m.page === page),
      dimensions.w,
      dimensions.h,
    );
  });
  async function downloadPdf() {
    if (!doc || busy) return;
    busy = true;
    error = '';
    try {
      await exportResult(await annotate(doc, marks), 'annote.pdf');
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  let page = $state(1),
    zoom = $state(1),
    query = $state(''),
    busy = $state(false),
    error = $state(''),
    text = $state<string[]>([]);
  let matches = $derived(
    query.trim()
      ? text.flatMap((v, i) => (v.toLowerCase().includes(query.trim().toLowerCase()) ? [i + 1] : []))
      : [],
  );
  let presentation = $state(false);
  onDestroy(() => {
    void task?.destroy();
  });
  async function load(f?: File) {
    if (!f) return;
    busy = true;
    error = '';
    doc = undefined;
    page = 1;
    text = [];
    query = '';
    marks = [];
    draft = undefined;
    kind = 'Lecture';
    try {
      await task?.destroy();
      task = getDocument({ data: await f.arrayBuffer(), useSystemFonts: true, useWasm: false });
      doc = await task.promise;
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  $effect(() => {
    const d = doc;
    const current = page;
    const scale = zoom;
    ready = false;
    if (!d) return;
    let cancelled = false;
    let rendering: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;
    void d
      .getPage(current)
      .then((p) => {
        if (cancelled) return;
        const unit = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(scale * 1.6, 4200 / Math.max(unit.width, unit.height)),
        });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        dimensions = { w: unit.width, h: unit.height };
        rendering = p.render({ canvas, viewport });
        return rendering.promise.then(() => {
          if (!cancelled) ready = true;
        });
      })
      .catch((e) => {
        if (!cancelled) error = String(e);
      });
    return () => {
      cancelled = true;
      rendering?.cancel();
    };
  });
  async function index() {
    if (!doc || busy) return;
    busy = true;
    error = '';
    try {
      if (!text.length) {
        const rows: string[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const p = await doc.getPage(i);
          const t = await p.getTextContent();
          rows.push(t.items.map((x) => ('str' in x ? x.str : '')).join(' '));
        }
        text = rows;
      }
      if (matches.length) page = matches[0];
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  async function capture() {
    try {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0);
      ctx.drawImage(overlay, 0, 0);
      const blob = await new Promise<Blob>((ok, no) =>
        copy.toBlob((b) => (b ? ok(b) : no(Error('Capture impossible'))), 'image/png'),
      );
      await exportResult(blob, 'page-' + page + '.png');
    } catch (e) {
      error = String(e);
    }
  }
  function keys(e: KeyboardEvent) {
    if (!doc || !presentation) return;
    if (e.key === 'Escape') presentation = false;
    if (e.key === 'ArrowRight') page = Math.min(doc.numPages, page + 1);
    if (e.key === 'ArrowLeft') page = Math.max(1, page - 1);
  }
</script>

<svelte:window onkeydown={keys} />
<input type="file" accept=".pdf" disabled={busy} onchange={(e) => load(e.currentTarget.files?.[0])} />
{#if error}<p role="alert">{error}</p>{/if}
{#if busy}<progress></progress>{/if}
{#if doc}
  <div class="row">
    <input
      class="input"
      type="search"
      aria-label="Recherche"
      placeholder="Rechercher dans le PDF"
      bind:value={query}
    />
    <button class="btn btn-secondary" disabled={busy} onclick={index}><Search size={16} /> Analyser</button>
    <button class="btn btn-secondary" disabled={!ready} onclick={capture}>Capture PNG</button>
    <button class="btn btn-secondary" onclick={() => (presentation = true)}>
      <Maximize2 size={16} /> Présenter
    </button>
  </div>
  {#if text.length}
    <p>{text.join(' ').match(/\S+/g)?.length || 0} mots · {matches.length} page(s) trouvée(s)</p>
    <div class="row">
      {#each matches as n}<button class="btn btn-secondary" onclick={() => (page = n)}>{n}</button>{/each}
    </div>
  {/if}
  <div class="row">
    <select class="select" aria-label="Annotation" bind:value={kind}>
      <option>Lecture</option><option>Texte</option><option>Stylo</option><option>Surligner</option>
    </select>
    {#if kind !== 'Lecture'}
      {#if kind === 'Texte'}<input class="input" aria-label="Texte à placer" bind:value={note} />{/if}
      <input type="color" aria-label="Couleur du tracé" bind:value={color} />
      {#if kind !== 'Surligner'}<input
          type="range"
          min="6"
          max="60"
          aria-label="Taille"
          bind:value={size}
        />{/if}
    {/if}
    <button class="btn btn-secondary" disabled={!marks.length || busy} onclick={() => marks.pop()}>
      Annuler le tracé
    </button>
    <button class="btn btn-primary" disabled={!marks.length || busy} onclick={downloadPdf}>
      Exporter le PDF annoté
    </button>
  </div>
  {#if kind !== 'Lecture'}<p>
      {kind === 'Texte' ? 'Cliquez pour placer le texte.' : 'Faites glisser sur la page.'} Les annotations sont
      intégrées à la copie sous forme d’image. Pour masquer des informations sensibles, utilisez l’outil de censure.
    </p>{/if}
  <div class:presentation>
    <div class="row">
      <button
        class="btn btn-secondary"
        aria-label="Page précédente"
        disabled={page <= 1}
        onclick={() => page--}
      >
        <ChevronLeft size={16} />
      </button>
      {page} / {doc.numPages}
      <button
        class="btn btn-secondary"
        aria-label="Page suivante"
        disabled={page >= doc.numPages}
        onclick={() => page++}
      >
        <ChevronRight size={16} />
      </button>
      {#if presentation}<button class="btn btn-secondary" onclick={() => (presentation = false)}>
          Quitter
        </button>
      {:else}<label>
          Zoom <input type="range" min="0.5" max="3" step="0.1" bind:value={zoom} />
        </label>{Math.round(zoom * 100)} %{/if}
    </div>
    <div class="page">
      <div class="sheet" style:width={presentation ? '100%' : zoom * 100 + '%'}>
        <canvas bind:this={canvas}></canvas>
        <canvas
          class="overlay"
          class:drawing={!presentation && ready && kind !== 'Lecture'}
          bind:this={overlay}
          onpointerdown={start}
          onpointermove={move}
          onpointerup={finish}
          onpointercancel={() => (draft = undefined)}
          aria-label="Surface d’annotation"
        ></canvas>
      </div>
    </div>
  </div>
{/if}

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    margin: 14px 0;
  }
  .input {
    max-width: 230px;
  }
  .page {
    overflow: auto;
    background: var(--bg-input);
    max-height: 65vh;
  }
  .sheet {
    position: relative;
    margin: auto;
  }
  .select {
    max-width: 145px;
  }
  canvas {
    display: block;
    margin: auto;
    width: 100%;
  }
  .overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .drawing {
    pointer-events: auto;
    cursor: crosshair;
    touch-action: none;
  }
  .presentation {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: var(--bg-canvas);
    padding: 0 16px;
  }
  .presentation .page {
    max-height: calc(100vh - 74px);
  }
  .presentation canvas {
    height: calc(100vh - 74px);
    max-width: 100%;
    object-fit: contain;
  }
</style>
