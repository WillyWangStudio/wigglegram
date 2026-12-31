// Where does the analysis spend its time?  node --cpu-prof is too coarse to read here; this times the stages.
import { load } from './engine.mjs'; import { reduce, analyse, plan, lockPivot, cropFor } from '../site/js/engine/align.js';
const { frames, W, H } = load(process.argv[2] || 'A'), small = frames.map(f => reduce(f, W, H)), n = +(process.argv[3] || 5), best = [];
for (let k = 0; k < n; k++) { const t = performance.now(), a = analyse(small), t1 = performance.now(), p = plan(a, {}), t2 = performance.now(); lockPivot(a, p, small); const t3 = performance.now(); cropFor(p, {}); best.push([t1 - t, t2 - t1, t3 - t2, performance.now() - t3]); }
console.log('analyse, plan, lock, crop (ms, best of', n + ')', [0, 1, 2, 3].map(i => Math.min(...best.map(b => b[i])).toFixed(1)).join('  '));
