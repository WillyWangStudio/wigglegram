// From frames to a wigglegram: analyse() finds the camera path and the depth of the scene once, in the worker;
// plan.js then answers every change of the sliders in a few milliseconds.
import { percentile } from './image.js';
import { mem, room, giveBack } from './kernels.js';
import { Tracks } from './track.js';
import { Motion } from './solve.js';
import { FOCAL } from './plan.js';
export * from './plan.js';

const LENSES = [.45, FOCAL, 1.5, 2.3]; // focal length over the long side: a video may come from the .5x, 1x, 2x or 3x lens
const FAR_OFF = 1.5; // a lens whose sketch fits so much worse than the best one is given up
const SAME = .5; // photos of different scenes find a few points in each other too, now and then almost half of them. Of one scene, even with steps far too wide, it is more

/** Reduce an RGBA image to what the analysis keeps: 8-bit grey, and colour at a quarter of the size. */
export function reduce(px, w, h) {
  const n = w * h, rw = w >> 2, rh = h >> 2, m = 3 * rw * rh, at = room(4 * n), gray = room(n), rgb = room(m); mem.U8.set(px, at); mem.loops.reduce(at, w, h, gray, rgb); giveBack(at);
  return { gray: mem.U8.slice(gray, gray + n), w, h, rgb: mem.U8.slice(rgb, rgb + m), rw, rh, rs: 4 };
}

/**
 * frames: output of reduce(), in time order. kind: 'video' (neighbours are close) or 'photos'. ahead: Tracks that were begun while the frames still came in.
 * Returns plain data (structured-cloneable, storable).
 */
export function analyse(frames, { kind = 'video', onProgress, ahead } = {}) {
  const N = frames.length, video = kind === 'video'; let done = 0;
  const attempt = ref => {
    const t = ahead?.alive && ahead.frames === frames && ahead.N === N && ahead.ref === ref ? ahead : new Tracks(frames, ref, video); while (t.step()) onProgress?.(Math.min(.98, ++done / (N * 2.2)));
    const seenIn = n => { const seen = new Int32Array(t.n); t.weight.forEach((w, k) => { if (w) seen[k % t.n]++; }); return [...seen.keys()].filter(j => seen[j] >= Math.max(2, 1 + (n - 1) / 3)); }; let sel = seenIn(N); // points that were seen in at least a third of the other views
    if (!video) { // a photo that shows something else, or is turned or much nearer, is left out before it bends the others
      const odd = [...frames.keys()].filter(i => i !== ref && sel.filter(j => t.weight[i * t.n + j]).length <= SAME * t.n); for (const i of odd) t.weight.fill(0, i * t.n, (i + 1) * t.n);
      if (odd.length > N - 2) return failed(t, sel, video, 'match'); if (odd.length) sel = seenIn(N - odd.length);
    }
    if (N < 2 || sel.length < 12) return failed(t, sel, video, 'texture'); const m = new Motion(t, sel, ref, !video); if (!m.ok) return failed(t, sel, video, 'match');
    // a video does not say how long its lens was: solve for each lens and keep what fits best (a wrong guess can turn the scene inside out). A sketch already shows which lenses are far off
    const score = s => s.fit * (s.focal === FOCAL ? .97 : 1), best = v => v.reduce((a, b) => score(b) < score(a) ? b : a), tries = (video ? LENSES : [FOCAL]).map(f => m.sketch(f)), least = score(best(tries));
    const s = best(tries.filter(s => score(s) < FAR_OFF * least).map(s => m.solve(s))); return finish(base(t, sel, s.focal), m.rate(s));
  };
  // reference: the sharpest frame around the middle of the clip, then around the middle of the path. Of photos the one in the middle may be the odd one: what most of the others fit to
  const ref = N >> 1, kept = a => a.ok ? a.cams.filter(Boolean).length : 0; let a = attempt(ref); if (!video && N > 2) for (const r of [ref - 1, ref + 1]) if (r < N && kept(a) < N) { const b = attempt(r); if (kept(b) > kept(a)) a = b; }
  if (a.ok && N > 2) {
    const path = video ? a.s : a.s.filter(isFinite), lo = Math.min(...path), hi = Math.max(...path), mid = (lo + hi) / 2, off = i => Math.abs(a.s[i] - mid) / (hi - lo + 1e-9);
    if (off(a.ref) > .22 || a.sharp[a.ref] < .8 * percentile(a.sharp, .8)) {
      const top = percentile(a.sharp, .9) + 1e-6; let best = a.ref, bc = 1e9; a.sharp.forEach((s, i) => { const c = off(i) + .35 * Math.max(0, 1 - s / top); if (c < bc) { bc = c; best = i; } });
      if (best !== a.ref) { const b = attempt(best); if (video ? b.ok : kept(b) >= kept(a)) a = b; }
    }
  }
  onProgress?.(1);
  return a;
}
/** What is known before anything is solved. sel: the points of t that are used; places in rays. */
function base(t, sel, focal) {
  const { w, h, N, n, ref } = t, F = focal * Math.max(w, h), x = v => (v + .5 - w / 2) / F, y = v => (v + .5 - h / 2) / F;
  const obs = Array.from({ length: N }, (_, i) => sel.map(j => { const k = i * n + j; return t.weight[k] ? { x: x(t.x[k]), y: y(t.y[k]), w: t.weight[k] } : null; }));
  return { w, h, N, ref, F, focal, pts: sel.map(j => ({ x: x(t.px[j]), y: y(t.py[j]) })), obs, sharp: Array.from(t.sharp), gain: t.gain, tone: t.tone, corners: n };
}
const failed = (t, sel, video, why) => ({ ...base(t, sel, video ? LENSES[0] : FOCAL), ok: false, why });

/** The analysis from a solution (Motion.rate): where the cameras stood, and how far apart things are. */
function finish(base, { cams, rho, trust, rms, err, noise }) {
  const C = cams.map(c => c && [0, 1, 2].map(k => -(c.R[k] * c.t[0] + c.R[k + 3] * c.t[1] + c.R[k + 6] * c.t[2])));
  // main direction of travel, in the image plane
  const good = [...cams.keys()].filter(i => cams[i]); let sxx = 0, syy = 0, sxy = 0, mx = 0, my = 0;
  good.forEach(i => { mx += C[i][0]; my += C[i][1]; }); mx /= good.length; my /= good.length;
  good.forEach(i => { const x = C[i][0] - mx, y = C[i][1] - my; sxx += x * x; syy += y * y; sxy += x * y; });
  const ang = .5 * Math.atan2(2 * sxy, sxx - syy); let d = [Math.cos(ang), Math.sin(ang)];
  if (Math.abs(d[0]) >= Math.abs(d[1]) ? d[0] < 0 : d[1] < 0) d = [-d[0], -d[1]];
  if (Math.abs(d[1]) < .06) d = [Math.sign(d[0]) || 1, 0]; else if (Math.abs(d[0]) < .06) d = [0, 1];
  const s = cams.map((c, i) => c ? C[i][0] * d[0] + C[i][1] * d[1] : NaN), live = rho.filter((_, j) => trust[j] > .25), lo = percentile(live, .04), hi = percentile(live, .96);
  const range = Math.max(...s.filter(isFinite)) - Math.min(...s.filter(isFinite)), parallax = range * (hi - lo); // rays, nearest against farthest
  const inliers = trust.filter(t => t > .5).length / trust.length;
  const ok = live.length >= 12 && isFinite(parallax);
  return { ...base, ok, why: ok ? '' : 'match', cams, C, rho, trust, s, dir: d, near: hi, far: lo, parallax, rms, inliers, err, noise };
}
