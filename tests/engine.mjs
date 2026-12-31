// Measures the alignment engine against rendered sweeps with known geometry.
// usage: node tests/engine.mjs A [count] [strength]
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { reduce, analyse, plan, mapRay, lockPivot, cropFor } from '../site/js/engine/align.js';
const dirs = process.env.SEQ || '/tmp/huangpian/scene';
export const rendered = fs.existsSync(path.join(dirs, 'seq_A/gt.json')); // research/scene makes them
export function load(name) {
  if (!rendered && name === 'A') { const W = 360, H = 480, all = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(process.env.SCRATCH || '/tmp/huangpian', 'pics/clip.mp4'), '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 2 ** 31 - 1 }), one = W * H * 4; return { W, H, gt: null, frames: Array.from({ length: all.length / one | 0 }, (_, i) => new Uint8ClampedArray(all.buffer, all.byteOffset + i * one, one)) }; }
  const dir = path.join(dirs, 'seq_' + name), gt = JSON.parse(fs.readFileSync(path.join(dir, 'gt.json'))), { W, H, N } = gt;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(dir, '%03d.png'), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 2 ** 31 - 1 });
  const n = raw.length / (W * H * 4), frames = [];
  for (let i = 0; i < Math.min(n, N); i++) {
    const px = Uint8ClampedArray.from(raw.subarray(i * W * H * 4, (i + 1) * W * H * 4)), g = gt.frames[i].gain, wb = gt.frames[i].wb;
    for (let k = 0; k < px.length; k += 4) { px[k] = px[k] * g * wb; px[k + 1] *= g; px[k + 2] = px[k + 2] * g / wb; } // exposure and white-balance drift
    frames.push(px);
  }
  return { gt, frames, W, H };
}
export function evaluate(gt, a, p) { // where does each true 3-D point land in every output view?
  const F = p.F, W = gt.W, H = gt.H, px = 1080 / W * F, tracks = [];
  gt.pts.forEach((pt, j) => {
    const line = [];
    for (const v of p.views) {
      const uv = gt.frames[v.frame].uv[j]; if (!uv || !uv[2] || uv[0] < 4 || uv[1] < 4 || uv[0] > W - 4 || uv[1] > H - 4) return;
      const tx = (uv[0] - W / 2) / F, ty = (uv[1] - H / 2) / F; let x = tx, y = ty;
      for (let k = 0; k < 12; k++) { const m = mapRay(p, v, x, y); x += tx - m[0]; y += ty - m[1]; }
      line.push([x * px, y * px]);
    }
    const c = p.crop, x0 = line[0][0] / px, y0 = line[0][1] / px; if (Math.abs(x0 - c.cx) > c.hw || Math.abs(y0 - c.cy) > c.hh) return;
    tracks.push({ line, ob: pt.ob, u: pt.u / W, v: pt.v / H, z: pt.p[1] });
  });
  const d = p.dir, K = p.views.length, perp = [], along = [], byOb = {}, spans = [];
  for (const t of tracks) {
    const A = t.line.map(q => q[0] * d[0] + q[1] * d[1]), B = t.line.map(q => -q[0] * d[1] + q[1] * d[0]), mb = B.reduce((s, v) => s + v, 0) / K, ma = A.reduce((s, v) => s + v, 0) / K;
    let sk = 0, skk = 0; for (let k = 0; k < K; k++) { const u = k - (K - 1) / 2; sk += u * (A[k] - ma); skk += u * u; } const slope = sk / skk;
    perp.push(Math.sqrt(B.reduce((s, v) => s + (v - mb) ** 2, 0) / K)); along.push(Math.sqrt(A.reduce((s, v, k) => s + (v - ma - slope * (k - (K - 1) / 2)) ** 2, 0) / K));
    t.span = slope * (K - 1); spans.push(t.span); (byOb[t.ob] ||= []).push(t.span);
  }
  const q = (a, p) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
  return { points: tracks.length, perpMed: q(perp, .5), perp95: q(perp, .95), alongMed: q(along, .5), along95: q(along, .95), spanLo: q(spans, .03), spanHi: q(spans, .97), byOb: Object.fromEntries(Object.entries(byOb).map(([k, v]) => [k, +q(v, .5).toFixed(1)])) };
}
if (process.argv[1].endsWith('engine.mjs')) {
  const name = process.argv[2] || 'A', count = +(process.argv[3] || 4), strength = process.argv[4] ? +process.argv[4] : undefined;
  const { gt, frames, W, H } = load(name); let t = performance.now();
  const small = frames.map(f => reduce(f, W, H)); const t1 = performance.now(); const a = analyse(small, { kind: 'video' }); const t2 = performance.now();
  console.log(name, 'frames', frames.length, 'reduce', (t1 - t).toFixed(0) + 'ms', 'analyse', (t2 - t1).toFixed(0) + 'ms', 'ok', a.ok, a.why, 'ref', a.ref, 'pts', a.pts.length, 'rms px@1080', (a.rms * a.F * 1080 / W).toFixed(3), 'inliers', a.inliers?.toFixed(2), 'dir', a.dir?.map(v => v.toFixed(2)).join(','));
  if (!a.ok) process.exit(1);
  // camera path against the truth (up to scale)
  const C = gt.frames.slice(0, frames.length).map(f => [f.cam[0][3], f.cam[2][3]]), r = C[a.ref], tx = C.map(c => c[0] - r[0]); let sab = 0, saa = 0; a.s.forEach((s, i) => { sab += s * tx[i]; saa += s * s; }); const k = sab / saa;
  console.log('path error mm (rms)', (Math.sqrt(a.s.reduce((e, s, i) => e + (s * k - tx[i]) ** 2, 0) / a.s.length) * 1000).toFixed(2), 'of', ((Math.max(...tx) - Math.min(...tx)) * 1000).toFixed(0));
  console.log('gain err', a.gain.map((g, i) => { const e = gt.frames[i].gain / gt.frames[a.ref].gain; return Math.abs(g[1] ** (1 / 2.2) * e - 1); }).sort((x, y) => y - x)[2].toFixed(3), 'sharp', a.sharp.map(v => v.toFixed(2)).slice(0, 8).join(' '));
  t = performance.now(); const p = plan(a, { count, strength }); const t3 = performance.now();
  if (process.env.NOLOCK !== '1') { const l = lockPivot(a, p, small); p.crop = cropFor(p, {}); console.log('lock', (performance.now() - t3).toFixed(1) + 'ms', 'spot', l.spot.x.toFixed(2), l.spot.y.toFixed(2), 'moved px', (l.moved * 1080).toFixed(2)); }
  console.log('plan', (t3 - t).toFixed(1) + 'ms', 'frames', p.views.map(v => v.frame).join(','), 'strength', p.strength.toFixed(3), 'available', p.available.toFixed(3), 'crop keeps', (p.crop.kept * 100).toFixed(0) + '%');
  console.log(JSON.stringify(evaluate(gt, a, p), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v));
}
