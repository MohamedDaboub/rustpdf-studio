<script lang="ts">
  import {
    getDocument,
    GlobalWorkerOptions,
    type PDFDocumentLoadingTask,
    type PDFDocumentProxy,
  } from 'pdfjs-dist';
  import { onDestroy } from 'svelte';
  import { exportResult } from './export';
  import {
    inspectPage,
    lineAt,
    preview,
    replaceLines,
    type Edit,
    type Line,
    type PageView,
  } from './pdfReplace';
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  let task: PDFDocumentLoadingTask | undefined;
  let doc = $state.raw<PDFDocumentProxy>(),
    view = $state.raw<PageView>(),
    canvas = $state<HTMLCanvasElement>();
  let changes = $state<Edit[]>([]),
    draft = $state<Edit>(),
    page = $state(1),
    query = $state('');
  let busy = $state(false),
    error = $state(''),
    status = $state(''),
    name = '',
    disposed = false;
  let visible = $derived(view?.lines.filter((l) => l.text.toLowerCase().includes(query.toLowerCase())) ?? []);
  let valid = $derived(!!draft && Number.isFinite(draft.size) && draft.size >= 1 && draft.size <= 250);
  let history = $derived(changes.filter((m) => m.line.page === page && m.line.index !== draft?.line.index));
  onDestroy(() => {
    disposed = true;
    void task?.destroy();
  });
  async function display(n: number) {
    if (!doc || busy) return;
    busy = true;
    error = status = '';
    try {
      view = await inspectPage(await doc.getPage(n));
      page = n;
      query = '';
      draft = undefined;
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
    error = status = '';
    doc = undefined;
    view = undefined;
    draft = undefined;
    changes = [];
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
  function pick(line: Line) {
    if (busy) return;
    status = error = '';
    const saved = changes.find((m) => m.line.page === page && m.line.index === line.index);
    draft = saved
      ? { ...saved }
      : {
          line,
          value: line.text,
          ink: '#111111',
          paper: '#ffffff',
          size: Math.min(250, Math.max(1, Math.round(line.size * 10) / 10)),
        };
  }
  function click(e: PointerEvent) {
    if (!view || !canvas || busy) return;
    const b = canvas.getBoundingClientRect();
    const found = lineAt(view, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
    if (found) pick(found);
  }
  function apply() {
    if (!draft || !valid) return;
    changes = changes.filter((m) => m.line.page !== page || m.line.index !== draft?.line.index);
    changes.push(draft);
    draft = undefined;
    status = 'Correction ajoutée à la copie.';
  }
  $effect(() => {
    if (canvas && view) preview(canvas, view, draft && valid ? [...history, draft] : history, draft?.line);
  });
  async function save() {
    if (!doc || busy || draft || !changes.length) return;
    busy = true;
    error = status = '';
    try {
      const blob = await replaceLines(doc, changes);
      if (!disposed)
        status = (await exportResult(blob, name.replace(/\.pdf$/i, '') + '-corrige.pdf'))
          ? 'Copie enregistrée.'
          : 'Export annulé.';
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
</script>

<p>
  Cliquez sur une ligne du PDF ou choisissez-la dans la liste. La correction recouvre le texte sans le
  supprimer. <strong>Le texte initial reste accessible.</strong> Pour des informations confidentielles, utilisez
  la censure PDF.
</p>
<input type="file" accept=".pdf" disabled={busy} onchange={(e) => load(e.currentTarget.files?.[0])} />
{#if doc && view}
  <fieldset disabled={busy}>
    <div class="line">
      <button class="btn btn-secondary" disabled={page <= 1 || !!draft} onclick={() => display(page - 1)}>
        Précédente
      </button>
      <span>Page {page} / {doc.numPages}</span>
      <button
        class="btn btn-secondary"
        disabled={page >= doc.numPages || !!draft}
        onclick={() => display(page + 1)}
      >
        Suivante
      </button>
      <button
        class="btn btn-secondary"
        disabled={!changes.length || !!draft}
        onclick={() => {
          changes.pop();
          status = '';
        }}
      >
        Annuler la dernière correction
      </button>
      <button class="btn btn-primary" disabled={!changes.length || !!draft} onclick={save}>
        Exporter la copie ({changes.length})
      </button>
    </div>
    <div class="layout">
      <div class="page">
        <canvas aria-label="Page à corriger" bind:this={canvas} onpointerup={click}></canvas>
      </div>
      <div class="panel controls">
        {#if draft}
          <label>
            Nouveau texte<input class="input" type="text" maxlength="1024" bind:value={draft.value} />
          </label>
          <div class="line">
            <label>
              Taille<input class="input" type="number" min="1" max="250" step=".1" bind:value={draft.size} />
            </label>
            <label>Texte<input type="color" bind:value={draft.ink} /></label>
            <label>Fond<input type="color" bind:value={draft.paper} /></label>
          </div>
          <p>
            Aperçu indicatif en police standard. Les textes trop larges sont resserrés. Ceux-ci et les
            caractères non pris en charge par Helvetica sont intégrés sous forme d’image.
          </p>
          <div class="line">
            <button class="btn btn-primary" disabled={!valid} onclick={apply}>Appliquer</button>
            <button class="btn btn-secondary" onclick={() => (draft = undefined)}>Annuler</button>
          </div>
        {:else if !view.lines.length}
          <p>Aucune ligne exploitable sur cette page. Lancez l’OCR pour les scans.</p>
        {:else}
          <input
            class="input"
            type="search"
            aria-label="Rechercher une ligne"
            placeholder="Rechercher une ligne"
            bind:value={query}
          />
          <div class="list">
            {#each visible.slice(0, 500) as line}
              <button onclick={() => pick(line)}>{line.text}</button>
            {/each}
          </div>
          {#if visible.length > 500}<p>500 premières lignes affichées. Affinez la recherche.</p>{/if}
        {/if}
      </div>
    </div>
  </fieldset>
{/if}
{#if busy}<progress></progress>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if status}<p role="status">{status}</p>{/if}

<style>
  p {
    font-size: 0.88rem;
    line-height: 1.55;
  }
  fieldset {
    margin-top: 1rem;
    padding: 0;
    min-width: 0;
    border: 0;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1.8fr) minmax(265px, 1fr);
    gap: 1rem;
    margin-top: 1rem;
  }
  .page,
  .list {
    max-height: 64vh;
    overflow: auto;
  }
  .page {
    background: #24272b;
    padding: 0.5rem;
    border-radius: 8px;
  }
  .list {
    max-height: 51vh;
  }
  .list button {
    display: block;
    width: 100%;
    text-align: left;
    overflow-wrap: anywhere;
    padding: 0.6rem;
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .list button:hover,
  .list button:focus-visible {
    background: #8882;
  }
  .controls {
    align-self: start;
    padding: 1rem;
    display: grid;
    gap: 0.8rem;
    min-width: 0;
  }
  canvas {
    width: 100%;
    cursor: text;
    display: block;
  }
  label {
    font-size: 0.86rem;
    display: grid;
    gap: 0.5rem;
  }
  input[type='number'] {
    width: 6rem;
  }
  input[type='color'] {
    border: 0;
    cursor: pointer;
  }
  @media (max-width: 850px) {
    .layout {
      grid-template-columns: 1fr;
    }
  }
</style>
