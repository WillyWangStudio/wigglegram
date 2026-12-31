// Follows the corners of one picture through all the others: pyramidal Lucas-Kanade tracking (inverse compositional, with gain and offset compensation
// so that auto-exposure does not matter). The loops over pixels are in kernels.js.
import { mem, begin, room, giveBack } from './kernels.js';
import { median } from './image.js';

const PATCH = 720 * 4, FACTS = 11 * 8; // bytes of a template on one level, see research/kernels.c
const LIGHT = Float64Array.from({ length: 256 }, (_, v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); // sRGB -> linear

/** Colour of a frame at a place, in linear light, into o from k on. im.rgb: 8 bits at 1/im.rs of the size of the grey picture. */
function colour(im, x, y, o, k) {
  const { rgb, rw: w, rh: h, rs } = im, px = Math.min(w - 1.001, Math.max(0, (x + .5) / rs - .5)), py = Math.min(h - 1.001, Math.max(0, (y + .5) / rs - .5)), x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0, i = (y0 * w + x0) * 3, W = w * 3;
  for (let c = 0; c < 3; c++) o[k + c] = (LIGHT[rgb[i + c]] * (1 - fx) + LIGHT[rgb[i + 3 + c]] * fx) * (1 - fy) + (LIGHT[rgb[i + W + c]] * (1 - fx) + LIGHT[rgb[i + W + 3 + c]] * fx) * fy;
}

/** Coarse shift of a whole small picture against another one (for photo sets with big jumps). */
function globalShift(a, b, w, h, maxX = .35, maxY = .2) {
  const mx = Math.round(w * maxX), my = Math.round(h * maxY); let best = -2, bx = 0, by = 0;
  for (let dy = -my; dy <= my; dy++) for (let dx = -mx; dx <= mx; dx++) {
    const x0 = Math.max(0, -dx), x1 = Math.min(w, w - dx), y0 = Math.max(0, -dy), y1 = Math.min(h, h - dy); let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = a[y * w + x], q = b[(y + dy) * w + x + dx]; n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q; }
    const c = (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) + 1e-6), s = c - .05 * (Math.abs(dx) / w + Math.abs(dy) / h); if (s > best) { best = s; bx = dx; by = dy; }
  }
  return [bx, by];
}

/**
 * frames: from reduce() in align.js; ref: the one whose corners are followed; near: neighbours are close together (a video). N: how many there will be, the
 * others may still come in. When step() has followed them all, the n points px, py (pixels in frame ref) are in frame i at x, y [i * n + j], with
 * weight [i * n + j] (0..1, 0: not found). sharp, gain, tone: one for each frame.
 */
export class Tracks {
  constructor(frames, ref, near, N = frames.length) {
    const { w, h } = frames[ref], levels = []; Object.assign(this, { frames, ref, near, N, w, h, turn: begin() });
    for (let a = w, b = h; ; a >>= 1, b >>= 1) { levels.push([room(4 * a * b), a, b]); if (levels.length === (near ? 4 : 5) || Math.min(a, b) < 24) break; }
    this.levels = levels; this.lv = room(12 * levels.length); this.gray = room(w * h); this.row = room(4 * w + 16); mem.I32.set(levels.flat(), this.lv >> 2); this.show(frames[ref]);
    const pts = this.corners(w <= h ? 10 : 15, Math.round(Math.min(w, h) / 40)), n = this.n = pts.length, px = this.px = Float64Array.from(pts, p => p.x), py = this.py = Float64Array.from(pts, p => p.y), all = N * n;
    this.at = room(16 * n); this.out = room(24 * n); this.tmp = room(8 * n); this.data = room(n * levels.length * PATCH); this.facts = room(n * levels.length * FACTS);
    pts.forEach((p, j) => mem.F64.set([p.x, p.y], (this.at >> 3) + 2 * j)); mem.loops.templates(this.lv, levels.length, n, this.at, this.data, this.facts);
    this.x = new Float64Array(all); this.y = new Float64Array(all); this.weight = new Float64Array(all); this.x.set(px, ref * n); this.y.set(py, ref * n); this.weight.fill(1, ref * n, ref * n + n);
    this.sharp = new Float32Array(N); this.sharp[ref] = 1; this.gain = Array.from({ length: N }, () => [1, 1, 1]); this.tone = Array(N).fill(null); this.light = new Float64Array(3 * n); pts.forEach((p, j) => colour(frames[ref], p.x, p.y, this.light, 3 * j));
    const detail = add => { pts.forEach((p, j) => mem.F64.set([p.x + add, p.y + add], (this.out >> 3) + 3 * j)); mem.loops.energy(this.lv, n, this.out, this.tmp); return mem.F64.slice(this.tmp >> 3, (this.tmp >> 3) + n); };
    this.detail = detail(0); if (n) this.sharp[ref] = Math.sqrt(median(detail(.21).map((e, j) => e / (this.detail[j] + 1e-9)))); // read between the pixels like the other frames, else the reference always wins
    this.small = near ? null : this.smallest(); this.ways = [1, -1].map(s => ({ i: ref + s, s, x: px.slice(), y: py.slice(), vx: 0, vy: 0 })); // forwards and backwards in time: where the points were last and how they move
  }
  /** Is the memory of the loops still ours? */
  get alive() { return mem.turn === this.turn; }
  /** Puts a frame and its smaller copies into the memory of the loops. */
  show(im) { mem.U8.set(im.gray, this.gray); mem.loops.pyramid(this.gray, this.lv, this.levels.length, this.row); }
  smallest() { const [p, a, b] = this.levels.at(-1); return mem.F32.slice(p >> 2, (p >> 2) + a * b); }
  /** The best corners of the frame in memory: at most two in each cell, at least so many pixels apart. */
  corners(cols, apart) {
    const { w, h } = this, margin = 9, score = room(4 * w * h), rows = room(72 * w), list = room(4 * w * h); mem.F32.fill(0, score >> 2, (score >> 2) + w * h);
    const n = mem.loops.corners(this.lv, margin, score, rows, list, w * h), at = mem.I32.slice(list >> 2, (list >> 2) + n), s = mem.F32.subarray(score >> 2, (score >> 2) + w * h), down = Math.max(1, Math.round(cols * h / w)), cw = w / cols, ch = h / down, pts = [];
    for (let r = 0, from = 0; r < down; r++) { // at is in reading order: a row of cells needs only a part of it. Cells overlap where they do not end between two pixels
      const top = Math.floor(r * ch) * w, bottom = Math.min(h - margin, (r + 1) * ch), cells = Array.from({ length: cols }, () => []); while (from < n && at[from] < top) from++;
      for (let k = from; k < n; k++) { const x = at[k] % w, y = (at[k] - x) / w; if (y >= bottom) break; for (let c = Math.max(0, Math.floor(x / cw) - 1), e = Math.min(cols, c + 3); c < e; c++) if (x >= Math.floor(c * cw) && x < (c + 1) * cw) cells[c].push({ x, y, s: s[at[k]] }); }
      for (const list of cells) { let kept = 0; list.sort((a, b) => b.s - a.s); for (const q of list) { if (kept === 2) break; if (pts.every(p => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= apart * apart)) { pts.push(q); kept++; } } }
    }
    giveBack(score); return pts;
  }
  /** Follows the points into one more frame. False: there is none, or not yet. */
  step() {
    const way = this.ways.find(q => this.frames[q.i]); if (!way) return false;
    const { n, px, py, near, at, out, tmp } = this, { i } = way, im = this.frames[i], K = mem.loops, F = mem.F64, A = at >> 3, O = out >> 3, T = tmp >> 3, last = this.levels.length - 1; let { x, y, vx, vy } = way;
    way.i += way.s; if (im.w !== this.w || im.h !== this.h) return true; this.show(im); // another shape: the phone was turned, nothing to find there
    if (!near) { const [, a, b] = this.levels[last], [dx, dy] = globalShift(this.small, this.smallest(), a, b); vx = dx << last; vy = dy << last; x = px; y = py; } // photo sets: find the big jump first
    const follow = (top, j, e) => K.follow(this.lv, last + 1, Math.min(top, last), j, e, this.data, this.facts, at, out), middleOf = f => { let m = 0; for (let j = 0; j < n; j++) { const v = f(j); if (v === v) F[T + m++] = v; } return K.quantile(tmp, m, .5); };
    for (let j = 0; j < n; j++) { F[A + 2 * j] = x[j] + vx; F[A + 2 * j + 1] = y[j] + vy; } follow(near ? 2 : 4, 0, n);
    // neighbours vote: a point that disagrees with what is around it gets a second start from the vote
    const mx = middleOf(j => F[O + 3 * j + 2] > .8 ? F[O + 3 * j] - px[j] : NaN), my = middleOf(j => F[O + 3 * j + 2] > .8 ? F[O + 3 * j + 1] - py[j] : NaN);
    for (let j = 0; j < n; j++) { const o = O + 3 * j, a = F[o], b = F[o + 1], like = F[o + 2]; if (like >= .75) continue; F[A + 2 * j] = px[j] + mx; F[A + 2 * j + 1] = py[j] + my; follow(3, j, j + 1); if (!(F[o + 2] > like)) { F[o] = a; F[o + 1] = b; F[o + 2] = like; } }
    if (near) { way.vx = mx - middleOf(j => x[j] - px[j]); way.vy = my - middleOf(j => y[j] - py[j]); }
    for (let j = 0, q = i * n; j < n; j++, q++) { const like = F[O + 3 * j + 2]; if (like > .75) { way.x[j] = this.x[q] = F[O + 3 * j]; way.y[j] = this.y[q] = F[O + 3 * j + 1]; this.weight[q] = Math.min(1, (like - .7) / .25); } else { way.x[j] += way.vx; way.y[j] += way.vy; } }
    this.compare(i, im); return true;
  }
  /** Sharpness and light of a frame against the reference, from the places that were found. */
  compare(i, im) {
    const { n, light, detail, tmp } = this, F = mem.F64, T = tmp >> 3, here = this.seen ||= new Float64Array(3 * n), found = this.weight.subarray(i * n, i * n + n); let m = 0;
    mem.loops.energy(this.lv, n, this.out, tmp); for (let j = 0; j < n; j++) if (found[j] && detail[j] > 60) F[T + m++] = F[T + j] / detail[j]; this.sharp[i] = Math.sqrt(mem.loops.quantile(tmp, m, .5));
    for (let j = 0; j < n; j++) if (found[j]) colour(im, this.x[i * n + j], this.y[i * n + j], here, 3 * j);
    this.gain[i] = [0, 1, 2].map(q => { m = 0; for (let j = 0; j < n; j++) { const a = light[3 * j + q], b = here[3 * j + q]; if (found[j] && a > .012 && a < .85 && b > .012 && b < .85) F[T + m++] = a / b; } return m > 8 ? Math.min(2.5, Math.max(.4, mem.loops.quantile(tmp, m, .5))) : 1; });
    if (!this.near) { const t = toneFit(this, i, here); if (t) { this.gain[i] = t.slice(0, 3); this.tone[i] = t.slice(3); } }
  }
}

/**
 * How the light of one picture differs from the reference, for sets of photos and cameras with several lenses, where a
 * single gain is not enough: log(ref / this) = a + b log(this / .18) + c x + d y for each colour (strength, contrast, slow
 * shading), fitted on the same places of the scene. x, y: places in this picture, -1..1.
 */
function toneFit({ n, w, h, x, y, weight, light }, i, here) {
  const o = new Array(12).fill(0);
  for (let q = 0; q < 3; q++) {
    const rows = []; for (let j = 0; j < n; j++) { const p = i * n + j, u = here[3 * j + q], v = light[3 * j + q]; if (weight[p] && u > .006 && u < .8 && v > .006 && v < .8) rows.push([1, Math.log(u / .18), x[p] / w * 2 - 1, y[p] / h * 2 - 1, Math.log(v / u)]); }
    const m = rows.length; if (m < 24) return null; let k = [median(rows.map(r => r[4])), 0, 0, 0];
    for (let it = 0; it < 12; it++) {
      const e = rows.map(r => r[4] - k[0] - k[1] * r[1] - k[2] * r[2] - k[3] * r[3]), s = 1.48 * median(e.map(Math.abs)) + .004, A = new Float64Array(16), b = new Float64Array(4);
      rows.forEach((r, i) => { const w = 1 / (1 + (e[i] / (1.5 * s)) ** 2); for (let p = 0; p < 4; p++) { b[p] += w * r[p] * r[4]; for (let c = 0; c < 4; c++) A[p * 4 + c] += w * r[p] * r[c]; } });
      for (let p = 1; p < 4; p++) A[p * 5] += .02 * m; // small corrections are preferred
      for (let p = 0; p < 4; p++) { const d = A[p * 5]; for (let r = p + 1; r < 4; r++) { const f = A[r * 4 + p] / d; for (let c = p; c < 4; c++) A[r * 4 + c] -= f * A[p * 4 + c]; b[r] -= f * b[p]; } }
      for (let p = 3; p >= 0; p--) { let t = b[p]; for (let c = p + 1; c < 4; c++) t -= A[p * 4 + c] * k[c]; k[p] = t / A[p * 5]; }
    }
    if (!k.every(isFinite) || Math.abs(k[0]) > 1.2) return null; o[q] = Math.exp(k[0]); for (let p = 1; p < 4; p++) o[p * 3 + q] = Math.min(.3, Math.max(-.3, k[p]));
  }
  return o;
}
