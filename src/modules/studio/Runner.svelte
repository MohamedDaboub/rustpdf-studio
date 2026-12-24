<script lang="ts">
  import { exportResult } from './export';
  import { Copy, Download, Play, FileUp, RotateCcw } from 'lucide-svelte';
  import { untrack } from 'svelte';
  import type { Action, Output } from './types';
  let { item }: { item: Action } = $props();
  let source = $state('');
  let values = $state(untrack(() => item.fields?.map((f) => f.value) || []));
  let files = $state<File[]>([]);
  let result = $state.raw<Exclude<Output, string>>();
  let busy = $state(false);
  let error = $state('');
  let feedback = $state('');
  let url = $state('');
  let fileInput = $state<HTMLInputElement>()!;
  let input = $state<HTMLInputElement>()!;
  $effect(() => {
    const blob = result?.blob;
    const old = blob ? URL.createObjectURL(blob) : '';
    url = old;
    return () => {
      if (old) URL.revokeObjectURL(old);
    };
  });
  function clear() {
    result = undefined;
    feedback = '';
    error = '';
  }
  function reset() {
    clear();
    values = item.fields?.map((f) => f.value) || [];
    source = '';
    files = [];
    if (fileInput) fileInput.value = '';
  }
  async function loadText() {
    const file = input.files?.[0];
    if (!file) return;
    clear();
    input.value = '';
    if (file.size > 8 * 1024 * 1024) {
      error = 'Le fichier texte dépasse 8 Mo.';
      return;
    }
    try {
      source = await file.text();
    } catch {
      error = 'Lecture impossible.';
    }
  }
  async function run() {
    if (busy) return;
    clear();
    if (item.files && !files.length) {
      error = 'Choisissez un fichier.';
      return;
    }
    if (files.reduce((sum, f) => sum + f.size, 0) > 256 * 1024 * 1024) {
      error =
        'La sélection dépasse les 256 Mo de cet atelier. Utilisez les modules natifs pour les fichiers volumineux.';
      return;
    }
    busy = true;
    try {
      await new Promise((resolve) => setTimeout(resolve, 16));
      const out = await item.run(
        source,
        values.map((v) => String(v ?? '')),
        [...files],
      );
      result = typeof out === 'string' ? { text: out } : out;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(result?.text ?? '');
      feedback = 'Copié';
    } catch {
      error = 'Copie impossible. Sélectionnez le résultat pour le copier.';
    }
  }
  async function save() {
    const data = result?.blob ?? new Blob([result?.text ?? ''], { type: 'text/plain' });
    try {
      if (await exportResult(data, result?.filename || 'resultat.txt')) feedback = 'Enregistré';
    } catch (e) {
      error = (e as Error).message || String(e);
    }
  }
</script>

{#if item.hint}<p>{item.hint}</p>{/if}
<div class="work">
  <form
    class="panel"
    onsubmit={(e) => {
      e.preventDefault();
      void run();
    }}
    oninput={clear}
  >
    <fieldset disabled={busy}>
      {#if item.files}
        <label class="picker">
          <FileUp size={22} />
          {item.multiple ? 'Sélectionner les fichiers' : 'Sélectionner un fichier'}
          <input
            type="file"
            {...item.name === 'Inventaire d’un dossier' ? { webkitdirectory: true } : {}}
            accept={item.files}
            multiple={item.multiple}
            bind:this={fileInput}
            onchange={() => (files = Array.from(fileInput.files || []))}
          />
        </label>
        {#if files.length}<p>{files.map((f) => f.name).join(' · ')}</p>{/if}
      {/if}
      {#if !item.noText}
        <div class="row">
          <strong>Source</strong>
          <input type="file" hidden bind:this={input} onchange={loadText} />
          <button type="button" class="link" onclick={() => input.click()}>Importer un texte</button>
          {#if item.sample}<button
              type="button"
              class="link"
              onclick={() => {
                clear();
                source = item.sample || '';
              }}
            >
              Exemple
            </button>{/if}
        </div>
        <textarea
          class="input"
          aria-label="Source"
          bind:value={source}
          placeholder={item.sample || 'Saisissez ou collez votre texte…'}
          spellcheck="false"></textarea>
      {/if}
      <div class="fields">
        {#each item.fields || [] as f, i}
          <label>
            {f.label}
            {#if f.choices}
              <select class="select" bind:value={values[i]}>
                {#each f.choices as opt}<option value={opt}>{opt}</option>{/each}
              </select>
            {:else}
              <input
                class="input"
                type={f.type || 'text'}
                step="any"
                value={values[i]}
                autocomplete="off"
                oninput={(e) => (values[i] = e.currentTarget.value)}
              />
            {/if}
          </label>
        {/each}
      </div>
      <div class="row">
        <button class="btn btn-primary" type="submit">
          <Play size={14} />{busy ? 'Traitement…' : 'Exécuter'}
        </button>
        <button class="btn btn-secondary" type="button" onclick={reset}>
          <RotateCcw size={14} />Réinitialiser
        </button>
      </div>
    </fieldset>
    {#if error}<p role="alert">{error}</p>{/if}
  </form>
  <section class="panel" aria-live="polite">
    <div class="row">
      <strong>Résultat</strong>
      {#if result?.text}<button class="btn btn-secondary" onclick={copy}>
          <Copy size={14} />Copier
        </button>{/if}
      {#if result?.blob || result?.text}<button class="btn btn-secondary" onclick={save}>
          <Download size={14} />Enregistrer
        </button>{/if}
    </div>
    {#if feedback}<p>{feedback}</p>{/if}
    {#if busy}<progress></progress>
    {:else if result}
      {#if result.blob && url}
        {#if result.blob.type.startsWith('image/')}<img src={url} alt="Résultat" />
        {:else if result.blob.type.startsWith('audio/')}<audio controls src={url}></audio>
        {/if}
        <p>{result.filename} · {Math.ceil(result.blob.size / 1024)} Ko</p>
      {/if}
      {#if result.text}<pre>{result.text}</pre>{:else if !result.blob}<p>Résultat vide.</p>{/if}
    {:else}<p>Le résultat s’affichera ici après le traitement local.</p>{/if}
  </section>
</div>

<style>
  .work {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(345px, 100%), 1fr));
    gap: 16px;
    margin-top: 20px;
    align-items: start;
  }
  .panel {
    padding: 18px;
    min-width: 0;
  }
  fieldset {
    display: grid;
    gap: 15px;
    min-width: 0;
    padding: 0;
    border: 0;
  }
  .row {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
  }
  strong {
    margin-inline-end: auto;
  }
  p,
  label {
    color: var(--text-secondary);
    font-size: 13px;
    overflow-wrap: anywhere;
    line-height: 1.55;
  }
  p {
    margin: 12px 0;
  }
  [role='alert'] {
    color: var(--danger);
  }
  .link {
    color: var(--accent);
    font-weight: 550;
    font-size: 13px;
  }
  textarea,
  pre {
    font: 13px/1.6 var(--font-mono);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    tab-size: 2;
  }
  pre {
    margin: 16px 0 0;
    max-height: 58vh;
    overflow: auto;
    user-select: text;
  }
  textarea {
    height: 245px;
    resize: vertical;
    min-height: 110px;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(175px, 100%), 1fr));
    gap: 12px;
  }
  label {
    display: grid;
    gap: 5px;
    min-width: 0;
  }
  .picker {
    padding: 22px;
    border: 1px dashed var(--border-strong);
    border-radius: 8px;
    cursor: pointer;
    background: var(--bg-input);
  }
  input,
  select {
    min-width: 0;
    max-width: 100%;
  }
  audio,
  img,
  progress {
    display: block;
    max-width: 100%;
    margin: 16px auto 0;
  }
  img {
    max-height: 50vh;
    object-fit: contain;
  }
</style>
