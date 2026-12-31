// Photo sets: a handful of frames far apart, in any order, each with its own exposure; and pictures that do not belong together.
import { load, evaluate } from './engine.mjs'; import { reduce, analyse, plan, lockPivot, cropFor } from '../site/js/engine/align.js';
const px = v => +(v).toFixed(2);
for (const [name, set] of [['A', [18, 12, 24, 6]], ['A', [9, 13, 17, 21]], ['A', [0, 12, 23, 35]], ['B', [2, 10, 20, 30]], ['B', [14, 22]], ['C', [0, 3, 6, 9]]]) {
  let d; try { d = load(name); } catch { continue; } if (set.some(i => !d.frames[i])) { console.log(name, 'not rendered yet'); continue; }
  const { gt, frames, W, H } = d, small = set.map(i => reduce(frames[i], W, H)), t = performance.now(), a = analyse(small, { kind: 'photos' }), ms = performance.now() - t;
  const p = plan(a, { every: true }), l = lockPivot(a, p, small); p.crop = cropFor(p, {});
  const sub = { ...gt, frames: set.map(i => gt.frames[i]) }, e = a.ok ? evaluate(sub, a, p) : null;
  console.log(name, set.join(','), 'ok', a.ok, a.why, 'pts', a.pts.length, 'order', p.views.map(v => set[v.frame]).join(','), 'available', px(p.available), 'crop', px(p.crop.kept), 'moved', px(l.moved * 1080), ms.toFixed(0) + 'ms', e && `perp ${px(e.perpMed)}/${px(e.perp95)} along ${px(e.alongMed)}/${px(e.along95)}`);
}
// two unrelated pictures, a blank one, a pair of identical ones
const { frames, W, H } = load('A'), B = load('B'), blank = new Uint8ClampedArray(W * H * 4).fill(90);
const flip = f => { const o = new Uint8ClampedArray(f.length); for (let i = 0; i < W * H; i++) for (let c = 0; c < 4; c++) o[i * 4 + c] = f[(W * H - 1 - i) * 4 + c]; return o; };
for (const [n, fs] of [['unrelated', [frames[10], flip(B.frames[3])]], ['blank', [blank, blank, blank]], ['blank+picture', [frames[0], blank]], ['identical', [frames[5], frames[5], frames[5]]], ['single', [frames[5]]]]) {
  const small = fs.map(f => reduce(f, W, H)), a = analyse(small, { kind: 'photos' }), p = plan(a, { every: true }); lockPivot(a, p, small);
  console.log(n, 'ok', a.ok, a.why, 'flat', !!p.flat, 'views', p.views.map(v => v.frame).join(','), 'available', px(p.available), 'crop', px(p.crop.kept), 'finite', p.views.every(v => v.H.every(isFinite) && v.grid.every(isFinite)));
}
// one photo that does not belong, at every place of a set of three to five: the others make the picture, it stays out
let wrong = 0; const good = [6, 11, 16, 21], turned = (() => { const o = new Uint8ClampedArray(W * H * 4), a = 15 * Math.PI / 180, f = frames[14]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x - W / 2, v = y - H / 2, s = Math.round(W / 2 + .9 * (u * Math.cos(a) + v * Math.sin(a))), r = Math.round(H / 2 + .9 * (v * Math.cos(a) - u * Math.sin(a))), i = (y * W + x) * 4, k = (Math.min(H - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, s))) * 4; for (let c = 0; c < 4; c++) o[i + c] = f[k + c]; } return o; })();
for (const [n, odd] of [['another picture', flip(B.frames[3])], ['turned by 15 degrees', turned], ['blank', blank]]) for (let N = 3; N <= 5; N++) for (let at = 0; at < N; at++) {
  const set = good.slice(0, N - 1).map(i => frames[i]); set.splice(at, 0, odd); const a = analyse(set.map(f => reduce(f, W, H)), { kind: 'photos' }), ok = a.ok && !a.cams[at] && a.cams.filter(Boolean).length === N - 1; if (!ok) { wrong++; console.log('  not right:', n, 'at', at, 'of', N, 'ok', a.ok, a.cams?.map(c => c ? 1 : 0).join('')); }
}
console.log('one odd photo among good ones:', wrong ? wrong + ' of 36 not right' : 'left out in all 36');
