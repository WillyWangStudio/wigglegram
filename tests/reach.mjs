// How a finger moves the crop, in numbers: made-up sets of photos held by hand (each one turned a little against the others) and single photos, all shapes, several zooms. No browser.
// - a pixel of the finger moves the picture by a pixel or two, it never leaps
// - wherever the crop is dragged to, no view shows anything but photo: not one row of smeared edge
// - the zoom dial does not leap either
// - it gets to where it could go: a crop that is a fiftieth smaller gets hardly any farther
// - what was saved before the 30th of December 2026 is cut exactly as it was then
// node tests/reach.mjs [sets]     SITE=<folder>: another version of the site
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { plan, cropFor, identityPlan, mapRay } = await import(path.resolve(process.env.SITE || fileURLToPath(new URL('../site', import.meta.url))) + '/js/engine/plan.js'), SETS = +process.argv[2] || 2;
let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok ' : 'BAD', what, more); }, SHAPES = { '3:4': 3 / 4, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '4:3': 4 / 3 }, WIDE = 390, clamp = v => Math.min(1, Math.max(0, v));
const rnd = seed => { let a = seed >>> 0; const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.n = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f()); return f; };
const turnBy = (ax, ay, az) => { const [cx, sx, cy, sy, cz, sz] = [ax, ay, az].flatMap(v => [Math.cos(v), Math.sin(v)]), by = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6])); return by(by([1, 0, 0, 0, cx, -sx, 0, sx, cx], [cy, 0, sy, 0, 1, 0, -sy, 0, cy]), [cz, -sz, 0, sz, cz, 0, 0, 0, 1]); };
/** What analyse() would say about N photos of a room with things near and far, each one a step to the side and turned by some degrees. */
function room(seed, { w = 480, h = 640, N = 4, turn = 1 } = {}) {
  const r = rnd(seed), F = .8 * Math.max(w, h), hx = w / 2 / F, hy = h / 2 / F, ref = N >> 1, pts = [], rho = []; for (let j = 0; j < 300; j++) { pts.push({ x: (r() * 2 - 1) * hx, y: (r() * 2 - 1) * hy }); const k = r(); rho.push(k < .4 ? .25 + .003 * r.n() : k < .75 ? .6 + .05 * r.n() : .85 + .08 * r()); }
  const step = .02 * Math.min(w, h) / F / .75, cams = [], C = []; for (let i = 0; i < N; i++) { const u = i - ref, c = u ? [u * step * (1 + .07 * r.n()), step * .3 * r.n(), step * .3 * r.n()] : [0, 0, 0], R = turnBy(...(u ? [r.n(), r.n(), r.n()] : [0, 0, 0]).map(v => v * turn * Math.PI / 180)); cams.push({ R, t: [0, 1, 2].map(k => -(R[k * 3] * c[0] + R[k * 3 + 1] * c[1] + R[k * 3 + 2] * c[2])) }); C.push(c); }
  const obs = cams.map(({ R, t }) => pts.map((p, j) => { const [X, Y, Z] = [0, 3, 6].map((k, n) => R[k] * p.x + R[k + 1] * p.y + R[k + 2] + t[n] * rho[j]), x = X / Z + r.n() * .2 / F, y = Y / Z + r.n() * .2 / F; return Math.abs(x) < hx && Math.abs(y) < hy ? { x, y, w: 1 } : null; })), all = v => C.map(() => v);
  return { ok: true, why: '', N, ref, w, h, F, pts, rho, trust: rho.map(() => 1), cams, C, s: C.map(c => c[0]), err: all(.2 / F), sharp: all(1), gain: all([1, 1, 1]), tone: null, obs, near: 1, far: .25, rms: .2 / F, noise: .3 / F, dir: [1, 0], parallax: 5, inliers: 1 };
}
/** How many pixels of a picture 1080 wide have no photo, at the edge of any view */
const beyond = (p, c) => { let most = 0; const s = [0, 0]; for (const v of p.views) for (let i = -1; i <= 1; i += .05) for (const [a, b] of [[i, -1], [i, 1], [-1, i], [1, i]]) { mapRay(p, v, c.cx + a * c.hw, c.cy + b * c.hh, s); most = Math.max(most, Math.abs(s[0]) - p.hx, Math.abs(s[1]) - p.hy); } return most * 1080 / (2 * c.hw); };
/** How far the picture moves on the screen from one crop to the next: its corner that moves most, in pixels */
const moved = (a, b, A) => Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([x, y]) => Math.hypot(((a.cx + x * a.hw - b.cx) / b.hw - x) / 2 * WIDE, ((a.cy + y * a.hh - b.cy) / b.hh - y) / 2 * WIDE / A)));
const PLACES = [[.5, 0], [.5, 1], [0, .5], [1, .5], [0, 0], [1, 1], [.2, .3], [.8, .7]], things = []; for (let k = 0; k < SETS; k++) for (const turn of [0, .6, 1.5]) things.push([`a set turned by about ${turn} degrees`, plan(room(60000 + k, { N: 3 + k % 3, turn, ...(k % 2 && { w: 640, h: 480 }) }), { count: 4, every: true, aspect: 1 })]);
for (const [w, h] of [[3024, 4032], [4032, 3024], [1080, 1920]]) for (const edge of [0, .05]) { const p = identityPlan(w, h, {}); things.push(['one photo', { ...p, hx: p.hx * (1 - 2 * edge), full: p.hx }]); }

const sums = new Map(), sum = n => { if (!sums.has(n)) sums.set(n, { drags: 0, leaps: 0, most: 0, over: 0, dial: 0, near: 0, seen: 0 }); return sums.get(n); };
for (const [name, p] of things) for (const A of Object.values(SHAPES)) {
  const o = { aspect: A, zoom: 1, centre: null }, q = sum(name), rest = cropFor(p, o);
  for (const zoom of rest.loose ? [1, 1.6] : [1.6]) for (let d = 0; d < 8; d++) { // the finger, a pixel at a time, as ui/edit.js reads it
    const first = cropFor(p, { ...o, zoom }), wide = p.full || p.hx, c0 = [first.cx / wide / 2 + .5, first.cy / p.hy / 2 + .5], dx = Math.cos(d * Math.PI / 4 + .1), dy = Math.sin(d * Math.PI / 4 + .1); let crop = first, most = 0; q.drags++;
    for (let t = 9; t <= 160; t++) { const c = cropFor(p, { ...o, zoom, centre: { x: clamp(c0[0] - dx * t / WIDE * crop.hw / wide), y: clamp(c0[1] - dy * t / WIDE * A * crop.hh / p.hy), wide: 1 } }); if (t > 9) most = Math.max(most, moved(crop, c, A)); crop = c; } if (most > 5) q.leaps++; q.most = Math.max(q.most, most); q.over = Math.max(q.over, beyond(p, crop));
  }
  for (const [x, y] of PLACES) { let was = null; for (let zoom = 1; zoom < 2.51; zoom += .05) { const c = cropFor(p, { ...o, zoom, centre: { x, y, wide: 1 } }); q.over = Math.max(q.over, beyond(p, c)); q.seen++; if (Math.abs(c.hw / c.hh / A - 1) > 1e-9) q.near++; if (was) q.dial = Math.max(q.dial, Math.hypot((c.cx - was.cx) / c.hw, (c.cy - was.cy) / c.hh / A) / 2 * WIDE - .05 / zoom * WIDE * Math.hypot(1, 1 / A)); was = c; } }
}
{ // sets that are hardly turned, and a shape as wide as what all views have: the way ended in the middle, at the grain to which the edges are known
  let most = 0, n = 0; for (const p of [...[[80296, { N: 4, turn: 0 }], [60595, { N: 4, turn: 0, w: 360 }], [61279, { N: 4, turn: .2, w: 360 }], [60137, { N: 5, turn: .1, w: 360 }]].map(([seed, o]) => plan(room(seed, o), { count: 4, every: true, aspect: 1 })), ...things.map(t => t[1])]) for (const A of [...Object.values(SHAPES), 1.5, 16 / 9]) for (const [x, y] of [[.5, .1], [.5, .9], [.1, .5], [.9, .5], [.2, .2]]) { const [a, b] = [1, 1.02].map(zoom => cropFor(p, { aspect: A, zoom, centre: { x, y, wide: 1 } })); n++; most = Math.max(most, Math.abs(a.cx - b.cx) / p.hx, Math.abs(a.cy - b.cy) / p.hy); }
  ok(`${n} places at the edge: it gets as far as it can`, most < .12, `(at most ${(most * 50).toFixed(1)} % of the picture short)`);
}
for (const [name, q] of sums) { ok(`${name}: ${q.drags} drags, none leaps`, !q.leaps, `(at most ${q.most.toFixed(1)} px for one of the finger${q.leaps ? `, ${q.leaps} leap` : ''})`); ok('  nothing but photo in ' + q.seen + ' crops', q.over < .5 && !q.near, `(${q.over.toFixed(1)} px beyond it)`); ok('  the zoom dial moves it evenly', q.dial < 12, `(${Math.max(0, q.dial).toFixed(1)} px too far at one mark)`); }

/* saved before the 30th of December 2026: cx, cy, hw in thousandths of a ray, as the version of the 25th cut them */
const OLD = [[0,0,447.3129],[0,0,447.3235],[0,0,344.5272],[0,0,436.0517],[0,0,340.2738],[0,0,191.4041],[-162.4116,185.2988,277.9482],[-162.7684,139.3309,278.6617],[-108.2809,192.4994,216.5619],[262.5,-159.375,244.8803],[232.1583,-159.375,193.4653],[130.5865,-159.375,108.8221],[11.4515,-78.4814,354.2353],[11.1002,-35.7748,357.7482],[-27.741,-49.3173,277.4096]], old = []; for (const [k, zoom, centre] of [[0, 1, null], [1, 1.35, null], [2, 1.5, { x: .2, y: .9 }], [3, 2.2, { x: .71, y: .33 }], [4, 1.1, { x: 0, y: 0 }]]) for (const A of [null, 1, 9 / 16]) { const c = plan(room(70000 + k, { N: 3 + k % 3, turn: [0, .5, 1, 2, 3][k], ...(k % 2 && { w: 640, h: 480 }) }), { count: 4, aspect: A, zoom, centre }).crop; old.push([c.cx, c.cy, c.hw].map(v => +(v * 1000).toFixed(4))); }
ok(`${OLD.length} older edits are cut as they were`, old.length === OLD.length && old.every((c, i) => c.every((v, j) => Math.abs(v - OLD[i][j]) < 2e-4)));
console.log(bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0);
