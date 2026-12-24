<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Play, Pause, RotateCcw, Flag } from 'lucide-svelte';
  const modes = ['Minuteur', 'Chronomètre', 'Pomodoro', 'Compte à rebours'];
  let mode = $state(0);
  let length = $state(5);
  let seconds = $state(0);
  let focus = $state(25);
  let rest = $state(5);
  let goal = $state('');
  let elapsed = $state(0);
  let running = $state(false);
  let cycles = $state(0);
  let resting = $state(false);
  let done = $state(false);
  let laps = $state<number[]>([]);
  let total = $derived(
    mode === 0
      ? length * 60000 + seconds * 1000
      : mode === 2
        ? (resting ? rest : focus) * 60000
        : mode === 3
          ? new Date(goal).getTime()
          : 0,
  );
  let valid = $derived(
    mode === 1 ||
      (Number.isFinite(total) &&
        total > 0 &&
        (mode !== 0 || (length >= 0 && seconds >= 0 && seconds < 60)) &&
        (mode !== 2 || (focus > 0 && rest > 0))),
  );
  let shown = $derived(
    mode === 1
      ? elapsed
      : mode === 3
        ? Math.max(0, total - (elapsed || Date.now()))
        : Math.max(0, total - elapsed),
  );
  let timer: ReturnType<typeof setInterval> | undefined;

  function format(ms: number) {
    const sec = mode === 1 ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
    const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
    return (
      pad(sec / 3600) +
      ':' +
      pad((sec / 60) % 60) +
      ':' +
      pad(sec % 60) +
      (mode === 1 ? '.' + pad((ms % 1000) / 10) : '')
    );
  }
  function stop() {
    clearInterval(timer);
    running = false;
  }
  function reset() {
    stop();
    elapsed = 0;
    cycles = 0;
    done = false;
    resting = false;
    laps = [];
  }
  function start() {
    if (done) reset();
    const beginning = Date.now() - elapsed;
    running = true;
    const tick = () => {
      elapsed = mode === 3 ? Date.now() : Date.now() - beginning;
      if (mode !== 1 && elapsed >= total) {
        stop();
        if (mode === 2) {
          if (!resting) cycles++;
          resting = !resting;
          elapsed = 0;
        } else done = true;
      }
    };
    timer = setInterval(tick, mode === 1 ? 30 : 200);
    tick();
  }
  onDestroy(stop);
</script>

<div class="panel clock">
  <div class="row">
    {#each modes as label, i}
      <button
        class="btn"
        class:active={mode === i}
        aria-pressed={mode === i}
        onclick={() => {
          reset();
          mode = i;
        }}
      >
        {label}
      </button>
    {/each}
  </div>
  <div class="row">
    {#if mode === 0}
      <label>
        Minutes<input
          class="input"
          type="number"
          min="0"
          bind:value={length}
          disabled={running}
          onchange={reset}
        />
      </label>
      <label>
        Secondes<input
          class="input"
          type="number"
          min="0"
          max="59"
          bind:value={seconds}
          disabled={running}
          onchange={reset}
        />
      </label>
    {:else if mode === 2}
      <label>
        Travail (min)<input
          class="input"
          type="number"
          min="1"
          bind:value={focus}
          disabled={running}
          onchange={reset}
        />
      </label>
      <label>
        Pause (min)<input
          class="input"
          type="number"
          min="1"
          bind:value={rest}
          disabled={running}
          onchange={reset}
        />
      </label>
    {:else if mode === 3}
      <label>
        Date et heure locales<input
          class="input"
          type="datetime-local"
          bind:value={goal}
          disabled={running}
          onchange={reset}
        />
      </label>
    {/if}
  </div>
  <output role="timer" class:complete={done}>{valid ? format(shown) : '--:--:--'}</output>
  <p aria-live="polite">
    {#if done}Temps écoulé
    {:else if mode === 2}{resting ? 'Pause' : 'Concentration'} · {cycles} session(s) terminée(s)
    {:else if !valid}Précisez une durée ou une date valide.
    {/if}
  </p>
  <div class="row">
    <button class="btn btn-primary" disabled={!valid} onclick={() => (running ? stop() : start())}>
      {#if running}<Pause size={15} />{mode === 3 ? 'Arrêter' : 'Pause'}{:else}<Play size={15} />{elapsed &&
        !done
          ? 'Reprendre'
          : 'Démarrer'}{/if}
    </button>
    {#if mode === 1}<button
        class="btn btn-secondary"
        disabled={!running}
        onclick={() => laps.unshift(elapsed)}
      >
        <Flag size={15} /> Tour
      </button>{/if}
    <button class="btn btn-secondary" onclick={reset}><RotateCcw size={15} /> Réinitialiser</button>
  </div>
  {#each laps as lap, i}<div>
      Tour {laps.length - i} · {format(lap)} (+{format(lap - (laps[i + 1] ?? 0))})
    </div>{/each}
  <small>Gardez cet outil ouvert pour conserver la session.</small>
</div>

<style>
  .clock {
    display: grid;
    justify-items: center;
    gap: 18px;
    padding: 32px;
    font-variant-numeric: tabular-nums;
  }
  .row {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .active {
    background: var(--accent-soft);
    color: var(--accent);
  }
  label {
    display: grid;
    gap: 6px;
    color: var(--text-secondary);
  }
  input[type='number'] {
    max-width: 145px;
  }
  output {
    font: 600 clamp(2rem, 6vw, 5rem) var(--font-mono);
  }
  .complete {
    color: var(--success);
  }
  small,
  p {
    color: var(--text-secondary);
  }
</style>
