// Cases without parallax: a camera that only turned, a flat wall seen from different places. The result must stand still, not jump.
import { load } from './engine.mjs'; import { reduce, analyse, plan, cropFor, mapRay } from '../site/js/engine/align.js';
const { frames, W, H } = load('A'), src = frames[12], F = 1.0 * Math.max(W, H) * .8;
const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]); return o; };
const rot = (yaw, pitch, roll) => { const c = Math.cos, s = Math.sin, Y = [c(yaw), 0, s(yaw), 0, 1, 0, -s(yaw), 0, c(yaw)], X = [1, 0, 0, 0, c(pitch), -s(pitch), 0, s(pitch), c(pitch)], Z = [c(roll), -s(roll), 0, s(roll), c(roll), 0, 0, 0, 1]; return mul(Z, mul(X, Y)); };
function warp(Hm) { // Hm: ray in the new picture -> ray in the source
  const o = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = (x + .5 - W / 2) / F, Y = (y + .5 - H / 2) / F, z = Hm[6] * X + Hm[7] * Y + Hm[8], u = (Hm[0] * X + Hm[1] * Y + Hm[2]) / z * F + W / 2 - .5, v = (Hm[3] * X + Hm[4] * Y + Hm[5]) / z * F + H / 2 - .5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
    for (let c = 0; c < 3; c++) { const g = (a, b) => src[(Math.min(H - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))) * 4 + c]; o[(y * W + x) * 4 + c] = (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; } }
  return o;
}
const cases = {
  turned: Array.from({ length: 12 }, (_, i) => { const t = (i - 5.5) / 11; return rot(t * .16, t * .03, t * .02); }),
  wall: Array.from({ length: 12 }, (_, i) => { const t = (i - 5.5) / 11; return mul(rot(t * .02, 0, 0), [1, 0, t * .12, 0, 1, t * .01, 0, 0, 1 + .02 * t]); }),
  shaky: Array.from({ length: 12 }, (_, i) => rot(.01 * Math.sin(i * 2.1), .008 * Math.cos(i * 1.7), .01 * Math.sin(i))),
};
for (const [name, hs] of Object.entries(cases)) {
  const small = hs.map(h => reduce(warp(h), W, H)), a = analyse(small, { kind: 'video' }), p = plan(a, { count: 4 }); p.crop = cropFor(p, {});
  // where does one point of the scene (a source ray) appear in each view? virtual ray v -> frame ray m -> source ray Hm m: should be the same for all views
  const err = []; for (let gy = -3; gy <= 3; gy++) for (let gx = -2; gx <= 2; gx++) { const x = p.crop.cx + gx / 3 * p.crop.hw, y = p.crop.cy + gy / 4 * p.crop.hh, q = p.views.map(v => { const m = mapRay(p, v, x, y), h = hs[v.frame], k = a.F / F, X = m[0] * a.F * (W / a.w) / F, Y = m[1] * a.F * (W / a.w) / F, z = h[6] * X + h[7] * Y + h[8]; return [(h[0] * X + h[1] * Y + h[2]) / z, (h[3] * X + h[4] * Y + h[5]) / z]; }); const mx = q.reduce((s, v) => s + v[0], 0) / q.length, my = q.reduce((s, v) => s + v[1], 0) / q.length; for (const v of q) err.push(Math.hypot(v[0] - mx, v[1] - my) * F / W * 1080); }
  err.sort((x, y) => x - y); console.log(name, 'ok', a.ok, a.why, 'flat', !!p.flat, 'views', p.views.map(v => v.frame).join(','), 'available', p.available.toFixed(4), 'crop', p.crop.kept?.toFixed(2), 'wobble px@1080 median', err[err.length >> 1].toFixed(2), 'p95', err[err.length * .95 | 0].toFixed(2));
}
