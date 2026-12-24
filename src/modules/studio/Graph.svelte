<script lang="ts">
  import { onMount } from 'svelte';
  import { parse } from 'mathjs';
  import { Download, ChartSpline } from 'lucide-svelte';
  import { exportResult } from './export';
  import { encode } from './photos';

  let first = $state('sin(x)'),
    second = $state('cos(x)'),
    lo = $state(-6),
    hi = $state(6),
    bottom = $state(-2),
    top = $state(2);
  let auto = $state(true),
    divisions = $state(24),
    probe = $state(0);
  let canvas: HTMLCanvasElement;
  let error = $state(''),
    status = $state(''),
    ready = $state(false);
  type Value = number | null;
  type Fn = (x: number) => Value;
  let table = $state.raw<Value[][]>([]);
  let functions = $state.raw<Fn[]>([]);
  const names = ['f(x)', 'g(x)'];
  const colors = ['#1658c5', '#ba4227'];
  const label = (n: Value) => (n === null ? '—' : Number(n.toPrecision(7)).toString());
  let samples = $derived(ready && Number.isFinite(probe) ? functions.map((fn) => fn(probe)) : []);
  const allowed =
    /^(x|pi|e|sin|cos|tan|sinh|cosh|tanh|asin|acos|atan|log|log10|log2|abs|sqrt|cbrt|exp|round|floor|ceil|min|max|sign)$/;

  function compile(expr: string): Fn {
    if (expr.length > 220 || !/^[a-z0-9+*/^()., \-]+$/i.test(expr))
      throw Error('Saisissez une expression en x, sur 220 caractères maximum.');
    const ast = parse(expr);
    ast.traverse((node) => {
      if (
        !['OperatorNode', 'ConstantNode', 'SymbolNode', 'FunctionNode', 'ParenthesisNode'].includes(
          node.type,
        ) ||
        (node.type === 'SymbolNode' && !allowed.test(node.toString()))
      )
        throw Error('Symbole non pris en charge. Utilisez x comme variable.');
    });
    const compiled = ast.compile();
    return (x: number) => {
      const value = compiled.evaluate({ x });
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    };
  }
  function render() {
    ready = false;
    error = '';
    status = '';
    try {
      if (!Number.isInteger(divisions) || divisions < 1 || divisions > 1000)
        throw Error('Choisissez entre 1 et 1 000 intervalles.');
      if (![lo, hi].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e10) || hi - lo < 1e-5)
        throw Error(
          'Intervalle X invalide. Les bornes doivent rester entre −10¹⁰ et 10¹⁰, avec un écart minimal de 0,00001.',
        );
      const list = [compile(first.trim())];
      if (second.trim()) list.push(compile(second.trim()));
      const xAt = (i: number, n: number) => lo + ((hi - lo) * i) / n;
      const width = 1000,
        height = 470,
        left = 128,
        y0 = 54;
      const series = list.map((fn) => Array.from({ length: width + 1 }, (_, i) => fn(xAt(i, width))));
      const values = series.flat().filter((y): y is number => y !== null && Math.abs(y) <= 1e15);
      if (!values.length) throw Error('Aucun point réel à tracer dans cet intervalle.');
      let low = bottom,
        high = top;
      if (auto) {
        const a = Math.min(...values),
          b = Math.max(...values);
        const margin = Math.max(1e-6, (b - a) * 0.08, Math.abs(a) * 1e-12, a === b ? 1 : 0);
        low = a - margin;
        high = b + margin;
      }
      if (![low, high].every((n) => Number.isFinite(n) && Math.abs(n) <= 2e15) || high - low < 1e-6)
        throw Error('Intervalle Y invalide.');
      const ctx = canvas.getContext('2d')!;
      const py = (v: number) => y0 + (height * (high - v)) / (high - low);
      const px = (v: number) => left + (width * (v - lo)) / (hi - lo);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '17px system-ui';
      ctx.fillStyle = colors[0];
      ctx.fillText('f(x) = ' + first, left, 31, list.length > 1 ? 460 : 960);
      if (list.length > 1) {
        ctx.fillStyle = colors[1];
        ctx.fillText('g(x) = ' + second, left + 500, 31, 490);
      }
      const line = (x: number, y: number, u: number, v: number, axis = false) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(u, v);
        ctx.lineWidth = axis ? 1.8 : 1;
        ctx.strokeStyle = axis ? '#53657e' : '#dce4ee';
        ctx.stroke();
      };
      ctx.fillStyle = '#314565';
      ctx.font = '16px system-ui';
      for (let i = 0; i <= 10; i++) {
        const x = left + (width * i) / 10,
          y = y0 + (height * i) / 10;
        line(x, y0, x, y0 + height);
        line(left, y, left + width, y);
        ctx.textAlign = 'center';
        ctx.fillText(label(xAt(i, 10)), x, y0 + height + 28, 94);
        ctx.textAlign = 'right';
        ctx.fillText(label(high - ((high - low) * i) / 10), left - 12, y + 5, left - 20);
      }
      if (lo <= 0 && hi >= 0) line(px(0), y0, px(0), y0 + height, true);
      if (low <= 0 && high >= 0) line(left, py(0), left + width, py(0), true);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, y0, width, height);
      ctx.clip();
      series.forEach((ys, j) => {
        ctx.beginPath();
        let previous: number | undefined;
        ys.forEach((v, i) => {
          if (v === null || Math.abs(v) > 1e15) {
            previous = undefined;
            return;
          }
          const y = py(v);
          if (previous === undefined || Math.abs(previous - y) > height * 1.1) ctx.moveTo(left + i, y);
          else ctx.lineTo(left + i, y);
          previous = y;
        });
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = colors[j];
        ctx.stroke();
      });
      ctx.restore();
      table = Array.from({ length: divisions + 1 }, (_, i) => {
        const x = xAt(i, divisions);
        return [x, ...list.map((fn) => fn(x))];
      });
      functions = list;
      ready = true;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }
  onMount(render);
  async function save(png: boolean) {
    try {
      const blob = png
        ? await encode(canvas)
        : new Blob(
            [
              ['x', ...names.slice(0, functions.length)].join(';') +
                '\n' +
                table.map((row) => row.map((v) => v ?? '').join(';')).join('\n'),
            ],
            { type: 'text/csv;charset=utf-8' },
          );
      if (await exportResult(blob, png ? 'courbes.png' : 'valeurs.csv')) status = 'Enregistré';
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }
</script>

<p>
  Tracez une ou deux fonctions réelles. Angles en radians, point décimal, puissances avec ^. Exemples
  disponibles avec sin, cos, tan, log, exp, sqrt, abs, pi et e.
</p>
<form
  class="panel"
  onsubmit={(e) => {
    e.preventDefault();
    render();
  }}
  oninput={() => {
    ready = false;
    error = '';
    status = '';
  }}
>
  <div class="fields">
    <label>f(x)<input class="input" bind:value={first} required maxlength="220" /></label>
    <label>g(x) · facultative<input class="input" bind:value={second} maxlength="220" /></label>
  </div>
  <div class="fields">
    <label>X minimum<input class="input" type="number" step="any" bind:value={lo} required /></label>
    <label>X maximum<input class="input" type="number" step="any" bind:value={hi} required /></label>
    <label>
      Intervalles du tableau<input
        class="input"
        type="number"
        min="1"
        max="1000"
        bind:value={divisions}
        required
      />
    </label>
    {#if !auto}
      <label>Y minimum<input class="input" type="number" step="any" bind:value={bottom} required /></label>
      <label>Y maximum<input class="input" type="number" step="any" bind:value={top} required /></label>
    {/if}
  </div>
  <div class="row">
    <label class="auto"><input type="checkbox" bind:checked={auto} /> Échelle Y automatique</label>
    <button class="btn btn-primary" type="submit"><ChartSpline size={16} />Tracer</button>
  </div>
</form>
{#if error}<p role="alert">{error}</p>{/if}
<div hidden={!ready}>
  <canvas bind:this={canvas} width="1190" height="570" aria-label="Courbes des fonctions"></canvas>
  <div class="row">
    <button class="btn btn-secondary" onclick={() => save(true)}>
      <Download size={15} />Exporter le PNG
    </button>
    <button class="btn btn-secondary" onclick={() => save(false)}>
      <Download size={15} />Exporter le CSV
    </button>
    <span role="status">{status}</span>
  </div>
  <div class="row">
    <label class="auto">
      Évaluer en x<input class="input" type="number" step="any" bind:value={probe} />
    </label>
    {#each samples as value, i}<output>{names[i]} = {label(value)}</output>{/each}
  </div>
  <p>
    Tracé approximatif sur 1 001 points, limité à |y| ≤ 10¹⁵. Une valeur non réelle ou non définie est
    représentée par un tiret. Vérifiez les discontinuités en resserrant les bornes.
  </p>
  <div class="panel scroll">
    <table>
      <thead>
        <tr>
          <th>x</th>{#each functions as _, i}<th>{names[i]}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each table as row}<tr>
            {#each row as value}<td>{label(value)}</td>{/each}
          </tr>{/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  form {
    padding: 16px;
    display: grid;
    gap: 14px;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
    gap: 14px;
  }
  .fields label {
    display: grid;
    gap: 5px;
    min-width: 0;
  }
  .input {
    width: 100%;
    min-width: 0;
  }
  .row,
  .auto {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .auto .input {
    width: 120px;
  }
  .row + .row {
    margin-top: 16px;
  }
  canvas {
    width: 100%;
    height: auto;
    margin: 16px 0;
    border-radius: 12px;
  }
  p,
  label,
  .row {
    font-size: 13px;
    color: var(--text-secondary);
  }
  p {
    margin: 14px 0;
    line-height: 1.55;
  }
  [role='alert'] {
    color: var(--danger);
    overflow-wrap: anywhere;
  }
  output {
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);
  }
  .scroll {
    overflow: auto;
    max-height: 300px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  td,
  th {
    text-align: right;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border);
  }
  th {
    position: sticky;
    top: 0;
    background: var(--bg-secondary, #272c36);
    color: var(--text-primary);
  }
</style>
