// Works opened one right after the other while the pictures of the first ones are still being read: the last one must stand there with all its views, and move.
// node tests/open.mjs [photo]
import path from 'node:path'; import { serve, phone } from './lib.mjs';
const photo = process.argv[2] || path.join(import.meta.dirname, '../../shots/b1.jpg'), s = await serve({ base: path.join(import.meta.dirname, '..') }), { browser, page, errors } = await phone({ height: 740, scale: 1 }); let bad = 0;
const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok ' : 'BAD', what, more); };
await page.goto(s.url + '/site/#mode-one'); await page.waitForSelector('.shoot .film'); await page.waitForTimeout(1200); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.shutter')]); await fc.setFiles(photo); await page.waitForSelector('.edit', { timeout: 90000 });
const out = await page.evaluate(async () => {
  const { app } = await import('/site/js/app.js'), st = app.stage, res = []; await st.calm(); const w = st.work, e = structuredClone(st.edit), wait = ms => new Promise(r => setTimeout(r, ms)), { flat, sources } = Object.getPrototypeOf(st);
  // held: the openings that were overtaken end just when the newest one brings its views
  for (const held of [false, true]) {
    let go; const gate = new Promise(r => { go = r; }), last = st.turn + 3;
    st.flat = async function (turn) { await flat.call(this, turn); if (held && turn < last) await gate; }; st.sources = async function (...a) { if (a[1] === last) { go(); await wait(80); } return sources.apply(this, a); };
    await Promise.all([st.open(w, e), st.open(w, e), st.open(w, { ...e, motion: { ...e.motion, count: 6 } })]); await st.calm(); await wait(100);
    res.push([held ? 'the first two end while the last one brings its views' : 'one after the other', st.plan.views.length, st.plan.views.every(v => st.renderer.hasSource(v.frame)), st.wait.hidden]);
  }
  delete st.flat; delete st.sources; return res;
});
for (const [name, views, there, hidden] of out) ok(name, views === 6 && there && hidden, JSON.stringify([views, there, hidden]));
ok('no errors', !errors.length, errors.slice(0, 3).join(' | ')); console.log(bad ? bad + ' bad' : 'all good'); await browser.close(); s.close(); process.exit(bad ? 1 : 0);
