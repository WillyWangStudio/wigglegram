// Acceptance for the alignment: every sweep, several counts and strengths, limits in px at 1080 px width.
import { load, evaluate } from './engine.mjs'; import { reduce, analyse, plan, lockPivot, cropFor } from '../site/js/engine/align.js';
let bad = 0; const name = process.argv[2] || 'A', { gt, frames, W, H } = load(name), small = frames.map(f => reduce(f, W, H)), a = analyse(small);
for (const count of [2, 3, 4, 6, 8, 24]) for (const strength of [.03, .055, .09, .14]) {
  const p = plan(a, { count, strength }), l = lockPivot(a, p, small); p.crop = cropFor(p, {}); const e = evaluate(gt, a, p), fail = !(e.perpMed < .5 && e.perp95 < 2.5 && p.crop.kept > .6);
  if (fail) bad++; console.log(name, String(count).padStart(2), strength.toFixed(3), 'used', p.strength.toFixed(3), `up-down ${e.perpMed.toFixed(2)}/${e.perp95.toFixed(2)}  uneven ${e.alongMed.toFixed(2)}/${e.along95.toFixed(2)}  span ${e.spanLo.toFixed(0)}..${e.spanHi.toFixed(0)}  crop ${(p.crop.kept * 100).toFixed(0)}%  lock ${(l.moved * 1080).toFixed(1)}  frames ${p.views.map(v => v.frame).join(',')}`, fail ? '  <-- over the limit' : '');
}
console.log(name, bad ? bad + ' over the limit' : 'all within the limits');
