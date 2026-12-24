<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { EditorState, Compartment } from '@codemirror/state';
  import { EditorView, lineNumbers, keymap } from '@codemirror/view';
  import { defaultKeymap, history, historyKeymap, undo, redo } from '@codemirror/commands';
  import { StreamLanguage, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
  import { markdown } from '@codemirror/lang-markdown';
  import { html } from '@codemirror/legacy-modes/mode/xml';
  import { css } from '@codemirror/legacy-modes/mode/css';
  import { oneDark } from '@codemirror/theme-one-dark';
  import DOMPurify from 'dompurify';
  import { marked } from 'marked';
  import {
    Bold,
    Italic,
    Strikethrough,
    Heading2,
    Quote,
    List,
    ListOrdered,
    Code,
    Table2,
    Undo2,
    Redo2,
    FileUp,
    Download,
    FileCode2,
    Maximize2,
    Minimize2,
    LockKeyhole,
  } from 'lucide-svelte';
  import { appStore } from '$lib/stores/app.svelte';
  import { exportResult } from './export';

  type Source = 'Markdown' | 'HTML';
  type Tab = Source | 'CSS';
  const tabs: Tab[] = ['Markdown', 'HTML', 'CSS'];
  const styles =
    'body {\n  font: 16px/1.65 system-ui, sans-serif;\n  color: #202839;\n  background: white;\n  margin: 0 auto;\n  padding: 2rem;\n  overflow-wrap: anywhere;\n}\nh1, h2, h3 { line-height: 1.2; }\nh1 { margin-top: 0; }\nblockquote { margin: 1.25rem 0; padding: 0 1rem; border-left: 3px solid #d9482b; color: #49566b; }\ntable { border-collapse: collapse; width: 100%; }\nth, td { padding: .5rem; border: 1px solid #dbe1ea; text-align: left; }\nth, pre, code { background: #f3f5f8; }\npre { padding: 1rem; overflow: auto; }\nimg { max-width: 100%; height: auto; }';
  const example =
    '# Carnet de projet\n\n## À préparer\n\n- Définir les **priorités** de la semaine\n- Réunir les documents\n- Planifier une revue\n\n> Une décision par point, avec une date et un responsable.\n\n| Étape | Échéance |\n| --- | --- |\n| Relecture | Lundi |\n| Validation | Jeudi |';
  const initial = {
    Markdown: example,
    HTML: '<article>\n  <h1>Carnet de projet</h1>\n  <p>Les objectifs de la <strong>semaine</strong></p>\n</article>',
    CSS: styles,
  };
  const source = $state({ ...initial });
  let current = $state<Tab>('Markdown');
  let active = $state<Source>('Markdown');
  let preview = $state('');
  let previewOnly = $state(false);
  let error = $state('');
  let message = $state('');
  let busy = $state(false);
  let input: HTMLInputElement;
  let host: HTMLDivElement;
  let editor: EditorView;
  const theme = new Compartment();
  const states = new Map<Tab, EditorState>();
  const limit = 1_000_000;

  // Only passive HTML content is allowed. Preview and export share the same policy.
  const allowed =
    'article section header footer main aside div span p strong em b i s sub sup small ins del mark kbd pre code samp var h1 h2 h3 h4 h5 h6 blockquote br hr ol ul li dl dt dd table thead tbody tfoot th td tr caption col colgroup details summary time figure figcaption abbr address a img u bdi bdo'.split(
      ' ',
    );
  function cleanMarkup(kind: Source, value: string) {
    if (value.length > limit) throw Error('Document trop volumineux. Limite de 1 million de caractères.');
    const raw = kind === 'Markdown' ? marked.parse(value, { async: false, gfm: true }) : value;
    // The input stays in an inert template. Its nodes are never attached to the application.
    const inert = document.createElement('template');
    inert.innerHTML = raw;
    const safe = DOMPurify.sanitize(inert.content, {
      ALLOWED_TAGS: allowed,
      ALLOWED_ATTR: [
        'class',
        'id',
        'title',
        'lang',
        'dir',
        'alt',
        'width',
        'height',
        'colspan',
        'rowspan',
        'scope',
        'start',
        'open',
        'style',
        'src',
        'href',
      ],
      ALLOW_DATA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    });
    if (!safe) throw Error('Impossible de préparer un aperçu de ce document.');
    for (const node of safe.querySelectorAll('[href]')) {
      if (node.localName !== 'a' || !node.getAttribute('href')?.startsWith('#')) node.removeAttribute('href');
    }
    for (const node of safe.querySelectorAll('[src]')) {
      if (
        node.localName !== 'img' ||
        !/^data:image\/(?:jpeg|png|gif|webp);base64,/i.test(node.getAttribute('src') ?? '')
      )
        node.removeAttribute('src');
    }
    const result = document.createElement('template');
    result.content.append(safe);
    return result.innerHTML;
  }
  function page(kind: Source, text: string, stylesheet: string) {
    if (stylesheet.length > limit) throw Error('Limitez la feuille de style à 1 million de caractères.');
    const policy =
      "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; connect-src 'none'";
    return (
      '<!doctype html>\n<html lang="fr"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="' +
      policy +
      '">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Document</title>' +
      '<style>' +
      stylesheet.replaceAll('<', '\\3c ') +
      '</style></head>\n<body>\n' +
      cleanMarkup(kind, text) +
      '\n</body></html>'
    );
  }

  $effect(() => {
    const content = active,
      text = source[content],
      stylesheet = source.CSS;
    const delay = setTimeout(() => {
      try {
        preview = page(content, text, stylesheet);
        error = '';
      } catch (e) {
        preview = '';
        error = String(e);
      }
    }, 160);
    return () => clearTimeout(delay);
  });
  const appearance = () => (appStore.theme === 'dark' ? oneDark : syntaxHighlighting(defaultHighlightStyle));
  const languages = {
    Markdown: markdown(),
    HTML: StreamLanguage.define(html),
    CSS: StreamLanguage.define(css),
  };
  function makeState(tab: Tab) {
    return EditorState.create({
      doc: source[tab],
      extensions: [
        lineNumbers(),
        history(),
        EditorView.lineWrapping,
        theme.of(appearance()),
        languages[tab],
        EditorView.contentAttributes.of({ 'aria-label': 'Source ' + tab, spellcheck: 'false' }),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((change) => {
          if (change.docChanged) {
            source[tab] = change.state.doc.toString();
            message = '';
          }
        }),
      ],
    });
  }
  onMount(() => {
    editor = new EditorView({ state: makeState(current), parent: host });
    return () => editor.destroy();
  });
  $effect(() => {
    const style = appearance();
    if (editor) editor.dispatch({ effects: theme.reconfigure(style) });
  });
  function activate(tab: Tab) {
    if (tab !== current) {
      states.set(current, editor.state);
      current = tab;
      editor.setState(states.get(tab) ?? makeState(tab));
      editor.dispatch({ effects: theme.reconfigure(appearance()) });
    }
    if (tab !== 'CSS') active = tab;
    message = '';
    editor.focus();
  }
  function replace(tab: Tab, content: string) {
    activate(tab);
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: content },
      selection: { anchor: 0 },
      scrollIntoView: true,
    });
  }
  function convert() {
    try {
      replace('HTML', cleanMarkup('Markdown', source.Markdown));
      message = 'Version HTML créée. Annulez pour récupérer le contenu précédent.';
    } catch (e) {
      error = String(e);
    }
  }

  interface Format {
    label: string;
    icon: typeof Bold;
    md: [string, string];
    tag: string;
    sample: string;
    line?: boolean;
  }
  const formats: Format[] = [
    { label: 'Titre', icon: Heading2, md: ['## ', ''], tag: 'h2', sample: 'Titre', line: true },
    { label: 'Gras', icon: Bold, md: ['**', '**'], tag: 'strong', sample: 'Texte' },
    { label: 'Italique', icon: Italic, md: ['_', '_'], tag: 'em', sample: 'Texte' },
    { label: 'Barré', icon: Strikethrough, md: ['~~', '~~'], tag: 'del', sample: 'Texte' },
    {
      label: 'Code',
      icon: Code,
      md: [String.fromCharCode(96), String.fromCharCode(96)],
      tag: 'code',
      sample: 'code',
    },
    { label: 'Citation', icon: Quote, md: ['> ', ''], tag: 'blockquote', sample: 'Citation', line: true },
    { label: 'Liste', icon: List, md: ['- ', ''], tag: 'ul', sample: 'Élément', line: true },
    {
      label: 'Liste numérotée',
      icon: ListOrdered,
      md: ['1. ', ''],
      tag: 'ol',
      sample: 'Élément',
      line: true,
    },
    {
      label: 'Tableau',
      icon: Table2,
      md: ['| Colonne | Valeur |\n| --- | --- |\n| ', ' | 1 |'],
      tag: 'table',
      sample: 'Élément',
      line: true,
    },
  ];
  function format(item: Format) {
    let { from, to } = editor.state.selection.main;
    const doc = editor.state.doc;
    // Keep trailing line breaks and spaces outside inline Markdown delimiters.
    if (current === 'Markdown' && !item.line && from !== to) {
      const selection = doc.sliceString(from, to);
      from += selection.length - selection.trimStart().length;
      to = Math.max(from, to - (selection.length - selection.trimEnd().length));
    }
    let chosen = doc.sliceString(from, to) || item.sample;
    const { tag } = item;
    let [open, close] = item.md;
    if (current === 'HTML') {
      open = '<' + tag + '>';
      close = '</' + tag + '>';
      if (tag === 'table') {
        open += '<tr><th>Colonne</th><th>Valeur</th></tr>\n<tr><td>';
        close = '</td><td>1</td></tr></table>';
      } else if (tag === 'ul' || tag === 'ol') {
        open += '<li>';
        close = '</li>' + close;
        chosen = chosen.replaceAll('\n', '</li>\n<li>');
      }
    } else if (['ul', 'ol', 'blockquote'].includes(tag)) {
      const lines = chosen.split('\n');
      chosen = lines.map((s, i) => (i === 0 ? s : (tag === 'ol' ? i + 1 + '. ' : open) + s)).join('\n');
    }
    if (item.line) {
      if (doc.lineAt(from).from !== from) open = '\n\n' + open;
      if (doc.lineAt(to).to !== to) close += '\n\n';
    }
    editor.dispatch({
      changes: { from, to, insert: open + chosen + close },
      selection: { anchor: from + open.length, head: from + open.length + chosen.length },
      scrollIntoView: true,
    });
    editor.focus();
  }

  async function load() {
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    busy = true;
    try {
      if (file.size > limit) throw Error('Fichier trop volumineux. Import limité à 1 Mo.');
      const tab = /\.css$/i.test(file.name) ? 'CSS' : /\.html?$/i.test(file.name) ? 'HTML' : 'Markdown';
      const text = await file.text();
      if (!host?.isConnected) return;
      replace(tab, text);
      message = 'Fichier importé. Annulez pour retrouver la version précédente.';
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  async function save(rendered: boolean) {
    busy = true;
    message = '';
    error = '';
    try {
      const data = rendered ? page(active, source[active], source.CSS) : source[current];
      const ext = rendered ? 'html' : current === 'Markdown' ? 'md' : current === 'CSS' ? 'css' : 'html.txt';
      const type = rendered ? 'text/html' : 'text/plain';
      if (await exportResult(new Blob([data], { type: type + ';charset=utf-8' }), 'document.' + ext))
        message = 'Document enregistré.';
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }
  async function togglePreview() {
    previewOnly = !previewOnly;
    await tick();
    if (!previewOnly) {
      editor.requestMeasure();
      editor.focus();
    }
  }
</script>

<div class="commands">
  <input type="file" accept=".txt,.md,.markdown,.htm,.html,.css" hidden bind:this={input} onchange={load} />
  {#if !previewOnly}
    <button class="btn btn-secondary" disabled={busy} onclick={() => input.click()}>
      <FileUp size={15} />Importer
    </button>
    <button class="btn btn-secondary" disabled={busy} onclick={() => save(false)}>
      <Download size={15} />Source {current}
    </button>
    {#if current === 'Markdown'}
      <button class="btn btn-secondary" onclick={convert}><FileCode2 size={15} />Markdown vers HTML</button>
    {/if}
  {/if}
  <button class="btn btn-primary" disabled={busy} onclick={() => save(true)}>
    <Download size={15} />Exporter en HTML
  </button>
</div>

<section class="desk panel" class:expanded={previewOnly}>
  <div class="edit" hidden={previewOnly}>
    <div class="tabs">
      {#each tabs as tab}
        <button class:chosen={tab === current} aria-pressed={tab === current} onclick={() => activate(tab)}>
          {tab}
        </button>
      {/each}
    </div>
    <div class="tools">
      <button
        class="icon-btn"
        title="Annuler"
        aria-label="Annuler"
        onclick={() => {
          undo(editor);
          editor.focus();
        }}
      >
        <Undo2 size={16} />
      </button>
      <button
        class="icon-btn"
        title="Rétablir"
        aria-label="Rétablir"
        onclick={() => {
          redo(editor);
          editor.focus();
        }}
      >
        <Redo2 size={16} />
      </button>
      {#if current !== 'CSS'}
        {#each formats as item}
          <button class="icon-btn" aria-label={item.label} title={item.label} onclick={() => format(item)}>
            <item.icon size={16} />
          </button>
        {/each}
      {:else}
        <span>Le style s’applique aux deux documents.</span>
      {/if}
    </div>
    <div class="editor" bind:this={host}></div>
  </div>
  <div class="preview">
    <div class="previewBar">
      <strong>Aperçu · {active}</strong>
      <button
        class="icon-btn"
        aria-label={previewOnly ? 'Revenir au code' : 'Agrandir l’aperçu'}
        onclick={togglePreview}
      >
        {#if previewOnly}<Minimize2 size={17} />{:else}<Maximize2 size={17} />{/if}
      </button>
    </div>
    <iframe title="Aperçu du document" sandbox="" referrerpolicy="no-referrer" srcdoc={preview}></iframe>
  </div>
</section>
{#if error}<p role="alert">{error}</p>{:else if message}<p role="status">{message}</p>{/if}
<p>
  <LockKeyhole size={14} /> Scripts et ressources externes bloqués dans l’aperçu et l’export HTML. Utilisez l’onglet
  CSS pour les styles. Enregistrez avant de quitter.
</p>

<style>
  .commands,
  .tools,
  .tabs,
  .previewBar,
  p {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .commands {
    margin: 18px 0;
  }
  .desk {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    overflow: hidden;
    padding: 0;
  }
  .expanded {
    grid-template-columns: minmax(0, 1fr);
  }
  .edit,
  .preview {
    min-width: 0;
  }
  .edit {
    border-inline-end: 1px solid var(--border-strong);
  }
  .tabs,
  .previewBar,
  .tools {
    padding: 5px 10px;
    min-height: 44px;
    border-bottom: 1px solid var(--border-subtle);
    font-size: 13px;
  }
  .tabs button {
    padding: 7px 12px;
    border-radius: var(--radius-sm);
    font-weight: 600;
  }
  .chosen {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .tools {
    gap: 3px;
    color: var(--text-secondary);
  }
  .tools button {
    width: 28px;
    height: 30px;
  }
  .previewBar {
    justify-content: space-between;
    padding-inline-start: 16px;
  }
  .editor {
    direction: ltr;
  }
  .editor :global(.cm-editor) {
    height: clamp(340px, 50vh, 760px);
  }
  .editor :global(.cm-scroller) {
    font-family: var(--font-mono);
    font-size: 13px;
    overflow: auto;
  }
  .editor :global(.cm-content) {
    padding-block: 14px;
  }
  .preview {
    display: flex;
    flex-direction: column;
    min-height: 380px;
  }
  .expanded .preview {
    min-height: 66vh;
  }
  iframe {
    background: white;
    border: 0;
    width: 100%;
    flex: 1;
  }
  p {
    font-size: 13px;
    color: var(--text-secondary);
    margin-top: 12px;
  }
  p[role='alert'] {
    color: var(--danger);
  }
  p[role='status'] {
    color: var(--success);
  }
  @media (max-width: 1050px) {
    .desk {
      grid-template-columns: minmax(0, 1fr);
    }
    .edit {
      border-inline-end: 0;
    }
  }
</style>
