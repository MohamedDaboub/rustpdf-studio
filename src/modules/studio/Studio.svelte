<script lang="ts">
  import { appStore } from '$lib/stores/app.svelte';
  import { actions, matches, matchesNative } from './catalog';
  import type { Family } from './types';
  import Runner from './Runner.svelte';
  import {
    ArrowLeft,
    Star,
    Clock3,
    Search,
    ArrowUpRight,
    FileText,
    CodeXml,
    Table2,
    Image,
    CaseSensitive,
    FileArchive,
    Calculator,
    BriefcaseBusiness,
    Palette,
    AudioLines,
    AtSign,
    LockKeyhole,
  } from 'lucide-svelte';
  import { onMount, untrack } from 'svelte';
  import type { LazyViewLoader } from '$lib/app/registry';
  const views: Record<string, LazyViewLoader> = {
    'Modifier une ligne de texte PDF': () => import('./PdfReplace.svelte'),
    'Calculatrice graphique': () => import('./Graph.svelte'),
    'Restaurer une zone sur plusieurs pages PDF': () => import('./PdfRestore.svelte'),
    'Éditeur et explorateur JSON': () => import('./JsonStudio.svelte'),
    'Rendre un PDF recherchable (OCR)': () => import('./Ocr.svelte'),
    'Effacer une zone par restauration': () => import('./Retouch.svelte'),
    'Éditeur de calques': () => import('./Layers.svelte'),
    'Éditeur Markdown, HTML et CSS': () => import('./Editor.svelte'),
    'Capturer écran, caméra ou micro': () => import('./Capture.svelte'),
    'Lire et présenter un PDF': () => import('./Reader.svelte'),
    'Minuteur et chronomètre': () => import('./Clock.svelte'),
    'Tableur CSV, TSV et JSON': () => import('./Sheet.svelte'),
    'Tester le clavier': () => import('./Keyboard.svelte'),
    'Dessin pixel par pixel': () => import('./PixelArt.svelte'),
  };
  const native: Partial<Record<Family, string[]>> = {
    PDF: [
      'pdf.compress',
      'pdf.merge',
      'pdf.split',
      'pdf.sign',
      'pdf.redact',
      'pdf.organize',
      'pdf.security',
      'pdf.convert',
      'pdf.from_images',
      'pdf.to_images',
      'pdf.extract_images',
      'pdf.compare',
      'pdf.export_text',
      'pdf.watermark',
      'pdf.metadata',
      'office.pdfa',
    ],
    Images: [
      'image.convert',
      'image.filters',
      'image.ocr',
      'image.remove_bg',
      'image.collage',
      'image.resize',
    ],
    Fichiers: ['storage.zip_extract', 'batch.queue', 'merge.studio', 'projects.workspace'],
    Médias: [
      'video.compress',
      'video.convert',
      'video.trim',
      'video.edit',
      'video.frames',
      'video.resize',
      'video.gif',
      'video.extract_audio',
      'video.merge',
      'video.mute',
      'video.subtitles',
      'video.enhance',
      'audio.convert',
      'audio.trim',
      'audio.effects',
      'audio.merge',
    ],
    Texte: ['latex.studio', 'office.markdown'],
    Données: ['office.csv', 'office.suite'],
  };
  let links = $derived(
    appStore.modules.filter(
      (m) =>
        (group === 'Tous'
          ? !!appStore.studioQuery.trim() || ['pdf.compress', 'pdf.merge', 'pdf.convert', 'image.convert', 'video.compress'].includes(m.id)
          : native[group as Family]?.includes(m.id)
        ) && matchesNative(m,appStore.studioQuery),
    ),
  );

  const icons = {
    PDF: FileText,
    Texte: CaseSensitive,
    Données: Table2,
    Développement: CodeXml,
    Images: Image,
    Design: Palette,
    Fichiers: FileArchive,
    Utilitaires: Calculator,
    Entreprise: BriefcaseBusiness,
    Médias: AudioLines,
    'Réseaux sociaux': AtSign,
    Sécurité: LockKeyhole,
  };
  const groups = Object.keys(icons) as Family[];
  function read(key: string): string[] {
    try {
      const value = JSON.parse(localStorage.getItem('studio.' + key) || '[]');
      return Array.isArray(value) ? value.filter((n) => actions.some((x) => x.name === n)) : [];
    } catch {
      return [];
    }
  }
  let favorites = $state(read('favorites'));
  let recent = $state(read('recent'));
  let group = $state<Family | 'Tous' | 'Favoris' | 'Récents'>('Tous');
  let selected = $derived(actions.find((x) => x.name === appStore.studioAction));
  let filtered = $derived(
    actions
      .filter(
        (x) =>
          (group === 'Tous' ||
            group === x.family ||
            (group === 'Favoris' && favorites.includes(x.name)) ||
            (group === 'Récents' && recent.includes(x.name))) &&
          matches(x, appStore.studioQuery),
      )
      .sort((a, b) => (group === 'Récents' ? recent.indexOf(a.name) - recent.indexOf(b.name) : 0)),
  );
  let root: HTMLElement;
  function top() {
    root.closest('main')?.scrollTo(0, 0);
  }
  function remember(name: string) {
    recent = [name, ...recent.filter((x) => x !== name)].slice(0, 18);
    localStorage.setItem('studio.recent', JSON.stringify(recent));
  }
  function star(name: string) {
    favorites = favorites.includes(name) ? favorites.filter((n) => n !== name) : [name, ...favorites];
    localStorage.setItem('studio.favorites', JSON.stringify(favorites));
  }
  onMount(top);
  $effect(() => {
    const name = selected?.name;
    if (name) {
      top();
      rememberNew(name);
    }
  });
  function rememberNew(name: string) {
    untrack(() => remember(name));
  }
</script>

<section bind:this={root} class="studio animate-enter">
  {#if selected}
    <header>
      <button
        class="btn btn-secondary"
        onclick={() => {
          appStore.studioAction = '';
          top();
        }}
      >
        <ArrowLeft size={16} /> Atelier local
      </button>
      <span>{selected.family}</span>
      <button
        class="pin"
        aria-label="Favori"
        aria-pressed={favorites.includes(selected.name)}
        onclick={() => star(selected!.name)}
      >
        <Star size={18} />
      </button>
    </header>
    <h1>{selected.name}</h1>
    {#key selected.name}
      {#if views[selected.name]}
        {#await views[selected.name]()}
          <progress aria-label="Chargement"></progress>
        {:then mod}
          <mod.default />
        {:catch err}
          <p role="alert">{String(err)}</p>
        {/await}
      {:else}
        <Runner item={selected} />
      {/if}
    {/key}
  {:else}
    <header>
      <div>
        <h1>Atelier local</h1>
        <p>{actions.length} outils · {groups.length} catégories · Sans connexion</p>
      </div>
      <label class="find">
        <Search size={17} /><input
          type="search"
          aria-label="Rechercher un outil"
          placeholder="Filtrer par nom ou par usage…"
          bind:value={appStore.studioQuery}
        />
      </label>
    </header>
    <div class="filters">
      <button class:chosen={group === 'Tous'} onclick={() => (group = 'Tous')}>Tous</button>
      <button class:chosen={group === 'Favoris'} onclick={() => (group = 'Favoris')}>
        <Star size={14} /> Favoris
      </button>
      <button class:chosen={group === 'Récents'} onclick={() => (group = 'Récents')}>
        <Clock3 size={14} /> Récents
      </button>
      {#each groups as g}
        <button class:chosen={group === g} onclick={() => (group = g)}>{g}</button>
      {/each}
    </div>
    {#if group === 'Récents' && recent.length}
      <button
        class="btn btn-secondary"
        onclick={() => {
          recent = [];
          localStorage.removeItem('studio.recent');
        }}
      >
        Effacer la liste
      </button>
    {/if}
    {#if links.length}
      <div class="native">
        {#each links as m}
          <button type="button" class="btn btn-secondary" onclick={() => appStore.openTool(m.id)}>
            {m.name}<ArrowUpRight size={14} />
          </button>
        {/each}
      </div>
    {/if}
    {#if !filtered.length && !links.length}
      <p>
        {group === 'Favoris' && !favorites.length
          ? 'Sélectionnez l’étoile d’un outil pour le retrouver ici.'
          : group === 'Récents' && !recent.length
            ? 'Les outils ouverts apparaîtront ici.'
            : 'Aucun outil trouvé.'}
      </p>
      <button
        class="btn btn-secondary"
        onclick={() => {
          group = 'Tous';
          appStore.studioQuery = '';
        }}
      >
        Afficher tous les outils
      </button>
    {/if}
    {#each group === 'Récents' ? ['Récents'] : groups as g}
      {@const items = group === 'Récents' ? filtered : filtered.filter((x) => x.family === g)}
      {#if items.length}
        {@const Icon = icons[g as Family] ?? Clock3}
        <h2><Icon size={18} /> {g} <small>{items.length}</small></h2>
        <div class="grid">
          {#each items as item}
            <div class="entry">
              <button
                class="open"
                title={item.hint || item.name}
                onclick={() => (appStore.studioAction = item.name)}
              >
                {item.name}<ArrowUpRight size={14} />
              </button>
              <button
                class="pin"
                aria-label={'Favori · ' + item.name}
                aria-pressed={favorites.includes(item.name)}
                onclick={() => star(item.name)}
              >
                <Star size={15} />
              </button>
            </div>
          {/each}
        </div>
      {/if}
    {/each}
  {/if}
</section>

<style>
  .native {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 12px;
  }
  .studio {
    max-width: 1320px;
    margin: auto;
  }
  header,
  .filters,
  .find,
  h2,
  .entry,
  .open,
  .pin,
  .filters button {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  header {
    justify-content: space-between;
    margin-bottom: 20px;
    flex-wrap: wrap;
  }
  header span,
  p,
  small {
    color: var(--text-secondary);
    font-size: 13px;
  }
  h1 {
    font: 700 29px var(--font-display);
    margin: 0 0 6px;
  }
  h2 {
    margin: 26px 0 12px;
    font: 650 18px var(--font-display);
  }
  h2 :global(svg) {
    color: var(--accent);
  }
  .find {
    padding: 12px 14px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    width: min(380px, 100%);
  }
  .find:focus-within {
    border-color: var(--accent);
  }
  .find input {
    outline: none;
    background: transparent;
    border: none;
    width: 100%;
  }
  .filters {
    flex-wrap: wrap;
    gap: 6px;
    border-bottom: 1px solid var(--border-subtle);
    padding-bottom: 18px;
  }
  .filters button {
    padding: 7px 10px;
    color: var(--text-secondary);
    font-weight: 550;
    font-size: 13px;
    border-radius: var(--radius-sm);
  }
  .filters .chosen,
  .filters button:hover,
  .pin:hover,
  .pin[aria-pressed='true'] {
    color: var(--accent);
    background: var(--accent-soft);
  }
  .pin[aria-pressed='true'] :global(svg) {
    fill: currentColor;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
    gap: 7px;
  }
  .entry {
    gap: 0;
    border-radius: 8px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    padding-inline-end: 6px;
    transition: background 0.2s;
  }
  .entry:hover,
  .entry:focus-within {
    background: var(--bg-card-hover);
    border-color: var(--border-strong);
  }
  .open {
    flex: 1;
    align-self: stretch;
    justify-content: space-between;
    text-align: start;
    padding: 13px;
    min-height: 53px;
    font-size: 13px;
    font-weight: 550;
  }
  .open :global(svg) {
    flex: none;
    color: var(--text-muted);
  }
  .pin {
    padding: 8px;
    color: var(--text-secondary);
    border-radius: 6px;
  }
</style>
