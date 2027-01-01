// Small helpers for pictures and numbers. Pure functions, for the page, the worker and the tests in Node.

export function sample(im, x, y) {
  const { g, w, h } = im;
  if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001;
  if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
}

/** Puts the k-th smallest of a[at..at + n - 1] at its place, the smaller ones before it and the larger ones behind it (Hoare): five times as fast as sorting. */
function select(a, at, n, k) {
  let lo = at, hi = at + n - 1; k += at;
  while (lo < hi) {
    const p = a[k]; let i = lo, j = hi;
    do { while (a[i] < p) i++; while (p < a[j]) j--; if (i <= j) { const t = a[i]; a[i++] = a[j]; a[j--] = t; } } while (i <= j);
    if (j < k) lo = i; if (k < i) hi = j;
  }
  return a[k];
}
/** The value below which the part p of n numbers lies, between two of them where need be. They come out in another order. What is not a number counts as endless. */
export function quantile(a, at, n, p) {
  if (!n) return 0; const k = (n - 1) * p, i = Math.floor(k), end = at + n; for (let j = at; j < end; j++) if (a[j] !== a[j]) a[j] = Infinity;
  const v = select(a, at, n, i); if (i === k) return v; let u = Infinity; for (let j = at + i + 1; j < end; j++) if (a[j] < u) u = a[j]; return v + (u - v) * (k - i);
}
export const percentile = (values, p) => quantile(Float64Array.from(values), 0, values.length, p), median = values => percentile(values, .5);

export function weightedMedian(values, weights) {
  const idx = Array.from(values, (_, i) => i).sort((a, b) => values[a] - values[b]);
  let total = 0, sum = 0;
  for (const w of weights) total += w;
  for (const i of idx) { sum += weights[i]; if (sum >= total / 2) return values[i]; }
  return idx.length ? values[idx[idx.length - 1]] : 0;
}

/** Robust shift, turn and size { a, b, tx, ty } that takes the first n points x, y to u, v. null with fewer than four. noise: how exact they are. */
export function similarity(x, y, u, v, n, noise) {
  if (n < 4) return null; const e = new Float64Array(n), w = new Float64Array(n); let a = 1, b = 0;
  for (let j = 0; j < n; j++) { e[j] = u[j] - x[j]; w[j] = v[j] - y[j]; } let tx = quantile(e, 0, n, .5), ty = quantile(w, 0, n, .5);
  for (let it = 0; it < 12; it++) {
    for (let j = 0; j < n; j++) { const p = u[j] - (a * x[j] - b * y[j] + tx), q = v[j] - (b * x[j] + a * y[j] + ty); e[j] = w[j] = Math.sqrt(p * p + q * q); }
    const s2 = Math.max(noise, 1.48 * quantile(e, 0, n, .5)) ** 2 * 2; let W = 0, mx = 0, my = 0, mu = 0, mv = 0, s = 0, p = 0, q = 0;
    for (let j = 0; j < n; j++) { const k = w[j] = 1 / (1 + w[j] * w[j] / s2); W += k; mx += k * x[j]; my += k * y[j]; mu += k * u[j]; mv += k * v[j]; } mx /= W; my /= W; mu /= W; mv /= W;
    for (let j = 0; j < n; j++) { const k = w[j], X = x[j] - mx, Y = y[j] - my, U = u[j] - mu, V = v[j] - mv; s += k * (X * X + Y * Y); p += k * (X * U + Y * V); q += k * (X * V - Y * U); }
    a = p / s; b = q / s; tx = mu - a * mx + b * my; ty = mv - b * mx - a * my;
  }
  return { a, b, tx, ty };
}
