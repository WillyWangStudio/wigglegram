// Structure from small motion: where the camera of every view stood and how deep every point lies. The points of the reference view carry one inverse
// depth each, every other view one rotation and one shift. Solved by Levenberg-Marquardt with the depths eliminated (Schur complement). The sums over
// points and views are in kernels.js. Coordinates are "rays": pixels from the centre, over the focal length.
import { mem, begin, room } from './kernels.js';
import { median, percentile } from './image.js';

const ERROR = .35, CAM = 12 * 8, STEP = 6 * 8, STILL = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; // how exact a place is, in pixels; bytes of a camera and of a step; a camera: rotation by rows, shift
const put = (at, v) => mem.F64.set(v, at >> 3), take = (at, n) => mem.F64.slice(at >> 3, (at >> 3) + n);

/** Writes the camera at from, turned and shifted by the six numbers at step, to to. */
function moveCamera(from, step, to) {
  const f = mem.F64, a = from >> 3, s = step >> 3, o = to >> 3, x = f[s], y = f[s + 1], z = f[s + 2], t = Math.sqrt(x * x + y * y + z * z), p = t < 1e-8 ? 1 : Math.sin(t) / t, q = t < 1e-8 ? .5 : (1 - Math.cos(t)) / (t * t);
  const E = [1 - q * (y * y + z * z), q * x * y - p * z, q * x * z + p * y, q * x * y + p * z, 1 - q * (x * x + z * z), q * y * z - p * x, q * x * z - p * y, q * y * z + p * x, 1 - q * (x * x + y * y)];
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) f[o + 3 * r + c] = E[3 * r] * f[a + c] + E[3 * r + 1] * f[a + 3 + c] + E[3 * r + 2] * f[a + 6 + c]; f[o + 9 + r] = f[a + 9 + r] + f[s + 3 + r]; }
}

// With a handful of views from close together, the scene turned inside out fits almost as well, and no fit can tell which is
// right. How far the middle of the picture stands in front of its top edge (-1 .. 1) then decides: a subject stands in front.
function front(x, y, rho) {
  const hx = Math.max(...x.map(Math.abs)), hy = Math.max(...y.map(Math.abs)), at = f => rho.filter((_, j) => f(x[j], y[j]));
  const top = at((x, y) => y < -.5 * hy), mid = at((x, y) => Math.abs(x) < .5 * hx && y > -.35 * hy && y < .6 * hy);
  return top.length > 7 && mid.length > 7 ? (median(mid) - median(top)) / (percentile(rho, .96) - percentile(rho, .04) + 1e-9) : 0;
}

/**
 * The movement of a camera from the points sel of t (Tracks). few: photos from far apart instead of a video. The constructor does what is the same for
 * every lens: which views carry the solution (the key views), and two guesses of the depths, because which way the camera went is not known yet. ok: is there
 * anything to solve? Then sketch() a lens, solve() the sketches that are worth it, and rate() the best.
 */
export class Motion {
  constructor(t, sel, ref, few, keys = 12) {
    const { N, w, h } = t, n = sel.length, m = n + n % 2, X = w / 2 - .5, Y = h / 2 - .5; Object.assign(this, { N, n, m, ref, few, long: Math.max(w, h) }); begin(); // the loops take two points at a time
    this.rooms({ px: m, py: m, u: N * m, v: N * m, w: N * m, tmp: N * m, out: 6 }); let f = mem.F64; const K = mem.loops, { px, py, u, v, w: W, tmp, out } = this, row = i => 8 * i * m; f.fill(0, px >> 3, tmp >> 3);
    sel.forEach((id, j) => { f[(px >> 3) + j] = t.px[id] - X; f[(py >> 3) + j] = t.py[id] - Y; }); // in pixels from the centre, the places in every view one after the other
    for (let i = 0; i < N; i++) for (let j = 0, a = row(i) >> 3; j < n; j++) { const k = i * t.n + sel[j], g = t.weight[k]; if (g) { f[(u >> 3) + a + j] = t.x[k] - X; f[(v >> 3) + a + j] = t.y[k] - Y; f[(W >> 3) + a + j] = g; } }
    const all = Array.from({ length: N }, (_, i) => { if (i === ref || K.parallax(m, px, py, u + row(i), v + row(i), W + row(i), ERROR, tmp, out) < 4) return null; const [a, b, tx, ty, dx, dy] = take(out, 6); return { a, b, tx, ty, size: Math.hypot(dx, dy), level: dx >= dy }; });
    let far = ref ? 0 : 1; all.forEach((s, i) => { if (s && s.size > (all[far]?.size ?? 0)) far = i; }); const s = all[far]; this.ok = !!s; if (!s) return;
    const others = [...all.keys()].filter(i => all[i]), key = others.length > keys ? [...new Set([far, ...Array.from({ length: keys }, (_, k) => others[Math.round(k * (others.length - 1) / (keys - 1))])])].sort((a, b) => a - b) : others; // evenly over the sequence, always with the first, the last and the one that moved most
    const guess = sign => Float64Array.from({ length: m }, (_, j) => { const a = (row(far) >> 3) + j, x = f[(px >> 3) + j], y = f[(py >> 3) + j]; return f[(W >> 3) + a] ? Math.max(.25, 1 + sign * .7 * (s.level ? f[(u >> 3) + a] - (s.a * x - s.b * y + s.tx) : f[(v >> 3) + a] - (s.b * x + s.a * y + s.ty)) / Math.max(s.size, ERROR)) : 1; });
    this.starts = [guess(1), guess(-1)]; this.keys = key.length; this.order = [...key, ...others.filter(i => !key.includes(i))]; // from here on the key views come first
    const R = this.order.length, D = 6 * this.keys; this.rooms({ x: m, y: m, ox: R * m, oy: R * m, ow: R * m, seen: R * m, cams: 12 * (R + 1), cams2: 12 * (R + 1), rho: m, rho2: m, A: 6 * D, b: D, step: D, E: D * m, C: m, d: m, W: (D + 1) * m, G: D * D, g: D, S: D * D }); f = mem.F64;
    this.order.forEach((i, r) => { const g = f.subarray((W + row(i)) >> 3, (W + row(i + 1)) >> 3); put(this.ow + row(r), g); put(this.seen + row(r), g.map(Math.sign)); });
  }
  rooms(o) { for (const k in o) this[k] = room(8 * o[k]); }
  /** Takes a lens, focal: focal length over the long side of the picture. Turns everything into rays. */
  lens(focal) {
    const f = mem.F64, F = this.F = focal * this.long, k = 1 / F, { m, order } = this, rays = (from, to) => { from >>= 3; to >>= 3; for (let j = 0; j < m; j++) f[to + j] = f[from + j] * k; }; this.noise = ERROR / F;
    rays(this.px, this.x); rays(this.py, this.y); order.forEach((i, r) => { rays(this.u + 8 * i * m, this.ox + 8 * r * m); rays(this.v + 8 * i * m, this.oy + 8 * r * m); });
  }
  /** Robust misfit of n views, from row r on. */
  misfit(cams, rho, s2, prior = 0, n = this.keys, r = 0, weight = this.ow) { const o = 8 * r * this.m; return mem.loops.cost(n, this.m, cams, this.x, this.y, rho, this.ox + o, this.oy + o, weight + o, s2, prior); }
  /** The mean of log(1 + error^2), in pixels, over all places in n views. */
  fit(n) { let k = 0; const s = this.seen >> 3; for (let j = 0; j < n * this.m; j++) k += mem.F64[s + j]; return this.F ** 2 * this.misfit(this.cams, this.rho, this.F ** -2, 0, n, 0, this.seen) / k; }
  error() { return mem.loops.quantile(this.tmp, mem.loops.errors(this.keys, this.m, this.cams, this.x, this.y, this.rho, this.ox, this.oy, this.ow, 0, this.tmp), .5); }
  load({ cams, rho }) { put(this.cams, cams); put(this.rho, rho); }

  /** Improves the cameras of the key views and the depths. still: so many rounds with the depths as they are. Returns the misfit. */
  bundle(rounds, still) {
    const K = mem.loops, { keys: n, m, noise, x, y, ox, oy, ow, A, b, E, C, d, G, g, S, step } = this, D = 6 * n, f = mem.F64, prior = noise * noise * .02; // a weak pull of the depths to the mean keeps points that never move from running away
    let l = 1e-3, s2 = (noise * 3) ** 2, cur = this.misfit(this.cams, this.rho, s2, prior);
    for (let it = 0; it < rounds; it++) {
      const free = it >= still; K.equations(n, m, this.cams, x, y, this.rho, ox, oy, ow, s2, prior, A, b, free ? E : 0, C, d); if (free) K.schur(D, m, E, C, d, this.W, G, g);
      let ok = false;
      for (let tries = 0; tries < 8 && !ok; tries++) {
        let sound = 1; if (free) sound = K.solve(D, A, b, G, g, l, 1e-10, S, step); else for (let i = 0; i < n && sound; i++) sound = K.solve(6, A + 6 * STEP * i, b + STEP * i, 0, 0, l, 1e-10, S, step + STEP * i); // without the depths every view stands alone
        if (!sound) { l = Math.max(l * 8, 1e-6); continue; }
        for (let i = 0; i < n; i++) moveCamera(this.cams + CAM * i, step + STEP * i, this.cams2 + CAM * i); if (free) K.depths(D, m, this.rho, E, C, d, step, l, this.rho2);
        const next = this.misfit(this.cams2, free ? this.rho2 : this.rho, s2, prior); if (!(next < cur)) { l = Math.max(l * 6, 1e-6); continue; }
        if ((cur - next) / cur < 1e-5 && it > still + 2) it = rounds; cur = next; l = Math.max(l / 6, 1e-9); ok = true;
        [this.cams, this.cams2] = [this.cams2, this.cams]; if (free) [this.rho, this.rho2] = [this.rho2, this.rho];
      }
      if (!ok) break;
      if (it % 3 === 2) { // rescale (gauge) and re-estimate the noise
        const r = this.rho >> 3, c = this.cams >> 3, mid = median(f.subarray(r, r + this.n).filter(v => v > 0)) || 1;
        if (mid > 1e-3) { for (let j = 0; j < this.n; j++) f[r + j] /= mid; for (let i = 0; i < n; i++) for (let k = 9; k < 12; k++) f[c + 12 * i + k] *= mid; }
        s2 = (Math.max(noise, 1.48 * this.error()) * 2.2) ** 2; cur = this.misfit(this.cams, this.rho, s2, prior);
      }
    }
    return cur;
  }
  /** Improves the camera of row r, with the depths as they are. */
  resect(r) {
    const K = mem.loops, { m, x, y, rho, A, b, S, step, cams2, noise } = this, cam = this.cams + CAM * r, o = 8 * r * m, s2 = (noise * 3) ** 2; let l = 1e-4, cur = this.misfit(cam, rho, s2, 0, 1, r);
    for (let it = 0; it < 12; it++) {
      K.equations(1, m, cam, x, y, rho, this.ox + o, this.oy + o, this.ow + o, s2, 0, A, b, 0, 0, 0); let ok = false;
      for (let tries = 0; tries < 6 && !ok; tries++) {
        if (K.solve(6, A, b, 0, 0, l, 1e-9, S, step)) { moveCamera(cam, step, cams2); const next = this.misfit(cams2, rho, s2, 0, 1, r); if (next < cur) { if ((cur - next) / cur < 1e-6) it = 12; ok = true; cur = next; l = Math.max(l / 6, 1e-9); put(cam, take(cams2, 12)); break; } }
        l = Math.max(l * 8, 1e-6);
      }
      if (!ok) break;
    }
  }

  /** A first solution for a lens, from the better of the two guesses, and how well it fits. */
  sketch(focal) {
    this.lens(focal); const { few, keys, n, F } = this, runs = this.starts.map(rho => { this.load({ cams: Array(keys).fill(STILL).flat(), rho }); const cost = this.bundle(few ? 80 : 14, 3); return { focal, cams: take(this.cams, 12 * keys), rho: take(this.rho, this.m), cost: few ? this.misfit(this.cams, this.rho, F ** -2) : cost, fit: this.fit(keys) }; }).sort((a, b) => a.cost - b.cost); // few: both to the end, measured with the same ruler
    const nose = r => front(take(this.px, n), take(this.py, n), r.rho.subarray(0, n)); return few && runs[0].cost > .3 * runs[1].cost && nose(runs[1]) - nose(runs[0]) > .17 ? runs[1] : runs[0];
  }
  /** The best cameras and depths from a sketch. row: where the camera of each view is in cams, -1: it has none. */
  solve(s) {
    this.lens(s.focal); this.load(s); this.bundle(20, 0); const { N, ref, keys, order, m } = this, R = order.length, rms = this.error(), row = Array(N).fill(-1); put(this.cams + CAM * R, STILL); row[ref] = R; order.forEach((i, r) => { if (r < keys) row[i] = r; });
    for (let r = keys; r < R; r++) { const i = order[r]; let near = ref; row.forEach((q, k) => { if (q >= 0 && Math.abs(k - i) < Math.abs(near - i)) near = k; }); put(this.cams + CAM * r, take(this.cams + CAM * row[near], 12)); this.resect(r); row[i] = r; } // the other views, each from the nearest one that has its camera
    return { focal: s.focal, rms, row, cams: take(this.cams, 12 * (R + 1)), rho: take(this.rho, m), fit: this.fit(R) };
  }
  /** What there is to know about a solution. trust: how well a point obeys the rigid scene (1 good, 0 moving or mistracked). err: median error of a view. */
  rate({ focal, rms, row, cams, rho }) {
    this.lens(focal); this.load({ cams, rho }); const { n, m, keys, order } = this, R = order.length; mem.loops.errors(R, m, this.cams, this.x, this.y, this.rho, this.ox, this.oy, this.ow, 1, this.tmp);
    const e = take(this.tmp, R * m), s2 = (Math.max(this.noise, rms) * 3) ** 2, camera = r => ({ R: Array.from(cams.subarray(12 * r, 12 * r + 9)), t: Array.from(cams.subarray(12 * r + 9, 12 * r + 12)) }), trust = [];
    for (let j = 0; j < n; j++) { const v = []; for (let r = 0; r < keys; r++) if (e[r * m + j] >= 0) v.push(e[r * m + j]); trust.push(v.length ? 1 / (1 + median(v) ** 2 / s2) : 0); }
    return { cams: row.map(r => r < 0 ? null : camera(r)), rho: Array.from(rho.subarray(0, n)), trust, rms, noise: this.noise, err: row.map(r => r < 0 || r === R ? 0 : median(e.subarray(r * m, (r + 1) * m).filter(v => v >= 0))) };
  }
}
