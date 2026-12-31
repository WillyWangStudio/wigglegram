// gif.js - animated GIF for grainy photographic frames: one palette for the whole loop, error diffusion and LZW in a single pass.
//
//   const blob = await encodeGif({ width: 720, height: 960, views: [c0, c1, c2, c3], sequence: [0, 1, 2, 3, 2, 1],
//     delay: 100,                   // ms per frame, or an array with one value per frame of the sequence
//     tolerance: 16,                // 0 = largest and cleanest ... 16 = default ... 24 = smallest that still looks good
//     onProgress, signal, worker }) // worker: optional new Worker('gif.worker.js', { type: 'module' })
//
// views: anything pixels.js can read. sequence may repeat views; each view is compressed once. Runs in a window or a worker.
//
// How it works. 1. Histogram of all views on a 6-6-6 grid. 2. Wu's variance split and 5 rounds of k-means in Oklab (weights ^0.6, so small
// but colourful areas keep their colours). 3. Floyd-Steinberg at 75 % where every pixel may take any colour the LZW dictionary offers next
// if it is within `tolerance` of the wanted colour; the difference is handed to the neighbours. That is what makes grain compressible.
import { part } from '../part.js';

const abortError = () => new DOMException('Aborted', 'AbortError');
const pause = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

export async function encodeGif({ width: W, height: H, views, sequence = views.map((_, i) => i), delay = 100, loop = 0, tolerance = 16, dither = 0.75,
  onProgress, signal, worker }) {
  if (signal?.aborted) throw signal.reason ?? abortError();
  const { topDown } = await part('media/pixels'), cs = centiseconds(sequence.map((_, i) => Array.isArray(delay) ? delay[i] : delay));
  const pixels = views.map((v, i) => { const p = topDown(v, W, H); if (!worker) return p; views[i] = null; return p === v.rgba || p === v.data ? p.slice() : p; }); // with a worker one copy of each view travels, and the caller's list is emptied on the way
  if (worker) return inWorker(worker, { W, H, pixels, sequence, cs, loop, tolerance, dither }, onProgress, signal);
  return new Blob([await encodePixels({ W, H, pixels, sequence, cs, loop, tolerance, dither }, onProgress, signal)], { type: 'image/gif' });
}

/** ms -> 1/100 s. Rounds the running total, so 12 fps gives 8 8 9 ... and stays in time. Never below 2: browsers turn 0 and 1 into 10. */
export function centiseconds(ms) {
  let t = 0, done = 0;
  return ms.map(v => { t += v / 10; const c = Math.max(2, Math.round(t) - done); done += c; return c; });
}

/** pixels: RGBA byte arrays, one per view. Returns the bytes of the file. Also used by gif.worker.js. */
export async function encodePixels({ W, H, pixels, sequence, cs, loop, tolerance, dither }, onProgress, signal) {
  const check = async () => { await pause(); if (signal?.aborted) throw signal.reason ?? abortError(); };
  const palette = makePalette(pixels); onProgress?.(0.1); await check();
  const near = lookup(palette), image = [], used = [...new Set(sequence)];
  for (const [k, v] of used.entries()) { image[v] = compress(pixels[v], W, H, palette, near, tolerance, dither); onProgress?.(0.1 + 0.9 * (k + 1) / used.length); await check(); }
  const u16 = v => [v & 255, v >> 8 & 255], parts = [
    [71, 73, 70, 56, 57, 97, ...u16(W), ...u16(H), 0xf7, 0, 0], palette.bytes,                                   // GIF89a, 256 global colours
    ...(loop === null ? [] : [[0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, ...u16(loop), 0]]),   // NETSCAPE2.0, 0 = forever
    ...sequence.flatMap((v, i) => [[0x21, 0xf9, 4, 4, ...u16(cs[i]), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(W), ...u16(H), 0], image[v]]), [0x3b]];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let n = 0;
  for (const p of parts) { out.set(p, n); n += p.length; }
  return out;
}

// ------------------------------------------------------------------------------------------------ colour
const linear = Float32Array.from({ length: 256 }, (_, i) => i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4);
const toLinear = v => { const i = v | 0, f = v - i; return i > 254 ? 1 : linear[i] + (linear[i + 1] - linear[i]) * f; };
const toByte = l => Math.max(0, Math.min(255, Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055))));
function oklab(r, g, b, out, i) {
  r = toLinear(r); g = toLinear(g); b = toLinear(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[i] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; out[i + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[i + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}
function fromOklab(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(toByte);
}

function makePalette(pixels) {
  // histogram, every second pixel, with the true mean colour of each cell
  const cells = 1 << 18, n = new Uint32Array(cells), sr = new Float64Array(cells), sg = new Float64Array(cells), sb = new Float64Array(cells);
  for (const f of pixels) for (let i = 0; i < f.length; i += 8) {
    const r = f[i], g = f[i + 1], b = f[i + 2], k = (r & 252) << 10 | (g & 252) << 4 | b >> 2; n[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
  }
  let m = 0; for (let k = 0; k < cells; k++) if (n[k]) m++;
  const w = new Float64Array(m), c = new Float32Array(3 * m);
  for (let k = 0, j = 0; k < cells; k++) if (n[k]) { w[j] = n[k]; oklab(sr[k] / n[k], sg[k] / n[k], sb[k] / n[k], c, 3 * j++); }
  const p = splitByVariance(w, c, m, 256); refine(w, c, m, p, 5);
  const bytes = new Uint8Array(768); for (let i = 0; i < p.length; i += 3) bytes.set(fromOklab(p[i], p[i + 1], p[i + 2]), i);
  const lab = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) oklab(bytes[i], bytes[i + 1], bytes[i + 2], lab, i);
  return { bytes, lab, size: p.length / 3 };
}

/** Wu 1992: split the box with the largest variance where the split removes most of it, using cumulative moments on a 32^3 grid. */
function splitByVariance(w, c, m, K) {
  const D = 33, S = D * D * D, M = Array.from({ length: 5 }, () => new Float64Array(S)), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < 3 * m; i++) { const a = i % 3, v = c[i]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const f = lo.map((l, a) => 31.999 / Math.max(1e-6, hi[a] - l));
  for (let i = 0; i < m; i++) {
    const x = c[3 * i], y = c[3 * i + 1], z = c[3 * i + 2], q = w[i], k = (((x - lo[0]) * f[0] | 0) + 1) * D * D + (((y - lo[1]) * f[1] | 0) + 1) * D + ((z - lo[2]) * f[2] | 0) + 1;
    M[0][k] += q; M[1][k] += q * x; M[2][k] += q * y; M[3][k] += q * z; M[4][k] += q * (x * x + y * y + z * z);
  }
  for (const A of M) for (let r = 1; r < D; r++) { const area = new Float64Array(D); for (let g = 1; g < D; g++) { let line = 0; for (let b = 1; b < D; b++) { const k = r * D * D + g * D + b; line += A[k]; area[b] += line; A[k] = A[k - D * D] + area[b]; } } }
  const sum = (q, A) => { const a = q[0] * D * D, b = q[1] * D * D, g = q[2] * D, h = q[3] * D, y = q[4], z = q[5];
    return A[b + h + z] - A[b + h + y] - A[b + g + z] + A[b + g + y] - A[a + h + z] + A[a + h + y] + A[a + g + z] - A[a + g + y]; };
  const variance = q => { const n = sum(q, M[0]); return n ? sum(q, M[4]) - (sum(q, M[1]) ** 2 + sum(q, M[2]) ** 2 + sum(q, M[3]) ** 2) / n : 0; };
  const boxes = [[0, 32, 0, 32, 0, 32]], v = [variance(boxes[0])];
  while (boxes.length < K) {
    let i = 0; for (let k = 1; k < v.length; k++) if (v[k] > v[i]) i = k;
    if (!(v[i] > 0)) break;
    const box = boxes[i], N = sum(box, M[0]), T = [1, 2, 3].map(k => sum(box, M[k])); let best = 0, axis = -1, at = 0;
    for (let d = 0; d < 3; d++) for (let p = box[2 * d] + 1; p < box[2 * d + 1]; p++) {
      const h = box.slice(); h[2 * d + 1] = p; const n = sum(h, M[0]); if (n < 1e-9) continue; if (n > N - 1e-9) break;
      const s = [1, 2, 3].map(k => sum(h, M[k])), gain = (s[0] ** 2 + s[1] ** 2 + s[2] ** 2) / n + ((T[0] - s[0]) ** 2 + (T[1] - s[1]) ** 2 + (T[2] - s[2]) ** 2) / (N - n);
      if (gain > best) { best = gain; axis = d; at = p; }
    }
    if (axis < 0) { v[i] = 0; continue; }
    const other = box.slice(); box[2 * axis + 1] = at; other[2 * axis] = at; v[i] = variance(box); boxes.push(other); v.push(variance(other));
  }
  return Float32Array.from(boxes.flatMap(q => { const n = sum(q, M[0]) || 1; return [1, 2, 3].map(k => sum(q, M[k]) / n); }));
}

/** k-means; palette kept sorted by lightness so that the search can stop early */
function refine(w, c, m, p, rounds) {
  const K = p.length / 3, label = new Uint8Array(m), weight = Float64Array.from(w, v => v ** 0.6);
  for (let t = 0; t < rounds; t++) {
    const s = sorted(p), at = new Int32Array(K), acc = new Float64Array(4 * K); s.order.forEach((o, i) => { at[o] = i; });
    for (let i = 0; i < m; i++) {
      const o = s.order[nearest(s, c[3 * i], c[3 * i + 1], c[3 * i + 2], t ? at[label[i]] : -1)], q = weight[i]; label[i] = o;
      acc[4 * o] += q; acc[4 * o + 1] += q * c[3 * i]; acc[4 * o + 2] += q * c[3 * i + 1]; acc[4 * o + 3] += q * c[3 * i + 2];
    }
    for (let k = 0; k < K; k++) if (acc[4 * k]) for (let a = 0; a < 3; a++) p[3 * k + a] = acc[4 * k + 1 + a] / acc[4 * k];
  }
}
function sorted(p) {
  const order = Uint8Array.from(Array.from({ length: p.length / 3 }, (_, i) => i).sort((a, b) => p[3 * a] - p[3 * b])), pick = a => Float32Array.from(order, i => p[3 * i + a]);
  return { order, L: pick(0), A: pick(1), B: pick(2) };
}
function nearest({ L, A, B }, l, a, b, j) {
  const K = L.length;
  if (j < 0) { let lo = 0, hi = K - 1; while (lo < hi) { const q = lo + hi >> 1; if (L[q] < l) lo = q + 1; else hi = q; } j = lo; }
  let best = (L[j] - l) ** 2 + (A[j] - a) ** 2 + (B[j] - b) ** 2, at = j;
  for (let u = j + 1; u < K; u++) { let d = L[u] - l; if (d > 0 && d * d >= best) break; d = d * d + (A[u] - a) ** 2 + (B[u] - b) ** 2; if (d < best) { best = d; at = u; } }
  for (let u = j - 1; u >= 0; u--) { let d = l - L[u]; if (d > 0 && d * d >= best) break; d = d * d + (A[u] - a) ** 2 + (B[u] - b) ** 2; if (d < best) { best = d; at = u; } }
  return at;
}
/** nearest palette entry for a 6-6-6 cell, computed when first needed */
function lookup(palette) {
  const s = sorted(palette.lab.subarray(0, 3 * palette.size)), table = new Int16Array(1 << 18).fill(-1), p = new Float32Array(3);
  return { table, find(k) { oklab((k >> 10 & 252) + 1.5, (k >> 4 & 252) + 1.5, (k << 2 & 252) + 1.5, p, 0); return table[k] = s.order[nearest(s, p[0], p[1], p[2], -1)]; } };
}

// ------------------------------------------------------------------------------------------------ dither + LZW in one pass
function compress(rgba, W, H, palette, { table, find }, tolerance, strength) {
  let out = new Uint8Array((W * H >> 1) + 4096), n = 0, block = 0, bits = 0, held = 0, size = 9, next = 258;
  const first = new Uint16Array(4096), sibling = new Uint16Array(4096), colour = new Uint8Array(4096), limit = tolerance * tolerance;
  const R = new Float32Array(256), G = new Float32Array(256), B = new Float32Array(256);
  for (let i = 0; i < palette.size; i++) { R[i] = palette.bytes[3 * i]; G[i] = palette.bytes[3 * i + 1]; B[i] = palette.bytes[3 * i + 2]; }
  const byte = v => { out[n++] = v; if (n - block === 256) { out[block] = 255; block = n++; if (n + 512 > out.length) { const o = new Uint8Array(out.length * 1.5 | 0); o.set(out); out = o; } } };
  const put = code => { bits |= code << held; held += size; while (held >= 8) { byte(bits & 255); bits >>>= 8; held -= 8; } };
  out[n++] = 8; block = n++; put(256);
  let row = new Float32Array(3 * W + 6), below = new Float32Array(3 * W + 6), node = -1;                       // errors, one pixel of margin on both sides
  for (let y = 0, j = 0; y < H; y++) {
    below.fill(0);
    for (let x = 0, e = 3; x < W; x++, e += 3, j += 4) {
      let r = rgba[j] + row[e], g = rgba[j + 1] + row[e + 1], b = rgba[j + 2] + row[e + 2];
      r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
      const k = (r & 252) << 10 | (g & 252) << 4 | b >> 2; let q = table[k]; if (q < 0) q = find(k);
      if (node < 0) node = q;
      else {
        let hit = 0, best = limit;                                                                               // follow the dictionary?
        for (let c = first[node]; c; c = sibling[c]) {
          const p = colour[c]; if (p === q) { hit = c; break; }
          const dr = r - R[p], dg = g - G[p], db = b - B[p], d = 0.6 * dr * dr + dg * dg + 0.35 * db * db; if (d < best) { best = d; hit = c; }
        }
        if (hit) { node = hit; q = colour[hit]; }
        else {
          put(node);
          if (next < 4096) { colour[next] = q; sibling[next] = first[node]; first[node] = next; if (next++ === 1 << size && size < 12) size++; }
          else { put(256); first.fill(0); size = 9; next = 258; }
          node = q;
        }
      }
      let dr = (r - R[q]) * strength, dg = (g - G[q]) * strength, db = (b - B[q]) * strength;
      dr = dr > 48 ? 48 : dr < -48 ? -48 : dr; dg = dg > 48 ? 48 : dg < -48 ? -48 : dg; db = db > 48 ? 48 : db < -48 ? -48 : db;
      row[e + 3] += dr * 0.4375; row[e + 4] += dg * 0.4375; row[e + 5] += db * 0.4375;
      below[e - 3] += dr * 0.1875; below[e - 2] += dg * 0.1875; below[e - 1] += db * 0.1875;
      below[e] += dr * 0.3125; below[e + 1] += dg * 0.3125; below[e + 2] += db * 0.3125;
      below[e + 3] += dr * 0.0625; below[e + 4] += dg * 0.0625; below[e + 5] += db * 0.0625;
    }
    const t = row; row = below; below = t;
  }
  put(node); put(257); if (held > 0) byte(bits & 255);
  const rest = n - block - 1; out[block] = rest; if (rest) out[n++] = 0;                                         // an empty last block is the terminator itself
  return out.slice(0, n);
}

// ------------------------------------------------------------------------------------------------ worker
let ids = 0;
function inWorker(worker, job, onProgress, signal) {
  const id = ++ids, own = job.pixels;
  return new Promise((ok, no) => {
    const done = f => v => { worker.removeEventListener('message', hear); worker.removeEventListener('error', fail); signal?.removeEventListener('abort', stop); f(v); };
    const hear = ({ data: m }) => { if (m.id !== id) return; if (m.progress !== undefined) onProgress?.(m.progress); else if (m.gif) done(ok)(new Blob([m.gif], { type: 'image/gif' })); else done(no)(new Error(m.error)); };
    const fail = done(e => no(new Error('GIF worker failed: ' + (e.message || 'could not load')))), stop = done(() => { worker.postMessage({ id, abort: true }); no(signal.reason ?? abortError()); });
    worker.addEventListener('message', hear); worker.addEventListener('error', fail); signal?.addEventListener('abort', stop);
    worker.postMessage({ id, job: { ...job, pixels: own } }, own.map(p => p.buffer));
  });
}
