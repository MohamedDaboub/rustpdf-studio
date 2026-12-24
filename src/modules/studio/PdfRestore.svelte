<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    getDocument,
    GlobalWorkerOptions,
    type PDFDocumentLoadingTask,
    type PDFDocumentProxy,
  } from 'pdfjs-dist';
  import { ChevronLeft, ChevronRight, Download, Undo2 } from 'lucide-svelte';
  import { makePatch, parsePages, renderPage, restore, type Zone } from './pdfRestore';
  import { exportResult } from './export';

  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  let task: PDFDocumentLoadingTask | undefined;
  let doc = $state.raw<PDFDocumentProxy>();
  let view = $state.raw<Awaited<ReturnType<typeof renderPage>>>();
  let canvas = $state<HTMLCanvasElement>();
  let page = $state(1),
    zoom = $state(100),
    pages = $state('1'),
    scope = $state('current');
  let zone = $state<Zone>(),
    draft = $state<Zone>(),
    anchor: { x: number; y: number } | undefined;
  let mode = $state('mix'),
    color = $state('#ffffff'),
    match = $state(false),
    ink = $state('#bbbbbb'),
    tolerance = $state(30),
    before = $state(false);
  let busy = $state(false),
    error = $state(''),
    status = $state(''),
    warning = $state(''),
    name = '';
  let controller = $state.raw<AbortController>();
  let disposed = false;
  const options = $derived(zone ? { zone, mode, color, match, ink, tolerance } : undefined);
  const selection = $derived.by(() => {
    if (!doc) return { pages: [], error: '' };
    try {
      const value = scope === 'all' ? '1-' + doc.numPages : scope === 'current' ? String(page) : pages;
      return { pages: parsePages(value, doc.numPages), error: '' };
    } catch (e) {
      return { pages: [], error: String(e) };
    }
  });
  onDestroy(() => {
    disposed = true;
    controller?.abort();
    void task?.destroy();
  });
  async function display(n: number) {
    if (!doc || busy) return;
    busy = true;
    status = error = '';
    draft = anchor = undefined;
    try {
      const rendered = await renderPage(await doc.getPage(n));
      if (disposed) return;
      page = n;
      view = rendered;
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  async function load(file?: File) {
    if (!file || busy) return;
    if (file.size > 96 * 1024 * 1024) {
      error = 'PDF limité à 96 Mio.';
      return;
    }
    busy = true;
    doc = undefined;
    view = undefined;
    draft = zone = anchor = undefined;
    pages = '1';
    page = 1;
    scope = 'current';
    before = false;
    error = status = warning = '';
    try {
      await task?.destroy();
      const data = await file.arrayBuffer();
      if (disposed) return;
      task = getDocument({ data, useWasm: false, useSystemFonts: true });
      doc = await task.promise;
      name = file.name;
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
    await display(1);
  }
  function coordinate(e: PointerEvent) {
    const b = canvas!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)),
      y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)),
    };
  }
  function begin(e: PointerEvent) {
    if (busy || !view || !e.isPrimary || e.button !== 0) return;
    canvas!.setPointerCapture(e.pointerId);
    anchor = coordinate(e);
    draft = { ...anchor, w: 0, h: 0 };
    error = status = '';
  }
  function move(e: PointerEvent) {
    if (!anchor || !canvas?.hasPointerCapture(e.pointerId)) return;
    const p = coordinate(e);
    draft = {
      x: Math.min(anchor.x, p.x),
      y: Math.min(anchor.y, p.y),
      w: Math.abs(anchor.x - p.x),
      h: Math.abs(anchor.y - p.y),
    };
  }
  function finish(e: PointerEvent) {
    if (!anchor || !canvas?.hasPointerCapture(e.pointerId)) return;
    move(e);
    if (draft && draft.w * canvas.width >= 2 && draft.h * canvas.height >= 2) {
      zone = draft;
      before = false;
    }
    draft = anchor = undefined;
  }
  $effect(() => {
    if (!canvas || !view) return;
    const ctx = canvas.getContext('2d')!;
    if (canvas.width !== view.canvas.width) canvas.width = view.canvas.width;
    if (canvas.height !== view.canvas.height) canvas.height = view.canvas.height;
    ctx.drawImage(view.canvas, 0, 0);
    warning = '';
    if (options && !draft && !before && selection.pages.includes(page)) {
      try {
        const { patch, x, y } = makePatch(view, options);
        ctx.drawImage(patch, x, y);
      } catch (e) {
        warning = String(e);
      }
    }
    if (draft) {
      ctx.strokeStyle = '#ff5a26';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        draft.x * canvas.width,
        draft.y * canvas.height,
        draft.w * canvas.width,
        draft.h * canvas.height,
      );
    }
  });
  async function save() {
    if (!doc || !options || busy || !selection.pages.length) return;
    const abort = new AbortController();
    controller = abort;
    busy = true;
    status = error = '';
    try {
      const result = await restore(
        doc,
        selection.pages,
        options,
        abort.signal,
        (n) => (status = 'Traitement de la page ' + n + '…'),
      );
      if (disposed) return;
      controller = undefined;
      status = (await exportResult(result, name.replace(/\.pdf$/i, '') + '-restaure.pdf'))
        ? 'Copie enregistrée.'
        : 'Export annulé.';
    } catch (e) {
      status = '';
      if (abort.signal.aborted) status = 'Traitement annulé.';
      else error = String(e);
    } finally {
      busy = false;
      controller = undefined;
    }
  }
</script>

<p>
  Encadrez une marque avec la souris. La correction recouvre la zone aux mêmes proportions sur les pages
  choisies. Les annotations ne sont pas prévisualisées et restent au-dessus de la correction.
</p>
<p>
  <strong>Le contenu d’origine reste accessible.</strong> Pour supprimer des informations confidentielles, utilisez
  la censure PDF.
</p>
<input type="file" accept=".pdf" disabled={busy} onchange={(e) => load(e.currentTarget.files?.[0])} />
{#if doc}
  <fieldset class="panel" disabled={busy}>
    <div class="line">
      <button
        class="btn btn-secondary"
        aria-label="Page précédente"
        disabled={page <= 1}
        onclick={() => display(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <label>
        Page <input
          type="number"
          class="input"
          min="1"
          max={doc.numPages}
          value={page}
          onchange={(e) => {
            const n = e.currentTarget.valueAsNumber;
            e.currentTarget.value = String(page);
            if (Number.isInteger(n) && n >= 1 && doc && n <= doc.numPages) void display(n);
          }}
        />
        / {doc.numPages}
      </label>
      <button
        class="btn btn-secondary"
        aria-label="Page suivante"
        disabled={page >= doc.numPages}
        onclick={() => display(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
      <label>Zoom <input type="range" min="60" max="240" step="10" bind:value={zoom} />{zoom} %</label>
      <label>
        Appliquer à <select class="select" bind:value={scope}>
          <option value="current">Page affichée</option><option value="all">Toutes les pages</option><option
            value="custom"
          >
            Liste de pages
          </option>
        </select>
      </label>
      {#if scope === 'custom'}<input
          type="text"
          aria-label="Liste des pages"
          class="input"
          placeholder="1, 3-5"
          bind:value={pages}
        />{/if}
    </div>
    <div class="line">
      <label>
        Remplissage <select class="select" bind:value={mode}>
          <option value="mix">Interpoler les bords</option><option value="solid">Couleur unie</option>
        </select>
      </label>
      {#if mode === 'solid'}<input type="color" aria-label="Couleur de remplissage" bind:value={color} />{/if}
      <label><input type="checkbox" bind:checked={match} /> Cibler une couleur</label>
      {#if match}
        <input type="color" aria-label="Couleur à remplacer" bind:value={ink} />
        <label>Tolérance <input type="range" min="0" max="150" bind:value={tolerance} />{tolerance}</label>
      {/if}
    </div>
    <div class="line">
      <button
        class="btn btn-secondary"
        disabled={!zone}
        onclick={() => {
          zone = undefined;
          status = '';
        }}
      >
        <Undo2 size={16} /> Effacer la sélection
      </button>
      <label><input disabled={!zone} type="checkbox" bind:checked={before} /> Voir l’original</label>
      <button
        class="btn btn-primary"
        disabled={!view || !zone || !!warning || !selection.pages.length}
        onclick={save}
      >
        <Download size={16} /> Exporter la copie ({selection.pages.length})
      </button>
    </div>
  </fieldset>
  {#if controller}<button class="btn btn-secondary" onclick={() => controller?.abort()}>Annuler</button>{/if}
  {#if selection.error || warning}<p role="alert">{selection.error || warning}</p>
  {:else if !selection.pages.includes(page)}<p>La page affichée ne fait pas partie de la sélection.</p>
  {:else if view}<p>
      {zone
        ? 'Sélection · ' +
          (zone.w * 100).toFixed(1) +
          ' % × ' +
          (zone.h * 100).toFixed(1) +
          ' % · ' +
          (before ? 'Original' : 'Aperçu de la correction')
        : 'Faites glisser sur la page pour tracer le rectangle.'}
    </p>{/if}
{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if status}<p role="status">{status}</p>{/if}
{#if busy}<progress></progress>{/if}
{#if view}
  <div class="preview">
    <canvas
      aria-label="Page à restaurer"
      bind:this={canvas}
      style:width={zoom + '%'}
      onpointerdown={begin}
      onpointermove={move}
      onpointerup={finish}
      onpointercancel={() => {
        draft = anchor = undefined;
      }}
    ></canvas>
  </div>
{/if}

<style>
  p {
    font-size: 0.9rem;
    line-height: 1.55;
  }
  fieldset {
    margin: 1rem 0;
    padding: 0.85rem;
    min-width: 0;
  }
  .line,
  label {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }
  .line + .line {
    margin-top: 0.75rem;
  }
  label {
    font-size: 0.86rem;
  }
  .input,
  .select {
    width: auto;
  }
  input[type='number'] {
    width: 5rem;
  }
  input[type='color'] {
    border: 0;
    background: none;
    cursor: pointer;
  }
  .preview {
    max-height: 68vh;
    overflow: auto;
    background: #24272b;
    padding: 10px;
    border-radius: 8px;
  }
  canvas {
    cursor: crosshair;
    touch-action: none;
    display: block;
    margin: auto;
    max-width: none;
  }
  [role='alert'] {
    color: var(--danger, #d54d48);
  }
</style>
