<script lang="ts">
  import Papa from 'papaparse';
  import { exportResult } from './export';
  import { Download, Plus, Trash2, ArrowUpDown, Undo2 } from 'lucide-svelte';
  let source = $state(''),
    query = $state(''),
    error = $state(''),
    page = $state(0),
    sortColumn = $state(-1),
    ascending = $state(true);
  let cells = $state<string[][]>([]),
    headers = $state<string[]>([]);
  let delimiter = $state(';');
  let undo = $state.raw<{ headers: string[]; rows: string[][] } | null>(null);
  let pageSize = 50;
  let filtered = $derived(
    cells
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => !query || row.some((v) => v.toLowerCase().includes(query.toLowerCase()))),
  );
  let displayed = $derived(filtered.slice(page * pageSize, (page + 1) * pageSize));
  let empties = $derived(cells.reduce((n, row) => n + row.filter((v) => !v.trim()).length, 0));
  function install(rows: string[][]) {
    if (rows.length === 0) throw Error('Tableau vide.');
    const max = rows.reduce((n, row) => Math.max(n, row.length), 0);
    if (max > 256 || max * rows.length > 300000) throw Error('Limite de 256 colonnes et 300 000 cellules.');
    const padded = rows.map((row) => Array.from({ length: max }, (_, i) => row[i] ?? ''));
    headers = padded[0];
    cells = padded.slice(1);
    page = 0;
    query = '';
    sortColumn = -1;
    undo = null;
  }
  function parse() {
    error = '';
    try {
      if (source.trim().startsWith('[')) {
        const data = JSON.parse(source);
        if (
          !Array.isArray(data) ||
          !data.length ||
          !data.every((r) => r && typeof r === 'object' && !Array.isArray(r))
        )
          throw Error('Un tableau JSON d’objets est attendu.');
        const keys = [...new Set(data.flatMap((r) => Object.keys(r)))];
        install([
          keys,
          ...data.map((r) =>
            keys.map((k) =>
              Object.hasOwn(r, k) ? (typeof r[k] === 'string' ? r[k] : JSON.stringify(r[k])) : '',
            ),
          ),
        ]);
      } else {
        const data = Papa.parse<string[]>(source, { skipEmptyLines: true });
        const problem = data.errors.find((e) => e.code !== 'UndetectableDelimiter');
        if (problem) throw Error(problem.message);
        install(data.data);
        delimiter = data.meta.delimiter;
      }
    } catch (e) {
      error = String(e);
    }
  }
  async function load(f?: File) {
    if (!f) return;
    if (f.size > 8000000) {
      error = 'Le fichier dépasse 8 Mo.';
      return;
    }
    source = await f.text();
    parse();
  }
  function rememberEdit() {
    undo = { headers: [...headers], rows: cells.map((row) => [...row]) };
  }
  function remember() {
    rememberEdit();
    page = 0;
    sortColumn = -1;
  }
  function order(i: number) {
    const direction = sortColumn !== i || !ascending;
    remember();
    ascending = direction;
    sortColumn = i;
    const collator = new Intl.Collator('fr', { numeric: true });
    cells.sort((a, b) => (direction ? 1 : -1) * collator.compare(a[i], b[i]));
  }
  function dedupe() {
    remember();
    const seen = new Set<string>();
    cells = cells.filter((row) => {
      const key = JSON.stringify(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function addRow() {
    remember();
    query = '';
    cells.push(headers.map(() => ''));
    page = Math.floor((cells.length - 1) / pageSize);
  }
  function addColumn() {
    remember();
    headers.push('Colonne ' + (headers.length + 1));
    for (const row of cells) row.push('');
  }
  async function save(json: boolean) {
    error = '';
    try {
      if (json && (new Set(headers).size !== headers.length || headers.some((h) => !h.trim())))
        throw Error('Donnez un nom unique à chaque colonne pour exporter en JSON.');
      const data = json
        ? JSON.stringify(
            filtered.map(({ row }) => Object.fromEntries(headers.map((h, i) => [h, row[i]]))),
            null,
            2,
          )
        : Papa.unparse([[...headers], ...filtered.map(({ row }) => row)], {
            delimiter,
            escapeFormulae: true,
          });
      await exportResult(
        new Blob([data], { type: json ? 'application/json' : 'text/csv' }),
        json ? 'donnees.json' : 'tableau.csv',
      );
    } catch (e) {
      error = String(e);
    }
  }
</script>

{#if !headers.length}
  <p>Collez un tableau avec en-têtes ou importez un fichier CSV, TSV ou JSON.</p>
  <input type="file" accept=".csv,.tsv,.json,.txt" onchange={(e) => load(e.currentTarget.files?.[0])} />
  <textarea class="input" aria-label="Contenu du tableau" bind:value={source}></textarea>
  <div class="row">
    <button class="btn btn-primary" onclick={parse}>Ouvrir le tableau</button>
    <button
      class="btn btn-secondary"
      onclick={() => {
        source = 'Produit;Quantité;Prix\nCarnet;12;8\nCrayon;30;1\nCrayon;30;1\nEnveloppe;20;';
        parse();
      }}
    >
      Exemple
    </button>
  </div>
{:else}
  <div class="row">
    <input
      type="search"
      class="input"
      placeholder="Filtrer les lignes…"
      aria-label="Filtrer les lignes"
      bind:value={query}
      oninput={() => (page = 0)}
    />
    <button class="btn btn-secondary" onclick={addRow}><Plus size={14} />Ligne</button>
    <button class="btn btn-secondary" onclick={addColumn}><Plus size={14} />Colonne</button>
    <button class="btn btn-secondary" onclick={dedupe}>Retirer les doublons</button>
    <button
      class="btn btn-secondary"
      disabled={!undo}
      onclick={() => {
        if (undo) install([undo.headers, ...undo.rows]);
      }}
    >
      <Undo2 size={14} />Annuler
    </button>
  </div>
  <p>
    {filtered.length} / {cells.length} lignes · {headers.length} colonnes · {empties} cellules vides au total
  </p>
  <div class="grid">
    <table>
      <thead>
        <tr>
          <th>N°</th>{#each headers as h, i}<th>
              <div>
                <input aria-label={'Colonne ' + (i + 1)} bind:value={headers[i]} onfocus={rememberEdit} />
                <button aria-label={'Trier ' + h} onclick={() => order(i)}><ArrowUpDown size={15} /></button>
                <button
                  disabled={headers.length <= 1}
                  aria-label={'Supprimer la colonne ' + h}
                  onclick={() => {
                    remember();
                    headers.splice(i, 1);
                    cells.forEach((row) => row.splice(i, 1));
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each displayed as { row, i } (row)}
          <tr>
            <th>
              <button
                aria-label={'Retirer la ligne ' + (i + 1)}
                onclick={() => {
                  remember();
                  cells.splice(i, 1);
                }}
              >
                {i + 1} ×
              </button>
            </th>
            {#each row as v, j}<td class:missing={!v.trim()}>
                <input
                  aria-label={headers[j] + ' ligne ' + (i + 1)}
                  bind:value={row[j]}
                  onfocus={rememberEdit}
                />
              </td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <div class="row">
    <button class="btn btn-secondary" disabled={!page} onclick={() => page--}>Précédent</button>
    {page + 1} / {Math.max(1, Math.ceil(filtered.length / pageSize))}
    <button
      class="btn btn-secondary"
      disabled={(page + 1) * pageSize >= filtered.length}
      onclick={() => page++}
    >
      Suivant
    </button>
    <select class="select" aria-label="Séparateur" bind:value={delimiter}>
      <option value=";">Point-virgule</option><option value=",">Virgule</option><option value={'\t'}>
        Tabulation
      </option><option value="|">Barre verticale</option>
    </select>
    <button class="btn btn-primary" onclick={() => save(false)}><Download size={15} />CSV</button>
    <button class="btn btn-primary" onclick={() => save(true)}>JSON</button>
  </div>
  <p>
    Les exports incluent toutes les lignes filtrées. Le CSV neutralise les valeurs qui ressemblent à des
    formules. Le JSON conserve les cellules en texte.
  </p>
  <button
    class="btn btn-secondary"
    onclick={() => {
      source = Papa.unparse([headers, ...cells], { delimiter });
      headers = [];
      error = '';
    }}
  >
    Revenir à la source modifiée
  </button>
{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
  .grid {
    overflow: auto;
    max-height: 50vh;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
  }
  table {
    border-collapse: collapse;
    min-width: 100%;
    background: var(--bg-surface);
  }
  thead {
    position: sticky;
    top: 0;
    background: var(--bg-elevated);
  }
  th div,
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  td,
  th {
    border: 1px solid var(--border-subtle);
    padding: 2px;
  }
  th {
    white-space: nowrap;
  }
  .grid input {
    width: 100%;
    min-width: 128px;
    border: 0;
    padding: 8px;
    background: transparent;
  }
  .grid button {
    padding: 7px;
    color: var(--text-secondary);
  }
  .grid button:hover {
    color: var(--accent);
  }
  .missing {
    background: var(--warning-soft);
  }
  textarea {
    margin-block: 14px;
    min-height: 230px;
    font: 14px var(--font-mono);
  }
  .row {
    flex-wrap: wrap;
    margin: 15px 0;
  }
  .row input,
  .select {
    width: auto;
  }
  p {
    color: var(--text-secondary);
    margin: 14px 0;
  }
  [role='alert'] {
    color: var(--danger);
  }
</style>
