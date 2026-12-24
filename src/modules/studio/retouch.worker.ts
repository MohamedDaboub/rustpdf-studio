interface Repair {
  image: ImageData;
  paint: ImageData;
  method: 'texture' | 'smooth';
  radius: number;
  reach: number;
}

/** Match known pixels around the fill front against intact patches of the source. */
function texture({ image, radius: r, reach }: Repair, state: Uint8Array, queue: Int32Array) {
  if (![2, 4, 6].includes(r) || !Number.isInteger(reach) || reach < 24 || reach > 192)
    throw Error('Paramètres de restauration invalides.');
  const { width: w, height: h, data } = image;
  // An immutable integral mask excludes even partially marked source patches in O(1).
  const stride = w + 1;
  const sums = new Int32Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let total = 0;
    for (let x = 0; x < w; x++) {
      if (state[y * w + x]) total++;
      sums[(y + 1) * stride + x + 1] = total + sums[y * stride + x + 1];
    }
  }
  // Complete the breadth-first order before copying whole patches at once.
  let tail = 0;
  for (const s of state) if (s === 2) tail++;
  function push(i: number) {
    if (state[i] === 1) {
      state[i] = 2;
      queue[tail++] = i;
    }
  }
  for (let k = 0; k < tail; k++) {
    const i = queue[k];
    if (i % w) push(i - 1);
    if (i % w < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i + w < state.length) push(i + w);
  }
  const offsets = new Int32Array(state.length);
  const known = new Int32Array((2 * r + 1) ** 2);
  const weights = new Uint8Array(known.length);
  const packed = new Uint32Array(data.buffer, data.byteOffset, state.length);
  let seed = 123456;
  function random(span: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * span);
  }
  let done = 0,
    last = 0;
  for (const i of queue) {
    if (!state[i]) continue;
    const x = i % w,
      y = Math.floor(i / w);
    const left = Math.max(-x, -r),
      right = Math.min(w - 1 - x, r);
    const top = Math.max(-y, -r),
      bottom = Math.min(h - 1 - y, r);
    let length = 0;
    for (let dy = top; dy <= bottom; dy++)
      for (let dx = left; dx <= right; dx++) {
        const p = i + dy * w + dx;
        if (state[p]) continue;
        known[length] = p;
        // Prioritize agreement with original pixels and the closest edges.
        weights[length++] = (offsets[p] ? 1 : 2) * (1 + r - Math.max(Math.abs(dx), Math.abs(dy)));
      }
    let best = Infinity,
      shift = 0;
    function consider(cx: number, cy: number) {
      if (
        cx < r ||
        cy < r ||
        cx + r >= w ||
        cy + r >= h ||
        Math.abs(cx - x) > reach ||
        Math.abs(cy - y) > reach
      )
        return;
      const a = (cy - r) * stride,
        b = (cy + r + 1) * stride,
        l = cx - r,
        u = cx + r + 1;
      if (sums[b + u] - sums[b + l] - sums[a + u] + sums[a + l]) return;
      const delta = cy * w + cx - i;
      let cost = ((cx - x) ** 2 + (cy - y) ** 2) * 0.001;
      if (cost >= best) return;
      for (let j = 0; j < length; j++) {
        const p = known[j] * 4,
          q = p + delta * 4;
        const red = data[p] - data[q],
          green = data[p + 1] - data[q + 1],
          blue = data[p + 2] - data[q + 2],
          alpha = data[p + 3] - data[q + 3];
        cost += weights[j] * (red * red + green * green + blue * blue + alpha * alpha);
        if (cost >= best) return;
      }
      best = cost;
      shift = delta;
    }
    // Continue nearby offsets, then sample lines, columns and random neighbourhoods.
    let prev = 0;
    for (let j = 0; j < length; j++) {
      const delta = offsets[known[j]];
      if (!delta || delta === prev) continue;
      prev = delta;
      consider((i + delta) % w, Math.floor((i + delta) / w));
    }
    if (best >= 1) {
      for (let d = r + 1; d <= reach; d++) {
        consider(x + d, y);
        consider(x - d, y);
        consider(x, y + d);
        consider(x, y - d);
        if (best < 1) break;
      }
    }
    if (best >= 1) {
      for (let j = 0; j < 96; j++) {
        consider(x + random(2 * reach + 1) - reach, y + random(2 * reach + 1) - reach);
      }
      for (let span = reach >> 1; span >= 1 && shift; span >>= 1) {
        const cx = (i + shift) % w,
          cy = Math.floor((i + shift) / w);
        for (let j = 0; j < 8; j++)
          consider(cx + random(2 * span + 1) - span, cy + random(2 * span + 1) - span);
      }
    }
    if (!shift)
      throw Error(
        'Motif intact introuvable. Augmentez la recherche, réduisez la taille des motifs ou choisissez le lissage.',
      );
    for (let dy = top; dy <= bottom; dy++)
      for (let dx = left; dx <= right; dx++) {
        const p = i + dy * w + dx;
        if (!state[p]) continue;
        packed[p] = packed[p + shift];
        offsets[p] = shift;
        state[p] = 0;
        done++;
      }
    const progress = Math.floor((100 * done) / queue.length);
    if (progress >= last + 4) {
      last = progress;
      self.postMessage({ progress });
    }
  }
  return image;
}

/** Interpolate inward from the boundary, then smooth the fill in premultiplied RGBA. */
function restore(options: Repair) {
  const { image, paint } = options;
  const { width: w, height: h, data: rgba } = image;
  const n = w * h;
  const state = new Uint8Array(n);
  let count = 0;
  for (let i = 0; i < n; i++)
    if (paint.data[i * 4 + 3] > 0) {
      state[i] = 1;
      count++;
    }
  if (count === 0) throw Error('Peignez la zone à corriger.');
  if (count === n) throw Error('Laissez une zone intacte pour fournir les couleurs de référence.');
  if (count > 1_000_000) throw Error('Corrigez moins d’un million de pixels par passage.');
  const queue = new Int32Array(count);
  let end = 0;
  const stride = w;
  function enqueue(i: number) {
    if (state[i] !== 1) return;
    state[i] = 2;
    queue[end++] = i;
  }
  for (let i = 0; i < n; i++) {
    if (state[i] !== 1) continue;
    if (
      (i % w && !state[i - 1]) ||
      (i % w !== w - 1 && !state[i + 1]) ||
      (i >= w && !state[i - w]) ||
      (i < n - w && !state[i + w])
    )
      enqueue(i);
  }
  if (options.method === 'texture') return texture(options, state, queue);
  const channels = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    if (state[i]) continue;
    const a = rgba[4 * i + 3];
    for (let k = 0; k < 3; k++) channels[4 * i + k] = (rgba[4 * i + k] * a) / 255;
    channels[4 * i + 3] = a;
  }
  const steps = [-1, 1, -stride, stride, -stride - 1, -stride + 1, stride - 1, stride + 1];
  function average(i: number, expand: boolean) {
    const x = i % w;
    let r = 0,
      g = 0,
      b = 0,
      a = 0,
      sum = 0;
    for (let j = 0; j < 8; j++) {
      if (!x && (j === 0 || j === 4 || j === 6)) continue;
      if (x === w - 1 && (j === 1 || j === 5 || j === 7)) continue;
      const p = i + steps[j];
      if (p < 0 || p >= n) continue;
      if (state[p]) {
        if (expand && j < 4) enqueue(p);
        continue;
      }
      const weight = j < 4 ? 1 : 0.7071;
      sum += weight;
      r += channels[p * 4] * weight;
      g += channels[p * 4 + 1] * weight;
      b += channels[p * 4 + 2] * weight;
      a += channels[p * 4 + 3] * weight;
    }
    channels[i * 4] = r / sum;
    channels[i * 4 + 1] = g / sum;
    channels[i * 4 + 2] = b / sum;
    channels[i * 4 + 3] = a / sum;
  }
  let start = 0;
  while (start < end) {
    const limit = end;
    for (let j = start; j < limit; j++) average(queue[j], true);
    for (let j = start; j < limit; j++) state[queue[j]] = 0;
    start = limit;
  }
  const passes = Math.min(48, Math.floor(10_000_000 / count));
  for (let pass = 0; pass < passes; pass++) {
    for (let j = 0; j < count; j++) average(queue[pass % 2 ? count - j - 1 : j], false);
    if (pass % 4 === 0) self.postMessage({ progress: Math.round(((pass + 1) * 100) / passes) });
  }
  for (const i of queue) {
    const a = channels[i * 4 + 3];
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = a ? (channels[i * 4 + k] * 255) / a : 0;
    rgba[i * 4 + 3] = a;
  }
  return image;
}
self.onmessage = ({ data }: MessageEvent<Repair>) => {
  try {
    self.postMessage({ image: restore(data) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
export {};
