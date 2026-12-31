// 柔焦 to the left: does every part of the way change the picture by about the same? A film's own softness once went at the very first step (18 to 47 % of the whole way on four films).
// node tests/soft.mjs <photo> [width]
import { serve, phone } from './lib.mjs'; import path from 'node:path';
const [,, photo, W = '420'] = process.argv, scratch = process.env.SCRATCH || '/tmp/huangpian', s = await serve(), { browser, page, errors } = await phone({ height: 740, scale: 1 }); let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok ' : 'BAD', what, more); };
await page.goto(s.url + '/tests/blank.html');
const rows = await page.evaluate(async ([url, W]) => {
  const at = f => new URL('/site/js/' + f, location.href).href, { FilmRenderer } = await import(at('film/renderer.js')), L = await import(at('film/looks.js')), P = await import(at('engine/plan.js')), b = await createImageBitmap(await (await fetch(url)).blob()), H = Math.round(W * b.height / b.width / 2) * 2, r = new FilmRenderer(document.createElement('canvas')), p = P.identityPlan(b.width, b.height, { aspect: W / H });
  r.setPlan(p); r.setSource(p.views[0].frame, b); r.setLayout({ width: W, height: H, pic: { x: 0, y: 0, w: W, h: H }, paper: '#ffffff', overlay: null });
  const look = (id, soft) => { r.setRecipe(L.resolve(id, { ...L.adjBase(), grain: -1, soft })); return r.read(0).rgba.slice(); }, far = (a, b) => { let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]); return t / a.length * 4 / 3; }, res = [];
  for (const { id } of L.LOOKS) { let last = look(id, 0); const zero = last, first = far(look(id, -.02), zero), steps = []; for (let k = 1; k <= 10; k++) { const q = look(id, -k / 10); steps.push(far(q, last)); last = q; } const all = steps.reduce((a, b) => a + b, 0); res.push([id, first / all, Math.min(...steps) / all, Math.max(...steps) / all, far(last, zero), steps.map(v => v / all)]); }
  return res;
}, ['/scratch/' + path.relative(scratch, path.resolve(photo)), +W]);
const pc = v => (100 * v).toFixed(1).padStart(5) + ' %'; console.log('film     first step   smallest and largest tenth   levels at -100'); for (const [id, first, lo, hi, end, steps] of rows) console.log(id.padEnd(8), pc(first), '   ', pc(lo), pc(hi), '   ', end.toFixed(2), '  each tenth:', steps.map(v => (100 * v).toFixed(0)).join(' '));
ok('no film jumps at the first step (2 of 100)', rows.every(r => r[1] < .06), pc(Math.max(...rows.map(r => r[1])))); ok('no tenth of the way does nearly nothing', rows.every(r => r[2] > .03), pc(Math.min(...rows.map(r => r[2])))); ok('and none does more than its share', rows.every(r => r[3] < .2), pc(Math.max(...rows.map(r => r[3])))); ok('the end can be seen', rows.every(r => r[4] > .5), Math.min(...rows.map(r => r[4])).toFixed(2)); ok('no errors', !errors.length, errors.slice(0, 2).join(' | '));
console.log(bad ? `\n${bad} BAD` : '\nall good'); await browser.close(); s.close(); process.exit(bad ? 1 : 0);
