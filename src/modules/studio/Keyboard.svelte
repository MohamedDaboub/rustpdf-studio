<script lang="ts">
  import { Keyboard, RotateCcw } from 'lucide-svelte';
  const rows = [
    'Escape F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12',
    'Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace',
    'Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight',
    'CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backslash Enter',
    'ShiftLeft IntlBackslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight',
    'ControlLeft MetaLeft AltLeft Space AltRight MetaRight ContextMenu ControlRight ArrowLeft ArrowUp ArrowDown ArrowRight',
  ].map((row) => row.split(' '));
  const names: Record<string, string> = {
    Escape: 'Échap',
    Backspace: '⌫',
    CapsLock: 'Verr.',
    Enter: 'Entrée',
    ShiftLeft: 'Maj',
    ShiftRight: 'Maj',
    MetaLeft: 'Meta',
    MetaRight: 'Meta',
    ContextMenu: 'Menu',
    AltLeft: 'Alt',
    AltRight: 'AltGr',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl',
    Space: 'Espace',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
  };
  const layouts = {
    AZERTY: ['²1234567890)=', 'AZERTYUIOP^$', 'QSDFGHJKLMù*', '<WXCVBN,;:!'],
    QWERTY: ['~1234567890-=', 'QWERTYUIOP[]', "ASDFGHJKL;'\\", '<ZXCVBNM,./'],
  };
  const locations = ['Standard', 'Gauche', 'Droite', 'Pavé numérique'];
  let layout = $state<keyof typeof layouts>('AZERTY');
  let active = $state(false);
  let held = $state<string[]>([]);
  let checked = $state<string[]>([]);
  let last = $state<{ key: string; code: string; location: string; repeated: boolean }>();
  let pad: HTMLButtonElement;
  function label(code: string, row: number, i: number) {
    return names[code] ?? layouts[layout][row - 1]?.[i - (row === 1 ? 0 : 1)] ?? code;
  }
  function stop() {
    active = false;
    held = [];
    last = undefined;
  }
  function reset() {
    stop();
    checked = [];
    pad.focus();
    active = true;
  }
  function press(event: KeyboardEvent) {
    if (event.key === 'Tab') return;
    if (event.key === 'Escape') {
      pad.blur();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const code = event.code || 'Indéterminé';
    if (!held.includes(code)) held = [...held, code];
    if (!checked.includes(code)) checked = [...checked, code];
    last = {
      key: event.key === ' ' ? 'Espace' : event.key,
      code,
      location: locations[event.location] ?? 'Autre',
      repeated: event.repeat,
    };
  }
  function release(event: KeyboardEvent) {
    held = held.filter((code) => code !== (event.code || 'Indéterminé'));
  }
</script>

<section class="panel test">
  <header>
    <label>
      Disposition
      <select class="select" bind:value={layout}><option>AZERTY</option><option>QWERTY</option></select>
    </label>
    <span>{checked.length} touches testées</span>
    <button class="btn btn-secondary" onclick={reset}><RotateCcw size={15} />Réinitialiser</button>
  </header>
  <button
    type="button"
    class="pad"
    class:active
    bind:this={pad}
    onfocus={() => (active = true)}
    onblur={stop}
    onkeydown={press}
    onkeyup={release}
    onclick={() => pad.focus()}
  >
    <Keyboard size={22} />
    {active ? 'Appuyez sur une touche' : 'Activer la zone de test'}
  </button>
  <p>
    Tab ou Échap quitte la zone. Certains raccourcis sont réservés au système. Aucune saisie n’est enregistrée
    sur disque.
  </p>
  <dl aria-live="polite">
    <div>
      <dt>Touche</dt>
      <dd>{last?.key ?? '—'}</dd>
    </div>
    <div>
      <dt>Code physique</dt>
      <dd>{last?.code ?? '—'}</dd>
    </div>
    <div>
      <dt>Position</dt>
      <dd>{last?.location ?? '—'}</dd>
    </div>
    <div>
      <dt>Maintenues</dt>
      <dd>{held.length}{last?.repeated && held.length ? ' · répétition' : ''}</dd>
    </div>
  </dl>
  <div class="board" aria-hidden="true" dir="ltr">
    {#each rows as row, r}
      <div class="row">
        {#each row as code, i}
          <kbd
            class:held={held.includes(code)}
            class:checked={checked.includes(code)}
            class:space={code === 'Space'}
          >
            {label(code, r, i)}
          </kbd>
        {/each}
      </div>
    {/each}
  </div>
</section>

<style>
  .test {
    display: grid;
    gap: 16px;
    padding: 22px;
    margin-top: 18px;
  }
  header,
  label,
  .row,
  .pad {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  header {
    flex-wrap: wrap;
  }
  header span {
    margin-inline-start: auto;
  }
  .pad {
    justify-content: center;
    min-height: 74px;
    border-radius: var(--radius-md);
    background: var(--bg-elevated);
    border: 1px dashed var(--border-strong);
    font-weight: 600;
  }
  .pad.active {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  p,
  header,
  dt {
    color: var(--text-secondary);
    font-size: 13px;
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
    gap: 10px;
    margin: 0;
  }
  dd {
    font: 600 16px var(--font-mono);
    overflow-wrap: anywhere;
    margin: 5px 0 0;
  }
  .board {
    overflow-x: auto;
    padding-bottom: 7px;
  }
  .row {
    gap: 5px;
    margin: 5px 0;
    min-width: 600px;
  }
  kbd {
    flex: 1;
    min-width: max-content;
    border: 1px solid var(--border-subtle);
    border-bottom-width: 3px;
    border-radius: 6px;
    padding: 9px 3px;
    text-align: center;
    background: var(--bg-input);
    font: 500 12px var(--font-mono);
  }
  kbd.space {
    flex: 5;
  }
  kbd.checked {
    background: var(--success-soft);
    border-color: var(--success);
  }
  kbd.held {
    background: var(--accent);
    color: var(--text-on-accent);
    border-color: var(--accent);
  }
</style>
