<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { invoke, isTauri } from '@tauri-apps/api/core';
  import { makeSearchable } from './ocr';
  import { exportResult } from './export';
  import { Download, ScanText } from 'lucide-svelte';
  let choices = $state<string[]>([]),
    langs = $state<string[]>([]),
    auto = $state(true),
    dpi = $state(250),
    skip = $state(true);
  let file = $state<File>(),
    result = $state.raw<Awaited<ReturnType<typeof makeSearchable>>>();
  let page = $state(0),
    total = $state(0),
    busy = $state(false),
    error = $state(''),
    note = $state('');
  let controller: AbortController | undefined;
  const names: Record<string, string> = {
    fra: 'Français',
    eng: 'Anglais',
    ara: 'Arabe',
    ita: 'Italien',
    deu: 'Allemand',
    spa: 'Espagnol',
    por: 'Portugais',
  };
  function message(e: unknown) {
    return e && typeof e === 'object' && 'message' in e ? String(e.message) : String(e);
  }
  async function detect() {
    error = '';
    if (!isTauri()) {
      error = 'Ouvrez l’application de bureau pour utiliser Tesseract.';
      return;
    }
    try {
      choices = await invoke<string[]>('ocr_languages');
      langs = [choices.includes('fra') ? 'fra' : choices[0]];
    } catch (e) {
      error = message(e);
    }
  }
  onMount(() => {
    void detect();
  });
  onDestroy(() => controller?.abort());
  async function start() {
    if (!file || busy || (!auto && !langs.length)) return;
    busy = true;
    error = '';
    note = '';
    result = undefined;
    page = total = 0;
    controller = new AbortController();
    try {
      const output = await makeSearchable(file, auto ? 'auto' : langs.join('+'), dpi, skip, controller.signal, (n, t) => {
        page = n;
        total = t;
      });
      if (!controller.signal.aborted) result = output;
    } catch (e) {
      if (controller.signal.aborted) note = 'Traitement annulé.';
      else error = message(e);
    } finally {
      busy = false;
    }
  }
  async function save(pdf: boolean) {
    if (!file || !result) return;
    const data = pdf ? result.pdf : new Blob([result.text], { type: 'text/plain;charset=utf-8' });
    if (!data) return;
    try {
      if (
        await exportResult(
          data,
          file.name.replace(/\.pdf$/i, '').slice(0, 100) + '-ocr.' + (pdf ? 'pdf' : 'txt'),
        )
      )
        note = 'Fichier enregistré.';
    } catch (e) {
      error = message(e);
    }
  }
</script>

<p>
  Ajoutez une couche de texte invisible pour chercher et copier les mots de vos scans. Le traitement utilise
  Tesseract sur cet appareil.
</p>
<section class="panel">
  {#if choices.length}
    <fieldset disabled={busy}>
      <label>
        Document PDF · 128 Mio maximum<input
          class="input"
          type="file"
          accept=".pdf,application/pdf"
          onchange={(e) => {
            file = e.currentTarget.files?.[0];
            result = undefined;
            error = note = '';
          }}
        />
      </label>
      <strong>Langues du document</strong>
      <label class="choice"><input type="checkbox" bind:checked={auto}/> Automatique par page · français, anglais et arabe</label>
      {#if !auto}
      <div>
        {#each choices as lang}
          <label class="choice">
            <input
              type="checkbox"
              value={lang}
              bind:group={langs}
              disabled={langs.length >= 4 && !langs.includes(lang)}
            />{names[lang] || lang}
          </label>
        {/each}
      </div>
      {/if}
      <label>
        Résolution de lecture<select class="select" bind:value={dpi}>
          <option value={150}>150 ppp · rapide</option><option value={250}>250 ppp · standard</option><option
            value={300}
          >
            300 ppp · petits caractères
          </option>
        </select>
      </label>
      <label class="choice">
        <input type="checkbox" bind:checked={skip} /> Ignorer les pages qui contiennent déjà du texte
      </label>
      {#if !skip}<small>
          Les pages déjà indexées peuvent contenir du texte en double après traitement.
        </small>{/if}
      <button class="btn btn-primary" disabled={!file || (!auto && !langs.length)} onclick={start}>
        <ScanText size={16} /> Reconnaître le texte
      </button>
    </fieldset>
  {:else if !error}<p>Détection des langues…</p>
  {:else}<button class="btn btn-secondary" onclick={detect}>Détecter à nouveau Tesseract</button>{/if}
  {#if busy}
    <p role="status">{total ? 'Page ' + page + ' sur ' + total : 'Lecture du document…'}</p>
    <progress max={total || 1} value={Math.max(0, page - 1)}></progress>
    <button
      class="btn btn-secondary"
      onclick={() => {
        controller?.abort();
        note = 'Arrêt après la page en cours.';
      }}
    >
      Annuler
    </button>
  {/if}
  {#if result}
    <p role="status">
      {result.added} page(s) indexée(s) · {result.skipped} déjà lisible(s) · {result.empty} sans texte détecté
    </p>
    {#if !result.pdf}<p>Aucune couche ajoutée. Le PDF d’origine reste inchangé.</p>{/if}
    {#if result.recognition.length}
      <details><summary>Langues de reconnaissance par page</summary>
      {#each result.recognition as row}<p>Page {row.page} · {row.code.split('+').map(code=>names[code]||code).join(' + ')}</p>{/each}
      </details>
    {/if}
    <div>
      {#if result.pdf}<button class="btn btn-primary" onclick={() => save(true)}>
          <Download size={16} /> Enregistrer le PDF
        </button>{/if}
      <button class="btn btn-secondary" onclick={() => save(false)}>Exporter le texte</button>
    </div>
    <textarea class="input" aria-label="Texte extrait" rows="10" readonly value={result.text}></textarea>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if note}<p role="status">{note}</p>{/if}
</section>

<style>
  section {
    padding: 20px;
    margin-top: 18px;
    max-width: 900px;
  }
  section,
  fieldset,
  label {
    display: grid;
    gap: 14px;
    min-width: 0;
  }
  fieldset {
    padding: 0;
    border: none;
  }
  div,
  .choice {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .choice {
    gap: 7px;
    cursor: pointer;
  }
  button {
    justify-self: start;
  }
  progress,
  textarea {
    width: 100%;
  }
  textarea {
    resize: vertical;
    min-height: 180px;
  }
  p,
  small {
    line-height: 1.55;
  }
  [role='alert'] {
    color: var(--danger, #dd634a);
  }
</style>
