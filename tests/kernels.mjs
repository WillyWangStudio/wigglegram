// The inner loops of the engine exist twice, as WebAssembly and in plain JavaScript (engine/kernels.js): both must say the same, loop by loop with made-up
// numbers and for whole analyses. And a sweep that is followed while its frames still come in must end like one that was there at once: node tests/kernels.mjs
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { load } from './engine.mjs';

/** What one version says: { name: numbers }. */
async function run(plain) {
  if (plain) delete globalThis.WebAssembly; const { mem, begin, room } = await import('../site/js/engine/kernels.js'), { reduce, analyse } = await import('../site/js/engine/align.js'), { Tracks } = await import('../site/js/engine/track.js');
  const out = {}; let seed = 11; const rnd = (a = 0, b = 1) => a + (b - a) * (seed = seed * 16807 % 2147483647) / 2147483647, list = (n, f) => Float64Array.from({ length: n }, (_, i) => f(i));
  for (const [w, h] of [[64, 48], [61, 83], [35, 34], [5, 7]]) { const im = reduce(Uint8ClampedArray.from({ length: w * h * 4 }, () => rnd(0, 256)), w, h); out[`reduce ${w} x ${h}`] = [...im.gray, ...im.rgb]; }
  begin(); const K = mem.loops, put = v => { const at = room(8 * v.length); mem.F64.set(v, at >> 3); return at; }, get = (at, n) => mem.F64.slice(at >> 3, (at >> 3) + n), empty = n => put(new Float64Array(n));
  { // pictures: a smooth one of odd size and the same a little moved
    const w = 101, h = 83, L = [[w, h], [50, 41], [25, 20]], see = (dx, dy) => Uint8Array.from({ length: w * h }, (_, i) => { const x = i % w + dx, y = (i / w | 0) + dy; return 128 + 50 * Math.sin(x * .31) * Math.cos(y * .27) + 40 * Math.sin(x * .13 + y * .17) + 20 * Math.sin(x * y * .01); });
    const lv = room(36), gray = room(w * h), row = room(4 * w + 16); mem.I32.set(L.flatMap(([a, b]) => [room(4 * a * b), a, b]), lv >> 2); const show = g => { mem.U8.set(g, gray); K.pyramid(gray, lv, 3, row); }, level = k => { const at = mem.I32[(lv >> 2) + 3 * k] >> 2; return mem.F32.slice(at, at + L[k][0] * L[k][1]); };
    show(see(0, 0)); out.pyramid = [...level(1), ...level(2)]; const score = room(4 * w * h), rows = room(72 * w), found = room(4 * w * h); mem.F32.fill(0, score >> 2, (score >> 2) + w * h); const c = K.corners(lv, 9, score, rows, found, w * h), at = mem.I32.slice(found >> 2, (found >> 2) + c); out.corners = [...at];
    const n = Math.min(40, c), P = put([...at.slice(0, n)].flatMap(i => [i % w, i / w | 0])), data = room(n * 3 * 2880), facts = room(n * 3 * 88), o = empty(3 * n), e = empty(n); K.templates(lv, 3, n, P, data, facts); out.templates = [...mem.F32.slice(data >> 2, (data >> 2) + n * 3 * 720), ...get(facts, n * 33)];
    show(see(1.3, -.8)); K.follow(lv, 3, 2, 0, n, data, facts, P, o); out.follow = [...get(o, 3 * n)]; K.energy(lv, n, o, e); out.energy = [...get(e, n)];
  }
  { // solving: 5 views of 30 points, some of them not seen, nearly right cameras
    const n = 5, m = 30, D = 6 * n, x = list(m, () => rnd(-.5, .5)), y = list(m, () => rnd(-.6, .6)), rho = list(m, () => rnd(.5, 1.6)), turn = () => rnd(-.02, .02), cams = [], u = [], v = [], w = [];
    for (let i = 0; i < n; i++) { const [a, b, c] = [turn(), turn(), turn()], R = [1, -c, b, c, 1, -a, -b, a, 1], t = [.03 * (i - 2), turn(), turn()]; cams.push(...R, ...t); for (let j = 0; j < m; j++) { const z = R[6] * x[j] + R[7] * y[j] + 1 + t[2] * rho[j]; u.push((x[j] - c * y[j] + b + t[0] * rho[j]) / z + rnd(-.003, .003)); v.push((c * x[j] + y[j] - a + t[1] * rho[j]) / z + rnd(-.003, .003)); w.push(rnd() < .2 ? 0 : rnd(.2, 1)); } }
    const [cs, X, Y, r, U, V, W] = [cams, x, y, rho, u, v, w].map(put), A = empty(36 * n), b = empty(D), E = empty(D * m), C = empty(m), d = empty(m), F = empty((D + 1) * m), G = empty(D * D), g = empty(D), S = empty(D * D), s = empty(D), tmp = empty(2 * n * m), s2 = 2e-5, far = empty(m), o6 = empty(6);
    const block = (at, a, b) => [...get(at, a * b)].filter((_, i) => i % b <= (i / b | 0) % b); out.cost = [K.cost(n, m, cs, X, Y, r, U, V, W, s2, 1e-6)]; for (const gaps of [0, 1]) out['errors, gaps ' + gaps] = [...get(tmp, K.errors(n, m, cs, X, Y, r, U, V, W, gaps, tmp))];
    K.equations(n, m, cs, X, Y, r, U, V, W, s2, 1e-6, A, b, 0, 0, 0); out['equations of the cameras'] = [...block(A, 6 * n, 6), ...get(b, D)]; K.equations(n, m, cs, X, Y, r, U, V, W, s2, 1e-6, A, b, E, C, d); out.equations = [...block(A, 6 * n, 6), ...get(b, D), ...get(E, D * m), ...get(C, m), ...get(d, m)];
    K.schur(D, m, E, C, d, F, G, g); out.schur = [...block(G, D, D), ...get(g, D)]; out['solve one view'] = [K.solve(6, A, b, 0, 0, .1, 1e-10, S, s), ...get(s, 6)]; out.solve = [K.solve(D, A, b, G, g, .1, 1e-10, S, s), ...get(s, D)]; K.depths(D, m, r, E, C, d, s, .1, far); out.depths = [...get(far, m)];
    out['solve what has no solution'] = [K.solve(6, put(list(36, i => i % 7 ? 0 : -1)), b, 0, 0, .1, 1e-10, S, s)]; out.parallax = [K.parallax(m, X, Y, U, V, W, .001, tmp, o6), ...get(o6, 6), K.parallax(m, X, Y, U, V, empty(m), .001, tmp, o6)];
    out.quantile = [1, 2, 3, 10, 31].flatMap(k => [0, .1, .5, .9, 1].map(p => K.quantile(put(list(k, i => i === 4 ? NaN : Math.round(rnd(0, 9)))), k, p))).concat(K.quantile(tmp, 0, .5));
  }
  const { frames, W, H } = load('A'), small = frames.map(f => reduce(f, W, H)), say = a => ({ picks: [a.ok, a.ref, a.focal, a.pts.length, a.corners], cams: a.cams.flatMap(c => c ? [...c.R, ...c.t] : 0), rho: a.rho, trust: a.trust, sharp: a.sharp, gain: a.gain.flat(), tone: a.tone.flat() });
  const add = (name, a) => { for (const [k, v] of Object.entries(say(a))) out[`${name}: ${k}`] = v.map(Number); }; add('sweep', analyse(small)); add('photos', analyse([18, 12, 24, 6].map(i => small[i]), { kind: 'photos' }));
  const come = [], ref = small.length >> 1; let ahead = null; for (const im of small) { come.push(im); if (come[ref]) (ahead ||= new Tracks(come, ref, true, small.length)).step(); } add('sweep, followed while it came in', analyse(come, { ahead })); return out;
}

if (!isMainThread) parentPort.postMessage(await run(workerData.plain));
else {
  const [a, b] = await Promise.all([false, true].map(plain => new Promise((yes, no) => new Worker(new URL(import.meta.url), { workerData: { plain } }).once('message', yes).once('error', no)))); let bad = 0;
  const far = (p, q) => p.length !== q.length ? Infinity : p.reduce((m, v, i) => Object.is(v, q[i]) || v === q[i] ? m : Math.max(m, Math.abs(v - q[i]) / (1 + Math.abs(v)) || Infinity), 0), check = (name, d, limit) => { const ok = d <= limit; if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', name.padEnd(48), d ? d.toExponential(1) : 'the same'); };
  for (const k in a) check(k, far(a[k], b[k]), /^(reduce|corners)|picks/.test(k) ? 0 : /pyramid|templates|follow$|energy/.test(k) ? 2e-5 : / /.test(k) && /:/.test(k) ? 2e-4 : 1e-9);
  for (const [n, o] of [['WebAssembly', a], ['JavaScript', b]]) for (const k in o) if (k.startsWith('sweep: ')) check(`${n}, followed while it came in, ${k.slice(7)}`, far(o[k], o[k.replace('sweep', 'sweep, followed while it came in')]), 0);
  console.log(bad ? bad + ' differ' : 'all the same'); process.exit(bad ? 1 : 0);
}
