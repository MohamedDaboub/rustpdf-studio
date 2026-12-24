<script lang="ts">
  import { Download, FileUp, ChevronDown, ChevronRight, Pencil } from 'lucide-svelte';
  import { exportResult } from './export';
  type Row = {
    key: string;
    depth: number;
    from: number;
    to: number;
    value: string;
    children: number;
    parent: number;
    branch: boolean;
  };
  let text = $state('{\n  "titre": "Mon document",\n  "pages": [1, 2, 3],\n  "publié": false\n}');
  let query = $state(''),
    message = $state(''),
    error = $state(''),
    draft = $state('');
  let collapsed = $state.raw(new Set<number>()),
    limit = $state(250),
    edit = $state(-1);
  let input: HTMLInputElement;
  // Use native validation and retain token offsets, including large integer literals and repeated keys.
  function parse(source: string) {
    const rows: Row[] = [];
    try {
      if (source.length > 4_000_000) throw Error('Limite de quatre millions de caractères.');
      JSON.parse(source);
      const tokens = source.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]]|[^\s,:\[\]{}"]+/g);
      const stack: number[] = [];
      let key: string | undefined;
      for (const token of tokens) {
        const value = token[0],
          from = token.index!;
        if (value === '}' || value === ']') {
          rows[stack.pop()!].to = from + 1;
          continue;
        }
        const parent = stack.at(-1) ?? -1;
        const container = rows[parent];
        if (container?.value === '{' && key === undefined) {
          key = JSON.parse(value);
          continue;
        }
        if (rows.length >= 50000 || stack.length > 128)
          throw Error('Limite de 50 000 éléments et 128 niveaux.');
        const branch = value === '{' || value === '[';
        rows.push({
          key: key ?? (container ? '[' + container.children + ']' : 'Racine'),
          depth: stack.length,
          from,
          to: from + value.length,
          value,
          children: 0,
          parent,
          branch,
        });
        if (container) container.children++;
        if (branch) stack.push(rows.length - 1);
        key = undefined;
      }
      return { rows, problem: '' };
    } catch (e) {
      return { rows: [], problem: e instanceof Error ? e.message : String(e) };
    }
  }
  const parsed = $derived(parse(text));
  const search = $derived(query.trim().toLowerCase());
  const visible = $derived.by(() => {
    const result: number[] = [];
    const include = new Set<number>();
    let hideBelow = Infinity;
    parsed.rows.forEach((row, i) => {
      if (search) {
        const value = row.value.startsWith('"') ? JSON.parse(row.value) : row.value;
        if (!row.key.toLowerCase().includes(search) && !value.toLowerCase().includes(search)) return;
        for (let j = i; j >= 0 && !include.has(j); j = parsed.rows[j].parent) include.add(j);
      } else if (row.depth <= hideBelow) {
        result.push(i);
        hideBelow = collapsed.has(i) ? row.depth : Infinity;
      }
    });
    return search ? [...include].sort((a, b) => a - b) : result;
  });
  function reset() {
    edit = -1;
    limit = 250;
    error = message = '';
    collapsed = new Set();
  }
  function toggle(i: number) {
    const set = new Set(collapsed);
    if (set.has(i)) set.delete(i);
    else set.add(i);
    collapsed = set;
  }
  function apply() {
    const row = parsed.rows[edit];
    try {
      JSON.parse(draft);
      const next = text.slice(0, row.from) + draft + text.slice(row.to);
      const result = parse(next);
      if (result.problem) throw Error(result.problem);
      text = next;
      reset();
    } catch {
      error = 'Valeur JSON invalide ou trop volumineuse. Entourez les chaînes de guillemets doubles.';
    }
  }
  async function load() {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 4_000_000) throw Error('Le fichier dépasse 4 Mo.');
      text = await file.text();
      query = '';
      reset();
    } catch (e) {
      error = String(e);
    }
  }
  async function save() {
    message = error = '';
    try {
      const snapshot = text;
      if (
        (await exportResult(new Blob([snapshot], { type: 'application/json' }), 'document.json')) &&
        snapshot === text
      )
        message = 'Enregistré';
    } catch (e) {
      error = String(e);
    }
  }
</script>

<div class="bar">
  <input hidden type="file" accept=".json,application/json" bind:this={input} onchange={load} />
  <button class="btn btn-secondary" onclick={() => input.click()}><FileUp size={16} /> Importer</button>
  <button class="btn btn-primary" disabled={!!parsed.problem || edit >= 0} onclick={save}>
    <Download size={16} /> Exporter le JSON
  </button>
  {#if !parsed.problem}<span role="status">
      {message || 'JSON valide'} · {parsed.rows.length} éléments
    </span>{/if}
</div>
{#if parsed.problem || error}<p role="alert">{parsed.problem || error}</p>{/if}
<div class="layout">
  <textarea class="input" aria-label="Source JSON" spellcheck="false" bind:value={text} oninput={reset}
  ></textarea>
  <section class="panel">
    <input
      class="input"
      type="search"
      placeholder="Rechercher une clé ou une valeur"
      aria-label="Recherche JSON"
      bind:value={query}
      oninput={() => {
        limit = 250;
        edit = -1;
        error = '';
      }}
    />
    <div class="tree">
      {#each visible.slice(0, limit) as i (i)}
        {@const row = parsed.rows[i]}
        <div class="node" style:padding-left={Math.min(row.depth, 20) * 14 + 'px'}>
          {#if row.branch}
            <button
              disabled={!!search}
              aria-label={row.key}
              aria-expanded={!!search || !collapsed.has(i)}
              onclick={() => toggle(i)}
            >
              {#if !search && collapsed.has(i)}<ChevronRight size={16} />{:else}<ChevronDown size={16} />{/if}
              <strong>{row.key}</strong>
              {row.value === '{' ? 'Objet' : 'Tableau'} ({row.children})
            </button>
          {:else}
            <button
              aria-label={'Modifier ' + row.key}
              onclick={() => {
                edit = i;
                draft = row.value;
                message = error = '';
              }}
            >
              <Pencil size={14} /><strong>{row.key}</strong> <code>{row.value}</code>
            </button>
          {/if}
        </div>
      {:else}
        <p>{parsed.problem ? 'Corrigez la source pour explorer le document.' : 'Aucun résultat.'}</p>
      {/each}
      {#if visible.length > limit}<button class="btn btn-secondary" onclick={() => (limit += 250)}>
          Afficher la suite
        </button>{/if}
    </div>
    {#if edit >= 0}
      <form
        onsubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <label>
          {parsed.rows[edit].key}<input class="input" aria-label="Valeur JSON" bind:value={draft} />
        </label>
        <div class="bar">
          <button class="btn btn-primary" type="submit">Appliquer</button>
          <button
            class="btn btn-secondary"
            type="button"
            onclick={() => {
              edit = -1;
              error = '';
            }}
          >
            Annuler
          </button>
        </div>
      </form>
    {/if}
  </section>
</div>

<style>
  .bar,
  .node button {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  .bar {
    margin: 16px 0;
  }
  .layout {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
    gap: 14px;
  }
  textarea.input {
    min-height: 320px;
    height: 60vh;
    resize: vertical;
    font-family: monospace;
    line-height: 1.55;
    padding: 16px;
  }
  .panel {
    min-width: 0;
    padding: 14px;
  }
  .input {
    width: 100%;
  }
  .tree {
    overflow: auto;
    max-height: 47vh;
    margin-top: 12px;
  }
  .node button {
    padding: 7px;
    text-align: start;
    border-radius: 6px;
    color: var(--text-secondary);
    width: 100%;
    font-size: 13px;
  }
  .node button:hover {
    background: var(--accent-soft);
  }
  strong,
  code {
    overflow-wrap: anywhere;
    min-width: 0;
    white-space: pre-wrap;
  }
  strong {
    color: var(--text-primary);
  }
  p,
  span,
  form {
    font-size: 13px;
    color: var(--text-secondary);
  }
  form {
    margin-top: 12px;
  }
  [role='alert'] {
    color: var(--danger);
    overflow-wrap: anywhere;
  }
</style>
