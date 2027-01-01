// The inner loops of the engine and the block of memory they work on. They come as WebAssembly, which is fast from the first call on; below are the same
// loops in JavaScript, for a browser that refuses it. research/kernels.c says what each one does. Places in memory are counted in bytes.
import wasm from './kernels.wasm.js';
import { quantile, percentile, similarity } from './image.js';

/** loops: the functions. U8, I32, F32, F64: the whole memory, new ones after it has grown. turn: goes up when somebody else begins to use it. */
export const mem = { loops: null, U8: null, I32: null, F32: null, F64: null, turn: 0 };
let store = null, first = 16, next = 0;
const look = b => { mem.U8 = new Uint8Array(b); mem.I32 = new Int32Array(b); mem.F32 = new Float32Array(b); mem.F64 = new Float64Array(b); };

/** Everything in memory may be written over from now on. */
export function begin() {
  if (!mem.loops) try { mem.loops = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(wasm), c => c.charCodeAt(0)))).exports; store = mem.loops.memory; first = mem.loops.base(); look(store.buffer); } catch { mem.loops = PLAIN; look(new ArrayBuffer(1 << 20)); }
  next = first; return ++mem.turn;
}
/** A place for n bytes, until the next begin(). It is not empty. */
export function room(n) {
  if (!mem.loops) begin(); const at = next, have = mem.U8.length; next = at + n + 15 & ~15;
  if (next > have) if (store) { store.grow(Math.ceil((next - have) / 65536)); look(store.buffer); } else { const old = mem.U8; look(new ArrayBuffer(Math.max(next, 2 * have) + 15 & ~15)); mem.U8.set(old); }
  return at;
}
/** Everything from this place on may be given away again. */
export const giveBack = at => { next = at; };

/* ---------- the loops in JavaScript ---------- */

const RAD = 7, SIDE = 15, AREA = 225, PATCH = 720, FACTS = 11, S = new Float64Array(5);
const level = (lv, L) => { const i = (lv >> 2) + 3 * L, { I32 } = mem; return { g: I32[i] >> 2, w: I32[i + 1], h: I32[i + 2] }; };
/** Reads a patch between the pixels and sums it up against a template: v, v v, v T, v X, v Y. */
function compare(m, g, w, fx, fy, t) {
  const gx = 1 - fx, gy = 1 - fy; let s = 0, ss = 0, st = 0, sx = 0, sy = 0;
  for (let r = 0; r < SIDE; r++, g += w, t += 16) {
    let left = m[g] * gy + m[g + w] * fy;
    for (let c = 0; c < SIDE; c++) { const right = m[g + c + 1] * gy + m[g + c + 1 + w] * fy, v = left * gx + right * fx; left = right; s += v; ss += v * v; st += v * m[t + c]; sx += v * m[t + c + 240]; sy += v * m[t + c + 480]; }
  }
  S[0] = s; S[1] = ss; S[2] = st; S[3] = sx; S[4] = sy;
}
/** Calls f(point, x error, y error, u, v, 1 / depth, ax, ay, az) for each point that view i has seen. */
function each(i, m, cams, x, y, rho, ox, oy, ow, f) {
  const a = mem.F64, c = (cams >> 3) + 12 * i, X = x >> 3, Y = y >> 3, P = rho >> 3, U = (ox >> 3) + i * m, V = (oy >> 3) + i * m, W = (ow >> 3) + i * m;
  for (let j = 0; j < m; j++) {
    if (!(a[W + j] > 0)) continue; const p = a[X + j], q = a[Y + j], r = a[P + j], ax = a[c] * p + a[c + 1] * q + a[c + 2], ay = a[c + 3] * p + a[c + 4] * q + a[c + 5], az = a[c + 6] * p + a[c + 7] * q + a[c + 8];
    const iz = 1 / (az + a[c + 11] * r), u = (ax + a[c + 9] * r) * iz, v = (ay + a[c + 10] * r) * iz; f(j, a[U + j] - u, a[V + j] - v, a[W + j], u, v, iz, ax, ay, az, r);
  }
}
const PLAIN = {
  reduce(px, w, h, gray, rgb) {
    const { U8: m } = mem; for (let i = 0, j = px; i < w * h; i++, j += 4) m[gray + i] = (m[j] * 77 + m[j + 1] * 150 + m[j + 2] * 29 + 128) >> 8;
    for (let y = 0; y + 4 <= h; y += 4) for (let x = 0; x + 4 <= w; x += 4, rgb += 3) for (let c = 0; c < 3; c++) { let s = 8; for (let v = 0; v < 4; v++) { const p = px + ((y + v) * w + x) * 4 + c; s += m[p] + m[p + 4] + m[p + 8] + m[p + 12]; } m[rgb + c] = s >> 4; }
  },
  pyramid(gray, lv, levels, row) {
    const { U8, F32: f } = mem, p = level(lv, 0); for (let i = 0; i < p.w * p.h; i++) f[p.g + i] = U8[gray + i]; row >>= 2;
    for (let L = 1; L < levels; L++) {
      const { g: s, w, h } = level(lv, L - 1), { g: o, w: W, h: H } = level(lv, L);
      for (let y = 0; y < H; y++) {
        const c = s + 2 * y * w, b = y ? c - w : c, a = y ? b - w : c, d = c + w, e = 2 * y + 2 < h ? d + w : d; for (let x = 0; x < w; x++) f[row + x] = f[a + x] + f[e + x] + 4 * (f[b + x] + f[d + x]) + 6 * f[c + x];
        for (let x = 0; x < W; x++) { const q = row + 2 * x; f[o + y * W + x] = ((x ? f[q - 2] : f[q]) + (2 * x + 2 < w ? f[q + 2] : f[q + 1]) + 4 * ((x ? f[q - 1] : f[q]) + f[q + 1]) + 6 * f[q]) / 256; }
      }
    }
  },
  corners(im, margin, score, rows, list, max) {
    const { F32: f, I32 } = mem, { g, w, h } = level(im, 0), sum = new Float64Array(3 * w); score >>= 2; rows >>= 2; list >>= 2; f.fill(0, rows, rows + 15 * w); let best = 0, n = 0;
    for (let y = 1; y < h - 1; y++) {
      const slot = rows + y % 5 * 3 * w, i = g + y * w, to = y - 2;
      for (let x = 1; x < w - 1; x++) { const a = f[i + x + 1] - f[i + x - 1], b = f[i + x + w] - f[i + x - w], q = slot + 3 * x, v = [a * a, b * b, a * b]; for (let k = 0; k < 3; k++) { sum[3 * x + k] += v[k] - f[q + k]; f[q + k] = v[k]; } }
      if (to >= margin && to < h - margin) for (let x = margin; x < w - margin; x++) {
        let A = 0, B = 0, C = 0; for (let u = 3 * (x - 2); u <= 3 * (x + 2); u += 3) { A += sum[u]; B += sum[u + 1]; C += sum[u + 2]; } const d = (A - B) / 8, c = C / 4, e = (A + B) / 8 - Math.sqrt(d * d + c * c); f[score + to * w + x] = e; if (e > best) best = e;
      }
    }
    const limit = Math.max(best * .0008, 12); for (let y = margin; y < h - margin; y++) for (let x = margin; x < w - margin; x++) { const i = score + y * w + x, s = f[i]; if (s > limit && s >= f[i - 1] && s >= f[i + 1] && s >= f[i - w] && s >= f[i + w] && n < max) I32[list + n++] = i - score; }
    return n;
  },
  templates(lv, levels, n, at, data, facts) {
    const { F32: f, F64 } = mem, N = SIDE + 2, P = new Float64Array(N * N); at >>= 3; data >>= 2; facts >>= 3;
    for (let j = 0; j < n; j++) for (let L = 0; L < levels; L++, data += PATCH, facts += FACTS) {
      const { g, w, h } = level(lv, L), k = 1 / (1 << L), cx = (F64[at + 2 * j] + .5) * k - .5, cy = (F64[at + 2 * j + 1] + .5) * k - .5;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const x = Math.min(w - 1.001, Math.max(0, cx + c - RAD - 1)), y = Math.min(h - 1.001, Math.max(0, cy + r - RAD - 1)), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = g + y0 * w + x0; P[r * N + c] = (f[i] * (1 - fx) + f[i + 1] * fx) * (1 - fy) + (f[i + w] * (1 - fx) + f[i + w + 1] * fx) * fy; }
      let mean = 0, v = 0, a = 0, b = 0, c = 0, t = 0, x = 0, y = 0, tx = 0, ty = 0; f.fill(0, data, data + PATCH);
      for (let r = 0; r < SIDE; r++) for (let q = 0; q < SIDE; q++) { const o = data + r * 16 + q; f[o] = P[(r + 1) * N + q + 1]; mean += f[o]; } mean /= AREA;
      for (let r = 0; r < SIDE; r++) for (let q = 0; q < SIDE; q++) { const o = data + r * 16 + q, p = (r + 1) * N + q + 1; f[o] -= mean; f[o + 240] = (P[p + 1] - P[p - 1]) / 2; f[o + 480] = (P[p + N] - P[p - N]) / 2; const T = f[o], X = f[o + 240], Y = f[o + 480]; v += T * T; a += X * X; b += X * Y; c += Y * Y; t += T; x += X; y += Y; tx += T * X; ty += T * Y; }
      F64.set([Math.sqrt(v / AREA), a, b, c, a * c - b * b, t, x, y, tx, ty, mean], facts);
    }
  },
  follow(lv, levels, top, from, to, data, facts, at, out) {
    const { F32, F64: d } = mem; data >>= 2; facts >>= 3; at >>= 3; out >>= 3;
    points: for (let j = from; j < to; j++) {
      let x = d[at + 2 * j], y = d[at + 2 * j + 1], like = 0;
      for (let L = top; L >= 0; L--) {
        const f = facts + (j * levels + L) * FACTS, std = d[f], a = d[f + 1], b = d[f + 2], c = d[f + 3], det = d[f + 4], { g, w, h } = level(lv, L), k = 1 / (1 << L); let px = (x + .5) * k - .5, py = (y + .5) * k - .5; if (det < 1e-3 || std < .4) continue;
        for (let it = 0; it < 8; it++) {
          if (!(px > RAD && py > RAD && px < w - RAD - 2 && py < h - RAD - 2)) { if (L > 0) break; d[out + 3 * j] = x; d[out + 3 * j + 1] = y; d[out + 3 * j + 2] = -2; continue points; }
          const x0 = px | 0, y0 = py | 0; compare(F32, g + (y0 - RAD) * w + x0 - RAD, w, px - x0, py - y0, data + (j * levels + L) * PATCH);
          const mean = S[0] / AREA, own = Math.sqrt(Math.max(0, S[1] - mean * S[0]) / AREA) + 1e-6, s = std / own; like = (S[2] - mean * d[f + 5]) / AREA / (own * std);
          const ex = s * (S[3] - mean * d[f + 6]) - d[f + 8], ey = s * (S[4] - mean * d[f + 7]) - d[f + 9], dx = (c * ex - b * ey) / det, dy = (a * ey - b * ex) / det, m = Math.sqrt(dx * dx + dy * dy), part = m > 2 ? 2 / m : 1; px -= dx * part; py -= dy * part; if (m < .02) break;
        }
        x = (px + .5) / k - .5; y = (py + .5) / k - .5;
      }
      d[out + 3 * j] = x; d[out + 3 * j + 1] = y; d[out + 3 * j + 2] = like;
    }
  },
  energy(im, n, at, out) {
    const { F32: f, F64 } = mem, { g, w, h } = level(im, 0); at >>= 3; out >>= 3;
    for (let j = 0; j < n; j++) {
      const x = F64[at + 3 * j], y = F64[at + 3 * j + 1], x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0; let e = 0;
      if (x > 5 && y > 5 && x < w - 7 && y < h - 7) for (let v = -4; v <= 4; v += 2) for (let u = -4; u <= 4; u += 2) { const p = g + (y0 + v) * w + x0 + u, at = i => (f[i] * (1 - fx) + f[i + 1] * fx) * (1 - fy) + (f[i + w] * (1 - fx) + f[i + w + 1] * fx) * fy; e += (at(p + 1) - at(p - 1)) ** 2 + (at(p + w) - at(p - w)) ** 2; }
      F64[out + j] = e;
    }
  },
  quantile: (a, n, p) => quantile(mem.F64, a >> 3, n, p),
  parallax(m, x, y, u, v, w, noise, tmp, out) {
    const { F64: f } = mem, seen = []; for (let j = 0; j < m; j++) if (f[(w >> 3) + j] > 0) seen.push(j); const n = seen.length, [X, Y, U, V] = [x, y, u, v].map(at => Float64Array.from(seen, j => f[(at >> 3) + j])), s = similarity(X, Y, U, V, n, noise); if (!s) return n;
    const wide = g => { const a = Float64Array.from(seen, (_, j) => g(j)); return percentile(a, .9) - percentile(a, .1); }; f.set([s.a, s.b, s.tx, s.ty, wide(j => U[j] - (s.a * X[j] - s.b * Y[j] + s.tx)), wide(j => V[j] - (s.b * X[j] + s.a * Y[j] + s.ty))], out >> 3); return n;
  },
  cost(n, m, cams, x, y, rho, ox, oy, ow, s2, prior) {
    const { F64 } = mem; let c = 0, pull = 0; for (let j = 0, r = rho >> 3; j < m; j++) pull += (F64[r + j] - 1) ** 2;
    for (let i = 0; i < n; i++) each(i, m, cams, x, y, rho, ox, oy, ow, (j, p, q, w) => { c += w * Math.log(1 + (p * p + q * q) / s2); }); return s2 * c + prior * pull;
  },
  errors(n, m, cams, x, y, rho, ox, oy, ow, gaps, out) { const { F64 } = mem; let k = out >>= 3; if (gaps) F64.fill(-1, k, k + n * m); for (let i = 0; i < n; i++) each(i, m, cams, x, y, rho, ox, oy, ow, (j, p, q) => { F64[gaps ? out + i * m + j : k++] = Math.sqrt(p * p + q * q); }); return gaps ? n * m : k - out; },
  equations(n, m, cams, x, y, rho, ox, oy, ow, s2, prior, A, b, E, C, d) {
    const { F64: f } = mem; A >>= 3; b >>= 3; E >>= 3; C >>= 3; d >>= 3; f.fill(0, A, A + 36 * n); f.fill(0, b, b + 6 * n); if (E) { f.fill(0, E, E + 6 * n * m); for (let j = 0; j < m; j++) { f[C + j] = prior; f[d + j] = prior * (1 - f[(rho >> 3) + j]); } }
    const U = new Float64Array(6), V = new Float64Array(6);
    for (let i = 0; i < n; i++, A += 36, b += 6, E += E && 6 * m) {
      const c = (cams >> 3) + 12 * i + 9;
      each(i, m, cams, x, y, rho, ox, oy, ow, (j, ru, rv, o, u, v, iz, ax, ay, az, r) => {
        const w = o / (1 + (ru * ru + rv * rv) / s2); U[0] = -ay * u * iz; U[1] = (az + ax * u) * iz; U[2] = -ay * iz; U[3] = r * iz; U[5] = -u * r * iz; V[0] = -(az + ay * v) * iz; V[1] = ax * v * iz; V[2] = ax * iz; V[4] = r * iz; V[5] = -v * r * iz;
        const ku = (f[c] - u * f[c + 2]) * iz, kv = (f[c + 1] - v * f[c + 2]) * iz;
        for (let p = 0; p < 6; p++) { f[b + p] += w * (U[p] * ru + V[p] * rv); for (let q = 0; q <= p; q++) f[A + p * 6 + q] += w * (U[p] * U[q] + V[p] * V[q]); if (E) f[E + p * m + j] = w * (U[p] * ku + V[p] * kv); }
        if (E) { f[C + j] += w * (ku * ku + kv * kv); f[d + j] += w * (ku * ru + kv * rv); }
      });
    }
  },
  schur(D, m, E, C, d, F, G, g) {
    const { F64: f } = mem; E >>= 3; C >>= 3; d >>= 3; F >>= 3; G >>= 3; g >>= 3; for (let p = 0; p < D; p++) { let s = 0; for (let j = 0; j < m; j++) { f[F + p * m + j] = f[E + p * m + j] / f[C + j]; s += f[F + p * m + j] * f[d + j]; } f[g + p] = s; }
    for (let p = 0; p < D; p++) for (let q = 0; q <= p; q++) { const a = F + p * m, b = E + q * m; let s = 0; for (let j = 0; j < m; j++) s += f[a + j] * f[b + j]; f[G + p * D + q] = s; }
  },
  solve(D, A, b, G, g, l, tiny, S, s) {
    const { F64: f } = mem, k = 1 / (1 + l); A >>= 3; b >>= 3; G >>= 3; g >>= 3; S >>= 3; s >>= 3;
    for (let p = 0; p < D; p++) { const o = p - p % 6; for (let q = 0; q <= p; q++) f[S + p * D + q] = (G ? -f[G + p * D + q] * k : 0) + (q >= o ? f[A + o * 6 + (p - o) * 6 + q - o] * (p === q ? 1 + l : 1) : 0); f[S + p * D + p] += tiny; f[s + p] = f[b + p] - (G ? f[g + p] * k : 0); }
    for (let j = 0; j < D; j++) { const r = S + j * D; let d = f[r + j]; for (let k = 0; k < j; k++) d -= f[r + k] * f[r + k]; if (!(d > 1e-14)) return 0; d = f[r + j] = Math.sqrt(d); for (let i = j + 1; i < D; i++) { const a = S + i * D; let x = f[a + j]; for (let k = 0; k < j; k++) x -= f[a + k] * f[r + k]; f[a + j] = x / d; } }
    for (let i = 0; i < D; i++) { let x = f[s + i]; for (let k = 0; k < i; k++) x -= f[S + i * D + k] * f[s + k]; f[s + i] = x / f[S + i * D + i]; }
    for (let i = D - 1; i >= 0; i--) { const x = f[s + i] /= f[S + i * D + i]; for (let k = 0; k < i; k++) f[s + k] -= f[S + i * D + k] * x; }
    return 1;
  },
  depths(D, m, rho, E, C, d, s, l, out) {
    const { F64: f } = mem; rho >>= 3; E >>= 3; C >>= 3; d >>= 3; s >>= 3; out >>= 3;
    for (let j = 0; j < m; j++) { let x = f[d + j]; for (let p = 0; p < D; p++) x -= f[E + p * m + j] * f[s + p]; f[out + j] = Math.min(6, Math.max(-.2, f[rho + j] + x / f[C + j] / (1 + l))); }
  }
};
