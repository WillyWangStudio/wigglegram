// What the page and the worker do with an analysis (align.js): choose frames, plan the views for every change of the sliders, map and crop them.
import { sample, percentile, weightedMedian, similarity } from './image.js';

export const FOCAL = .8; // focal length over the long side of the picture: the main camera of a phone

/** The same analysis for some of the frames. keep: frame numbers, the reference must be among them. */
export function subset(a, keep) {
  const f = v => v && keep.map(i => v[i]); return { ...a, N: keep.length, ref: Math.max(0, keep.indexOf(a.ref)), obs: f(a.obs), sharp: f(a.sharp), gain: f(a.gain), tone: f(a.tone), cams: f(a.cams), C: f(a.C), s: f(a.s), err: f(a.err) };
}
/** Tells analyses apart. */
export const markOf = a => [a.N, a.ref, a.pts.length, a.rms].join();
/** An analysis for the way between page and worker, and as it was before: the 17000 small objects in obs take five times as long to send as the same numbers in one row. */
export function folded(a) { const n = a.pts.length, o = new Float64Array(3 * a.N * n); a.obs.forEach((v, i) => v?.forEach((q, j) => { if (q) { const k = 3 * (i * n + j); o[k] = q.x; o[k + 1] = q.y; o[k + 2] = q.w; } })); return { ...a, obs: o }; }
export function unfolded(a) { const o = a.obs, n = a.pts.length; return { ...a, obs: Array.from({ length: a.N }, (_, i) => Array.from({ length: n }, (_, j) => { const k = 3 * (i * n + j); return o[k + 2] ? { x: o[k], y: o[k + 1], w: o[k + 2] } : null; })) }; }
/** Which frames are worth keeping: spread over the sweep, the sharper of two neighbours, at most max. In time order. */
export function worthKeeping(a, max = 36) {
  const all = [...Array(a.N).keys()]; if (!a.ok || a.N <= 8) return all.slice(0, max);
  const good = all.filter(i => a.cams[i] && a.err[i] < Math.max(4 * a.rms, 5 * a.noise)), lo = Math.min(...good.map(i => a.s[i])), hi = Math.max(...good.map(i => a.s[i])), top = percentile(good.map(i => a.sharp[i]), .85) + 1e-6, cell = new Map(), n = Math.max(1, max - 1);
  for (const i of good) { const k = Math.min(n - 1, Math.floor((a.s[i] - lo) / (hi - lo + 1e-12) * n)), q = Math.min(1, a.sharp[i] / top) - .5 * a.err[i] / (a.rms + 1e-12) * .1, c = cell.get(k) || cell.set(k, []).get(k); c.push([q, i]); }
  const keep = new Set([a.ref]); for (let round = 0; keep.size < Math.min(max, good.length) && round < 8; round++) for (const c of cell.values()) { c.sort((x, y) => y[0] - x[0]); if (c[round] && c[round][0] > .45 && keep.size < max) keep.add(c[round][1]); }
  return [...keep].sort((x, y) => x - y);
}

/* ---------- planning ---------- */

const invAdd = (cam, rho0) => { const { R, t } = cam; return [R[0], R[1], R[2] + t[0] * rho0, R[3], R[4], R[5] + t[1] * rho0, R[6], R[7], R[8] + t[2] * rho0]; };
const apply = (H, x, y) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };

/** Inverse depth under a spot (0..1 in the reference frame), or of the automatic subject. turn: how the shot is turned in its print (轉向). Who stands in it can only be told there: on its side the floor is a wall, and the friend a part of it. */
export function pivotDepth(a, spot, turn = 0) {
  if (!spot) { const known = subjects.get(a) || subjects.set(a, {}).get(a); return known[turn] ??= subject(turnedBy(a, turn)); }
  const hx = a.w / 2 / a.F, hy = a.h / 2 / a.F, s = .17 * Math.min(hx, hy), w = around(a, (spot.x * 2 - 1) * hx, (spot.y * 2 - 1) * hy, s, s); return settle(a, weightedQuantile(a.rho, w, .55), w);
}
const turnedBy = (a, turn) => !turn ? a : { ...a, w: turn % 180 ? a.h : a.w, h: turn % 180 ? a.w : a.h, pts: a.pts.map(({ x, y }) => turn === 90 ? { x: -y, y: x } : turn === 180 ? { x: -x, y: -y } : { x: y, y: -x }) };
const subjects = new WeakMap(), bell = (v, s) => Math.exp(-(v * v) / (2 * s * s)), trusted = a => a.trust.map(t => .3 + .7 * t); // what moves by itself is often the subject: it counts too
const around = (a, x, y, sx, sy) => { const t = trusted(a); return a.pts.map((p, j) => Math.max(1e-9, t[j] * bell(p.x - x, sx) * bell(p.y - y, sy))); };
/**
 * Nobody tapped. The layer that fills the middle (back) may be a wall behind the subject: a friend before a house is small in the middle, or below it.
 * So look for what STANDS in the picture: farther things can be seen to its left and to its right at its own height. The ground does not (it is as near
 * on both sides), nor does a wall, a house that goes on beyond the picture, or a head that comes in from the border. Of the layers that stand, the one
 * that is there over most of the height wins, and a near one before a far one: the friend, not the glass in their hand, and not the tower behind them.
 * tests/pivot.mjs has 45 kinds of pictures.
 */
function subject(a) {
  const hx = a.w / 2 / a.F, hy = a.h / 2 / a.F, m = Math.min(hx, hy), far = a.far, depth = a.near - far + 1e-9, w = around(a, 0, -.08 * hy, .34 * m, .42 * m), back = settle(a, weightedQuantile(a.rho, w, .68), w), t = trusted(a), K = 10;
  // from near to far. v: depth, 1 = near. col: weight in the middle of the width. low: weight around the middle and below it
  const P = a.pts.map((p, j) => { const x = p.x / hx, y = p.y / hy, d = y - .05; return { j, x, y, v: (a.rho[j] - far) / depth, row: Math.min(K - 1, Math.max(0, (y + 1) / 2 * K | 0)), col: t[j] * bell(x, .3), low: t[j] * bell(x, .35) * bell(d, d > 0 ? .6 : .45) }; }).sort((p, q) => q.v - p.v);
  // one, two: farther things beside it, on one side or on both, at its height; some of them not above it, or it is the floor before a wall. near to far as P is, so that shares of them can be read off
  const X = Float64Array.from(P, p => p.x), Y = Float64Array.from(P, p => p.y), Z = Float64Array.from(P, p => p.v), M = P.length, lists = [0, 1, 2, 3].map(() => new Float64Array(M)), num = [0, 0, 0, 0], put = (k, z) => { lists[k][num[k]++] = z; };
  const part = (k, q) => { const v = lists[k], n = num[k], c = (n - 1) * q, i = n - 1 - Math.floor(c); return c % 1 ? v[i] + (v[i - 1] - v[i]) * (c % 1) : v[i]; }, behind = (k, d) => num[k] > 2 && num[k + 2] > 0 && d - Math.max(part(k, .4), part(k + 2, .2)) > .11;
  const stand = p => { num.fill(0); for (let i = 0; i < M; i++) if (Math.abs(Y[i] - p.y) < .12 && Z[i] < p.v + .15) { const d = X[i] - p.x, k = d < -.2 ? 0 : d > .2 ? 1 : -1; if (k >= 0) { put(k, Z[i]); if (Y[i] > p.y - .03) put(k + 2, Z[i]); } } const l = behind(0, p.v), r = behind(1, p.v); p.one = l || r; p.two = l && r; };
  const count = Array.from({ length: K }, (_, k) => { const d = (k + .5) / K * 2 - 1.05; return bell(d, d > 0 ? .5 : .6); }), all = count.map(() => 0), has = count.map(() => 0); let low = 0;
  for (const p of P) { stand(p); all[p.row] += p.col; low += p.low; } const rows = count.reduce((s, c, k) => s + (all[k] ? c : 0), 0);
  let e = 0, sum = 0, mean = 0, two = 0, one = 0, best = { q: 0 }, small = { q: 0 }; const add = (p, g) => { if (p.two) { has[p.row] += g * p.col; sum += g * p.col; mean += g * p.col * p.v; two += g * p.low; } if (p.one) one += g * p.low; };
  for (const p of P) { // layers a fifth of the depth thick
    add(p, 1); while (P[e].v > p.v + .2) add(P[e++], -1);
    if (p.two) { const at = mean / sum, q = has.reduce((s, h, k) => s + (all[k] ? count[k] * Math.min(1, h / (.25 * all[k])) : 0), 0) / rows * (.5 + .5 * Math.min(1, Math.max(0, at))); if (q > best.q) best = { q, at }; }
    if (two > .006 * low && one > .012 * low) { const q = one * (.3 + p.v); if (q > small.q) small = { q, at: (P[e].v + p.v) / 2 }; }
  }
  const g = a.rho.map(() => 0); for (const p of P) if (p.one) g[p.j] = p.col * count[p.row]; const found = l => settle(a, far + l.at * depth, g); if (best.q > .15) return found(best);
  // nothing large stands. Something small or low (a dog, a child) is the subject if what fills the middle is only a wall
  let here = 0, stands = 0; for (const p of P) if (Math.abs(a.rho[p.j] - back) < .1 * depth) { here += w[p.j]; if (p.two) stands += w[p.j]; } return small.q && stands < .4 * here ? Math.max(back, found(small)) : back;
}
/** Move a depth to the middle of the layer it falls in, so that the pivot sits on something real. */
function settle(a, r, w) {
  const b = .07 * (a.near - a.far) + 1e-9;
  for (let k = 0; k < 8; k++) { let s = 0, t = 0; a.rho.forEach((v, j) => { const g = w[j] * Math.exp(-(((v - r) / b) ** 2) / 2); s += g; t += g * v; }); if (s < 1e-12) break; r = t / s; }
  return Math.min(a.near + b, Math.max(a.far - b, r));
}
function weightedQuantile(v, w, q) {
  const o = v.map((_, i) => i).sort((x, y) => v[x] - v[y]); let t = 0; for (const x of w) t += x; let c = 0; for (const i of o) { c += w[i]; if (c >= q * t) return v[i]; } return v[o[o.length - 1]];
}

const GW = 19;
/**
 * opts: count, strength (share of the frame width between the nearest and the farthest point over the whole
 * swing; null = automatic), at (0..1: which part of the sweep; null = automatic), spot ({x,y} or null),
 * turn (of the shot in its print, only for the automatic subject: all else here is in the shot as it was taken),
 * aspect (w/h or null = as shot), zoom (>= 1), centre ({x,y}), every (use all frames once: photo sets)
 *
 * The output views stand on a straight line in equal steps, all looking the same way, shifted so that the
 * pivot depth stays put: the geometry of a camera with several lenses side by side.
 */
export function plan(a, opts = {}) {
  const p = layOut(a, opts), want = p.strength; if (!a.ok || opts.every) return p;
  // What a turning wrist cuts away is made up for by enlarging, and the swing grows with it: 25 degrees leave 40 % of the width and twice
  // the depth asked for. Use less of the sweep then, until the finished picture has the swing asked for and most of its width
  const left = q => cropFor(q, { aspect: opts.aspect }).hw / Math.min(q.hx, q.hy * (opts.aspect || q.hx / q.hy)); let use = want, share = left(p); if (share > .8) return p;
  for (let k = 0; k < 4; k++) { const next = Math.max(.01, want * share * Math.min(1, share / .75)); if (Math.abs(next - use) < .06 * use) break; use = k ? (use + next) / 2 : next; share = left(layOut(a, { ...opts, count: 4, strength: use })); }
  return layOut(a, { ...opts, strength: use });
}
function layOut(a, opts) {
  if (!a.ok) return planFlat(a, opts);
  const { count = 4, spot = null, aspect = null, zoom = 1 } = opts, { F, w, h, N, ref, C } = a, hx = w / 2 / F, hy = h / 2 / F, toWidth = F / Math.min(w, h);
  const rho0 = pivotDepth(a, spot, opts.turn), depth = Math.max(1e-6, a.near - a.far), usable = [...Array(N).keys()].filter(i => a.cams[i] && a.err[i] < Math.max(4 * a.rms, 5 * a.noise));
  const lo = Math.min(...usable.map(i => a.s[i])), hi = Math.max(...usable.map(i => a.s[i])), full = (hi - lo) * depth * toWidth, want = Math.min(opts.strength ?? .055, full);
  const B = full > 1e-9 ? (hi - lo) * want / full : 0, top = percentile(usable.map(i => a.sharp[i]), .85) + 1e-6, K = Math.max(2, count), step = B / (K - 1), unit = toWidth * depth / .0025, dull = a.sharp.map(s => Math.max(0, 1 - (s / top) ** 4)); // cost unit: a quarter percent of the width
  let best = null, used = want;
  for (let q = 0; q <= 24; q++) { // try windows along the sweep; keep the straightest, sharpest, quickest one
    const c = lo + B / 2 + (hi - lo - B) * (opts.at ?? q / 24), pick = [];
    for (let k = 0; k < K; k++) {
      const target = c - B / 2 + step * k; let bi = usable[0], bc = 1e9;
      for (const i of usable) { const v = Math.abs(a.s[i] - target) * unit * .55 + 1.6 * dull[i] + (pick.length && pick[pick.length - 1].i === i ? .4 : 0); if (v < bc) { bc = v; bi = i; } }
      pick.push({ i: bi, target });
    }
    const line = fitLine(pick.map(p => C[p.i]), a.dir); let jit = 0, spc = 0, blur = 0, t0 = N, t1 = 0;
    pick.forEach((p, k) => { const o = line.off(C[p.i]); jit += o[1] * o[1] + (o[2] * .3) ** 2; spc += (a.s[p.i] - p.target) ** 2; blur += dull[p.i]; t0 = Math.min(t0, p.i); t1 = Math.max(t1, p.i); });
    const cost = Math.sqrt(jit / K) * unit * .8 + Math.sqrt(spc / K) * unit * .3 + 2.5 * blur / K + (t1 - t0) / N + .5 * Math.abs(c - a.s[ref]) / (hi - lo + 1e-9);
    if (!best || cost < best.cost) best = { cost, pick, line, c };
    if (opts.at != null || B >= hi - lo - 1e-12) break;
  }
  if (opts.every) { // a photo set: all of it, in the order of the lenses
    let all = usable.slice().sort((x, y) => a.s[x] - a.s[y]); const mid = (lo + hi) / 2, end = () => a.s[all[all.length - 1]], swing = () => (end() - a.s[all[0]]) * depth * toWidth;
    // photos taken too far apart jump instead of wiggling, and a set has no strength dial: leave out the outer ones until the swing is 15 % of the width at most
    while (all.length > 2 && swing() > .15) all = mid - a.s[all[0]] > end() - mid ? all.slice(1) : all.slice(0, -1);
    used = swing(); best = { pick: all.map(i => ({ i })), line: fitLine(all.map(i => C[i]), a.dir), c: mid };
  }
  const { pick, line } = best, d = line.d, C0 = line.c, w0 = 1 - rho0 * C0[2], n = pick.length, GH = Math.max(3, Math.round(GW * h / w)), M = 1.12, sigma = .085 * Math.min(w, h) / F, limit = .012 / toWidth / depth, cap = .035 / toWidth, views = [];
  // equal steps along the fitted line
  const along = pick.map(p => line.off(C[p.i])[0]); let sk = 0, skk = 0; along.forEach((v, k) => { const u = k - (n - 1) / 2; sk += u * v; skk += u * u; }); const gap = skk ? sk / skk : 0;
  pick.forEach(({ i }, k) => {
    const cam = a.cams[i], ideal = (k - (n - 1) / 2) * gap, e = along[k] + Math.max(-limit, Math.min(limit, ideal - along[k])), V = [C0[0] + e * d[0], C0[1] + e * d[1], C0[2]], res = [];
    const P = invAdd(cam, rho0), H = mul3(P, [w0, 0, rho0 * C0[0], 0, w0, rho0 * C0[1], 0, 0, 1]), sx = rho0 * e * d[0] / w0, sy = rho0 * e * d[1] / w0;
    a.pts.forEach((p, j) => {
      const o = a.obs[i][j]; if (!o || a.trust[j] < .2) return; const z = 1 - a.rho[j] * V[2], x = (p.x - a.rho[j] * V[0]) / z + sx, y = (p.y - a.rho[j] * V[1]) / z + sy, m = apply(H, x, y), rx = o.x - m[0], ry = o.y - m[1];
      if (Math.hypot(rx, ry) < cap) res.push([x, y, rx, ry, a.trust[j] * o.w]);
    });
    views.push({ frame: i, s: e, H, grid: smooth(res, GH, hx * M, hy * M, sigma), gain: a.gain[i], tone: a.tone?.[i] || null, shift: [0, 0] });
  });
  const out = { views, gw: GW, gh: GH, margin: M, hx, hy, F, w, h, rho0, dir: d, base: C0, strength: used, available: full, at: hi - lo - B > 1e-9 ? (best.c - lo - B / 2) / (hi - lo - B) : .5 };
  out.crop = cropFor(out, { aspect, zoom, centre: opts.centre });
  return out;
}

/** What the homography leaves over, spread smoothly over the nodes of the grid (-hx..hx, -hy..hy). rest: [x, y, dx, dy, weight] of every point. */
function smooth(rest, GH, hx, hy, sigma) {
  const n = GW * GH, sw = new Float64Array(n).fill(.12), ex = new Float64Array(n), ey = new Float64Array(n), grid = new Float32Array(2 * n), far = new Float64Array(GW), bell = new Float64Array(GW), k = 1 / (2 * sigma * sigma);
  for (const [px, py, dx, dy, w] of rest) { // a bell around every point: the product of one along x and one along y
    for (let x = 0; x < GW; x++) { const d = px - (x / (GW - 1) * 2 - 1) * hx; far[x] = d * d * k; if (far[x] < 12) bell[x] = Math.exp(-far[x]); }
    for (let y = 0; y < GH; y++) { const d = py - (y / (GH - 1) * 2 - 1) * hy, q = d * d * k; if (q >= 12) continue; const b = w * Math.exp(-q); let x = 0, end = GW; while (x < end && q + far[x] >= 12) x++; while (end > x && q + far[end - 1] >= 12) end--; for (let i = y * GW + x; x < end; x++, i++) { const v = b * bell[x]; sw[i] += v; ex[i] += v * dx; ey[i] += v * dy; } }
  }
  for (let i = 0; i < n; i++) { grid[2 * i] = ex[i] / sw[i]; grid[2 * i + 1] = ey[i] / sw[i]; } return grid;
}

/**
 * When no 3-D solution exists (flat, blurred or unrelated pictures): match the frames as flat pictures, by
 * shift, turn and size around the spot, or leave them as they are.
 */
function planFlat(a, opts) {
  const { count = 4, spot = null, aspect = null, zoom = 1 } = opts, { F, w, h, N, ref, pts, obs } = a, hx = w / 2 / F, hy = h / 2 / F, GH = Math.max(3, Math.round(GW * h / w));
  // hold the neighbourhood of the subject still: a robust similarity (shift, turn, size) per frame, from the points around it
  const c = spot ? { x: (spot.x * 2 - 1) * hx, y: (spot.y * 2 - 1) * hy } : { x: 0, y: 0 }, reach = .7 * Math.min(hx, hy), near = pts.map(p => Math.hypot(p.x - c.x, p.y - c.y) < reach), one = { a: 1, b: 0, tx: 0, ty: 0 };
  const count8 = o => o.reduce((n, x) => n + (x ? 1 : 0), 0) >= 8, sane = m => m && Math.abs(Math.hypot(m.a, m.b) - 1) < .25 && Math.hypot(m.tx, m.ty) < hx ? m : null;
  const fit = obs.map((all, i) => { if (i === ref) return one; if (!all) return null; const part = all.map((o, j) => near[j] ? o : null), use = count8(part) ? part : count8(all) ? all : null; return use && sane(flat(pts, use, .35 / F)); });
  const good = fit.map((m, i) => m ? i : -1).filter(i => i >= 0), pool = good.length >= 2 ? good : [...Array(N).keys()], n = opts.every ? pool.length : Math.min(Math.max(2, count), Math.max(2, pool.length)), views = [];
  for (let k = 0; k < n; k++) {
    const i = pool[Math.round(k * (pool.length - 1) / Math.max(1, n - 1))], m = fit[i] || one;
    views.push({ frame: i, s: 0, H: [m.a, -m.b, m.tx, m.b, m.a, m.ty, 0, 0, 1], grid: new Float32Array(GW * GH * 2), gain: a.gain?.[i] || [1, 1, 1], tone: a.tone?.[i] || null, shift: [0, 0] });
  }
  const out = { views, gw: GW, gh: GH, margin: 1.12, hx, hy, F, w, h, rho0: 1, dir: [1, 0], base: [0, 0, 0], strength: 0, available: 0, at: .5, flat: true };
  out.crop = cropFor(out, { aspect, zoom, centre: opts.centre });
  return out;
}

/** similarity() from points to what one frame saw of them ({ x, y } or null). */
function flat(pts, ob, noise) { const s = pts.map((_, j) => j).filter(j => ob[j]), of = f => Float64Array.from(s, f); return similarity(of(j => pts[j].x), of(j => pts[j].y), of(j => ob[j].x), of(j => ob[j].y), s.length, noise); }

/** One untouched view of a w x h picture, for the live camera and for single pictures. */
export function identityPlan(w, h, opts = {}) {
  return planFlat({ ok: false, w, h, F: FOCAL * Math.max(w, h), N: 1, ref: 0, pts: [], obs: [null] }, { ...opts, every: true });
}

const mul3 = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]; return o; };

/** Straight line through camera centres, kept in the image plane. off() = [along, across, forward]. */
function fitLine(cs, fallback) {
  const n = cs.length, c = [0, 1, 2].map(k => cs.reduce((s, p) => s + p[k], 0) / n); let xx = 0, yy = 0, xy = 0;
  for (const p of cs) { const x = p[0] - c[0], y = p[1] - c[1]; xx += x * x; yy += y * y; xy += x * y; }
  const t = .5 * Math.atan2(2 * xy, xx - yy); let d = xx + yy > 1e-18 ? [Math.cos(t), Math.sin(t)] : fallback.slice();
  if (d[0] * fallback[0] + d[1] * fallback[1] < 0) d = [-d[0], -d[1]];
  if (Math.abs(d[1]) < .05) d = [Math.sign(d[0]), 0]; else if (Math.abs(d[0]) < .05) d = [0, Math.sign(d[1])];
  return { c, d, off: p => { const x = p[0] - c[0], y = p[1] - c[1]; return [x * d[0] + y * d[1], y * d[0] - x * d[1], p[2] - c[2]]; } };
}

/** Which virtual ray stands at a place of the print, -1..1 to the right and down. plan.turn: the shot lies turned in its print, by so many degrees clockwise (0, 90, 180, 270); all else in a plan is as the shot was taken. */
export const rayAt = ({ crop: c, turn = 0 }, a, b) => turn === 90 ? [c.cx + b * c.hw, c.cy - a * c.hh] : turn === 180 ? [c.cx - a * c.hw, c.cy - b * c.hh] : turn === 270 ? [c.cx - b * c.hw, c.cy + a * c.hh] : [c.cx + a * c.hw, c.cy + b * c.hh];
/** A place of a picture (0..1 from its top left) after the picture has been turned. */
export const place = ({ x, y, ...more }, turn = 0) => ({ ...more, ...[{ x, y }, { x: 1 - y, y: x }, { x: 1 - x, y: 1 - y }, { x: y, y: 1 - x }][turn / 90 & 3] });

/** Virtual ray -> source ray for one view (what the shader does too), into m. */
export function mapRay({ hx, hy, margin, gw, gh }, { H, grid: g, shift }, x, y, m = [0, 0]) {
  x += shift[0]; y += shift[1]; const z = H[6] * x + H[7] * y + H[8], gx = Math.min(gw - 1.0001, Math.max(0, (x / (hx * margin) + 1) / 2 * (gw - 1))), gy = Math.min(gh - 1.0001, Math.max(0, (y / (hy * margin) + 1) / 2 * (gh - 1)));
  const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, i = (y0 * gw + x0) * 2, j = i + gw * 2;
  m[0] = (H[0] * x + H[1] * y + H[2]) / z + ((g[i] * (1 - fx) + g[i + 2] * fx) * (1 - fy) + (g[j] * (1 - fx) + g[j + 2] * fx) * fy);
  m[1] = (H[3] * x + H[4] * y + H[5]) / z + ((g[i + 1] * (1 - fx) + g[i + 3] * fx) * (1 - fy) + (g[j + 1] * (1 - fx) + g[j + 3] * fx) * fy); return m;
}

/** Largest rectangle of the wanted shape that every view covers. In rays of the virtual view. centre: where a finger has put it, 0..1 of the picture. wide: it may go wherever every view reaches; without it (edits from before the
 *  30th of December 2026) it stays inside the largest rectangle. full: half the width of the picture, where hx is less. loose: another shape than that of the shot leaves out so much that moving it is worth while. */
export function cropFor(p, { aspect = null, zoom = 1, centre = null } = {}) {
  const A = aspect || p.w / p.h, rows = 80, ex = p.hx * 1.12, ey = p.hy * 1.12, m = 1.5 / p.F, L = new Float64Array(rows), R = new Float64Array(rows), s = [0, 0];
  const Y = r => ((r + .5) / rows * 2 - 1) * ey;
  const span = y => { // what every view covers at this height is one interval, or nothing
    let l = -ex, r = ex; for (const v of p.views) {
      const ok = x => { mapRay(p, v, x, y, s); return Math.abs(s[0]) <= p.hx - m && Math.abs(s[1]) <= p.hy - m; };
      const mid = ok(0) ? 0 : ok(-.4 * p.hx) ? -.4 * p.hx : ok(.4 * p.hx) ? .4 * p.hx : null; if (mid === null) return null;
      if (mid < l && !ok(l) || mid > r && !ok(r)) return null; // what this view has lies wholly beside the rest
      if (!ok(l)) { let a = l, b = mid; for (let k = 0; k < 11; k++) { const t = (a + b) / 2; if (ok(t)) b = t; else a = t; } l = b; }
      if (!ok(r)) { let a = mid, b = r; for (let k = 0; k < 11; k++) { const t = (a + b) / 2; if (ok(t)) a = t; else b = t; } r = a; }
    } return [l, r];
  };
  for (let r = 0; r < rows; r++) [L[r], R[r]] = span(Y(r)) || [ex, -ex];
  const row = y => Math.min(rows - 1, Math.max(0, Math.floor((y / ey + 1) / 2 * rows)));
  const free = (cx, cy, hw) => {
    const hh = hw / A; if (Math.abs(cy) + hh > ey) return false;
    for (let r = row(cy - hh), e = row(cy + hh); r <= e; r++) if (cx - hw < L[r] || cx + hw > R[r]) return false;
    return true;
  };
  let best = { hw: 0, cx: 0, cy: 0, off: 0 };
  for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) {
    const cx = i / 10 * p.hx * .5, cy = j / 10 * p.hy * .5; if (!free(cx, cy, best.hw * .9 + 1e-6)) continue;
    let a = best.hw * .9, b = Math.min(ex, ey * A); for (let k = 0; k < 13; k++) { const t = (a + b) / 2; if (free(cx, cy, t)) a = t; else b = t; }
    const off = Math.hypot(cx, cy) / Math.min(p.hx, p.hy); if (a * (1 - .12 * off) > best.hw * (1 - .12 * best.off)) best = { hw: a, cx, cy, off };
  }
  if (!best.hw) best = { hw: Math.min(p.hx, p.hy * A) * .8, cx: 0, cy: 0 };
  const full = best.hw / zoom, rx = best.hw - full, ry = rx / A, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wantX = centre && (centre.x * 2 - 1) * p.hx, wantY = centre && (centre.y * 2 - 1) * p.hy, other = Math.abs(A / (p.w / p.h) - 1) > .03;
  const crop = (cx, cy, hw, loose) => ({ cx, cy, hw, hh: hw / A, kept: best.hw * best.hw / A / (p.hx * p.hy), loose }), calm = loose => centre ? crop(clamp(wantX, best.cx - rx, best.cx + rx), clamp(wantY, best.cy - ry, best.cy + ry), full, loose) : crop(best.cx, best.cy, full, loose); if (!centre?.wide && !other) return calm(false);

  // For a finger the rows are too coarse: one more or less is 3 % of the size. So between two rows the edges run on straight (what is covered bulges outwards, so that is never too much), and above and below it ends where it really ends
  let first = 0, last = rows - 1, lo = 0, hi = 0; while (first < last && L[first] > R[first]) first++; while (last > first && L[last] > R[last]) last--;
  const end = (r, to) => { let a = Y(r), b = clamp(Y(r + to), -ey, ey), at = [L[r], R[r]]; for (let k = 0; k < 7; k++) { const t = (a + b) / 2, q = span(t); if (q && q[0] <= q[1]) { a = t; at = q; } else b = t; } return [a, ...at]; }, top = end(first, -1), low = end(last, 1);
  const on = (y, a, b, q) => b > a ? clamp((y - a) / (b - a), 0, 1) * q : 0, side = (y, E, k) => { const i = Math.floor((y / ey + 1) / 2 * rows - .5); return i < first ? top[k] + on(y, top[0], Y(first), E[first] - top[k]) : i >= last ? E[last] + on(y, Y(last), low[0], low[k] - E[last]) : E[i] + on(y, Y(i), Y(i + 1), E[i + 1] - E[i]); };
  /** From where to where (lo, hi) may the middle of a crop of this size lie at this height? -> is there any place? */
  const room = (cy, hw) => {
    const t = cy - hw / A, b = cy + hw / A; if (t < top[0] - 1e-9 || b > low[0] + 1e-9) return false; lo = Math.max(side(t, L, 1), side(b, L, 1)); hi = Math.min(side(t, R, 2), side(b, R, 2));
    for (let r = Math.max(first, Math.ceil((t / ey + 1) / 2 * rows - .5)), e = Math.min(last, (b / ey + 1) / 2 * rows - .5); r <= e; r++) { if (L[r] > lo) lo = L[r]; if (R[r] < hi) hi = R[r]; } lo += hw; hi -= hw; return lo <= hi;
  };
  /** The heights at which there is a place for it: from, to. Or null */
  const tall = hw => { const far = b => { if (room(b, hw)) return b; let a = best.cy; for (let k = 0; k < 12; k++) { const t = (a + b) / 2; if (room(t, hw)) a = t; else b = t; } return a; }; return room(best.cy, hw) ? [far(top[0] + hw / A), far(low[0] - hw / A)] : null; };
  /** Where between a and b is f least? f goes down and then up. */
  const least = (f, a, b) => { const g = .618034; let x = b - g * (b - a), y = a + g * (b - a), u = f(x), v = f(y); for (let k = 0; k < 20; k++) if (u <= v) { b = y; y = x; v = u; x = b - g * (b - a); u = f(x); } else { a = x; x = y; u = v; y = a + g * (b - a); v = f(y); } return (a + b) / 2; };
  /** How far it can be moved, across and up and down, in halves of the picture */
  const ways = hw => { const l = tall(hw); if (!l) return null; room(least(cy => room(cy, hw) ? lo : Infinity, ...l), hw); const from = lo; room(least(cy => room(cy, hw) ? -hi : Infinity, ...l), hw); return [(hi - from) / p.hx, (l[1] - l[0]) / p.hy]; };
  // Shots held by hand are turned a little against each other. Then these edges run at a slant, and the largest crop is stuck where it is. So under a finger it may get smaller, by 8 % at most, and only as long as each hundredth wins more
  // than three hundredths of way: not where the picture itself ends. One size for the set and the shape: a new one at every place would jump
  if (!tall(full * .92)) return calm(false); const steep = k => { const a = ways(full * k), b = ways(full * (k + .002)); return !a || !b || a.some((v, i) => v - b[i] > .006); }; let give = .997 /* never quite as wide as what there is: the edges are known to a two-thousandth, and the way must not end at such a grain */; if (steep(.998)) { give = .92; for (let b = .998, k = 0; k < 6; k++) { const t = (give + b) / 2; if (steep(t)) b = t; else give = t; } }
  const loose = other && Math.max(...ways(full * give)) > .1; if (!centre?.wide) return calm(loose);
  // The nearest place to the finger: so one pixel of it is never more than one of the picture
  const x = (centre.x * 2 - 1) * (p.full || p.hx), l = tall(full * give); let hw = full * give, cy = clamp(wantY, ...l); const off = y => room(y, hw) ? Math.max(lo - x, x - hi, 0) ** 2 + (y - wantY) ** 2 : Infinity; if (off(cy) > (cy - wantY) ** 2 + 1e-18) cy = least(off, ...l); room(cy, hw); const cx = clamp(x, lo, hi);
  const fits = w => room(cy, w) && lo <= cx && cx <= hi; if (fits(full)) hw = full; else for (let b = full, k = 0; k < 10; k++) { const t = (hw + b) / 2; if (fits(t)) hw = t; else b = t; } return crop(cx, cy, hw, loose); // as large as it can be there
}

/** The spot the subject sits on when nobody tapped: textured, near the centre, on the pivot layer. 0..1. */
export function subjectSpot(a, rho0) {
  const sr = .06 * (a.near - a.far) + 1e-9, m = Math.min(a.w, a.h) / a.F, wt = a.pts.map((p, j) => (.3 + .7 * a.trust[j]) * Math.exp(-(((a.rho[j] - rho0) / sr) ** 2) / 2 - p.x * p.x / (2 * (.22 * m) ** 2) - p.y * p.y / (2 * (.28 * m) ** 2)));
  let x = weightedMedian(a.pts.map(p => p.x), wt), y = weightedMedian(a.pts.map(p => p.y), wt), best = -1, bx = x, by = y;
  a.pts.forEach((p, j) => { const g = wt[j] * Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2) / (2 * (.1 * m) ** 2)); if (g > best) { best = g; bx = p.x; by = p.y; } }); // a real point of that layer, not a hole between two
  return { x: Math.min(.9, Math.max(.1, bx * a.F / a.w + .5)), y: Math.min(.9, Math.max(.1, by * a.F / a.h + .5)) };
}

/**
 * Lock the subject: measure how far the patch around the pivot still moves between the output views.
 * The part that grows evenly along the line only means that the patch lies a little in front of or behind the
 * pivot depth, so it is taken out in full. What remains is the subject's own movement: taken out when it is
 * more than the measuring noise. grays: the frames given to analyse().
 */
export function lockPivot(a, p, grays, spot) {
  if (p.flat) return { spot: spot || { x: .5, y: .5 }, moved: 0 };
  const c = spot || subjectSpot(a, p.rho0), im = i => ({ g: grays[i].gray, w: grays[i].w, h: grays[i].h }), ref = im(a.ref), F = a.F * ref.w / a.w, w0 = 1 - p.rho0 * p.base[2];
  const side = 41, half = (side - 1) / 2, st = Math.max(1, .15 * Math.min(ref.w, ref.h) / side), n = side * side, T = new Float32Array(n), X = new Float32Array(n), Y = new Float32Array(n), W = new Float32Array(n), V = new Float32Array(n);
  const ox = (c.x - .5) * ref.w / F, oy = (c.y - .5) * ref.h / F, at = (I, rx, ry) => sample(I, rx * F + I.w / 2 - .5, ry * F + I.h / 2 - .5);
  const vx = (ox - p.rho0 * p.base[0]) / w0, vy = (oy - p.rho0 * p.base[1]) / w0, e = st / F, ev = e / w0; // the same spot as the middle of the line sees it
  let sw = 0, mean = 0;
  for (let y = -half, i = 0; y <= half; y++) for (let x = -half; x <= half; x++, i++) {
    const rx = ox + x * e, ry = oy + y * e; T[i] = at(ref, rx, ry);
    X[i] = (at(ref, rx + e, ry) - at(ref, rx - e, ry)) / 2; Y[i] = (at(ref, rx, ry + e) - at(ref, rx, ry - e)) / 2;
    W[i] = Math.exp(-(x * x + y * y) / (2 * (half * .5) ** 2)); sw += W[i]; mean += W[i] * T[i];
  }
  mean /= sw; let xx = 1e-3, yy = 1e-3, xy = 0, tt = 0;
  for (let i = 0; i < n; i++) { T[i] -= mean; xx += W[i] * X[i] * X[i]; yy += W[i] * Y[i] * Y[i]; xy += W[i] * X[i] * Y[i]; tt += W[i] * T[i] * T[i]; }
  const det = xx * yy - xy * xy, limit = .03 * Math.min(p.hx, p.hy) * 2, found = [], s = [0, 0];
  if (det < 1e-2 * xx * yy || tt / sw < 4) return { spot: c, moved: 0 };
  for (const v of p.views) {
    const I = im(v.frame); let dx = 0, dy = 0, z = 0;
    for (let it = 0; it < 14; it++) {
      let m = 0; v.shift = [dx, dy];
      for (let y = -half, i = 0; y <= half; y++) for (let x = -half; x <= half; x++, i++) { mapRay(p, v, vx + x * ev, vy + y * ev, s); V[i] = at(I, s[0], s[1]); m += W[i] * V[i]; }
      m /= sw; let vv = 1e-6, cr = 0; for (let i = 0; i < n; i++) { V[i] -= m; vv += W[i] * V[i] * V[i]; cr += W[i] * V[i] * T[i]; }
      z = cr / Math.sqrt(vv * tt); const g = Math.sqrt(tt / vv); let ex = 0, ey = 0;
      for (let i = 0; i < n; i++) { const d = W[i] * (V[i] * g - T[i]); ex += d * X[i]; ey += d * Y[i]; }
      const ux = -(yy * ex - xy * ey) / det * ev, uy = -(xx * ey - xy * ex) / det * ev; dx += ux; dy += uy;
      if (Math.hypot(dx, dy) > limit) { z = 0; break; } if (Math.hypot(ux, uy) * F < .01) break;
    }
    v.shift = [0, 0]; found.push(z > .6 ? { v, dx, dy } : null);
  }
  const hit = found.filter(Boolean); if (hit.length < 2) return { spot: c, moved: 0 };
  // straight line through the shifts, along the direction of travel
  const [d0, d1] = p.dir; let me = 0, ma = 0, mb = 0; for (const q of hit) { q.a = q.dx * d0 + q.dy * d1; q.b = q.dy * d0 - q.dx * d1; me += q.v.s; ma += q.a; mb += q.b; } me /= hit.length; ma /= hit.length; mb /= hit.length;
  let see = 1e-12, sea = 0; for (const q of hit) { see += (q.v.s - me) ** 2; sea += (q.v.s - me) * (q.a - ma); } const k = sea / see;
  let worst = 0; for (const q of hit) { q.ra = q.a - ma - k * (q.v.s - me); q.rb = q.b - mb; worst = Math.max(worst, Math.hypot(q.ra, q.rb) * F / Math.min(ref.w, ref.h)); }
  const g = Math.min(1, Math.max(0, (worst - .0011) / .0011)), mid = p.views.reduce((s, v) => s + v.s, 0) / p.views.length;
  for (const v of p.views) { const q = hit.find(q => q.v === v), A = k * (v.s - mid) + (q ? q.ra * g : 0), B = q ? q.rb * g : 0; v.shift = [A * d0 - B * d1, A * d1 + B * d0]; }
  return { spot: c, moved: worst * g, turn: k };
}
