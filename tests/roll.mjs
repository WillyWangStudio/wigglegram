// The roll is opened while a photo is still being developed: the new work appears there, films can be changed on all of them,
// and whoever has opened another work meanwhile keeps it. node tests/roll.mjs [photo]
import path from 'node:path';
import { serve, phone } from './lib.mjs';
const photo = process.argv[2] || path.join(import.meta.dirname, '../../shots/b1.jpg'), base = path.join(import.meta.dirname, '..');
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok ' : 'BAD', what, more); };

// runs in the page
const seed = async () => {
  const { sample } = await import('/site/js/sample.js'), { whole } = await import('/site/js/app.js'), { works } = await import('/site/js/store.js'), s = await sample();
  for (const [i, k] of ['A', 'B', 'C'].entries()) await works.save({ id: 'seed' + k, created: Date.now() - (5 - i) * 60000, kind: 'video', w: s.w, h: s.h, frames: s.frames, analysis: s.analysis, extra: null, edit: whole({ look: 'noon' }) });
};
const look = async () => {
  const { app } = await import('/site/js/app.js'), { works } = await import('/site/js/store.js'), has = q => !!document.querySelector(q), text = q => document.querySelector(q)?.textContent || '';
  const list = await works.list();
  return {
    edit: has('.screen.edit'), roll: has('dialog[open]'), cells: [...document.querySelectorAll('.work .pic')].map(p => !p.querySelector('svg') && p.childElementCount > 0),
    films: list.map(w => w.edit.look), work: app.work?.id || '', stage: app.stage.work?.id || '', inEdit: has('.edit .finder .stage'), inFinder: has('.shoot .finder .stage'), busy: has('.busy'),
    views: app.stage.plan?.views.length || 0, toast: text('.toast.on'), note: text('.note h3')
  };
};

/** go(): the numbers of the network arrive only from then on. refuse: they never do. */
async function visit(name, f, refuse = false) {
  const s = await serve({ base }), { browser, page, errors } = await phone({ height: 740, scale: 1 }); let go; const gate = new Promise(r => { go = r; });
  await page.route('**/dav2s-weights.wasm*', async r => { await gate; if (refuse) return r.fulfill({ status: 404, body: '' }); return r.continue().catch(() => {}); });
  await page.goto(s.url + '/site/#mode-one'); await page.waitForSelector('.shoot .film'); await wait(1500); await page.evaluate(seed); await page.reload(); await page.waitForSelector('.shoot .film'); await wait(1500);
  const see = () => page.evaluate(look);
  const until = async (test, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const v = await see(); if (test(v)) return v; } return see(); };
  const shoot = async () => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.shutter')]); await fc.setFiles(photo); await page.waitForSelector('.busy'); };
  const roll = async () => { await page.click('.deck .side:has-text("底片匣")'); return until(v => v.cells.length >= 3); };
  const all = async () => { await page.click('text=選取'); for (const w of await page.$$('.work')) await w.click(); await page.click('.foot .btn:has-text("換底片")'); await wait(500); };
  const film = id => page.click(`dialog:last-of-type .film[data-id=${id}]`);
  console.log(name); try { await f({ page, go, see, until, shoot, roll, all, film }); } catch (e) { ok('it runs', false, e.message.split('\n')[0]); }
  const odd = errors.filter(e => !(refuse && /404/.test(e))); ok('no errors', !odd.length, odd.slice(0, 2).join(' | ')); await browser.close(); s.close();
}

await visit('the roll is open when the photo gets ready', async ({ page, go, until, shoot, roll, all, film }) => {
  await shoot(); let v = await roll(); ok('three works', v.cells.length === 3); go();
  v = await until(v => v.edit && v.cells.length === 4 && v.cells[0]); ok('the new one appears, with its picture', v.cells.length === 4 && v.cells[0], v.cells.join());
  await all(); await film('vivid'); v = await until(v => /都換成|沒有動/.test(v.toast)); ok('all four get the other film', /^4 張都換成/.test(v.toast) && v.films.length === 4 && v.films.every(f => f === 'vivid'), v.toast + ' ' + v.films);
  await page.click('dialog[open] [aria-label="關閉"]'); v = await until(v => !v.roll); await wait(500); v = await until(v => v.inFinder); ok('and the camera is behind the roll', !v.edit && v.inFinder && v.views > 1);
});

await visit('films are being changed when the photo gets ready', async ({ go, until, shoot, roll, all, film }) => {
  await shoot(); await roll(); await all(); go(); await film('mint'); let v = await until(v => /都換成|沒有動/.test(v.toast)); ok('the three are done first', /^3 張都換成/.test(v.toast), v.toast);
  v = await until(v => v.edit && v.views > 1); ok('then the new one is on the light table', v.edit && v.views > 1 && !v.work.startsWith('seed'), v.work); ok('with its own film', v.films.filter(f => f === 'mint').length === 3, v.films.join());
});

await visit('another work is opened meanwhile', async ({ page, go, see, until, shoot, roll }) => {
  await shoot(); await roll(); await page.click('.work >> nth=1'); let v = await until(v => v.edit && v.views > 1); ok('it is open', v.work === 'seedB' && v.inEdit, v.work); go();
  v = await until(v => /沖好了/.test(v.toast)); ok('the photo is ready, and the page says where it is', /沖好了/.test(v.toast), v.toast); await wait(700); v = await see();
  ok('the other work stays where it is', v.edit && v.work === 'seedB' && v.stage === 'seedB' && v.inEdit && v.views > 1, [v.work, v.stage, v.inEdit, v.views].join()); ok('the new one is in the roll', v.films.length === 4);
});

await visit('the same, and the photo does not work', async ({ page, go, see, until, shoot, roll }) => {
  await shoot(); await roll(); await page.click('.work >> nth=1'); let v = await until(v => v.edit && v.views > 1); go(); await wait(4000); v = await see();
  ok('the other work keeps its picture', v.edit && v.stage === 'seedB' && v.inEdit && v.views > 1, [v.stage, v.inEdit, v.views].join());
  await page.click('.edit [aria-label="回到相機"]'); v = await until(v => !v.edit && v.note); await wait(600); v = await see(); ok('back at the camera there is a word about it, over a picture', /沒有拍成/.test(v.note) && v.inFinder, v.note);
}, true);

await visit('back at the camera before the photo is ready', async ({ page, go, see, until, shoot, roll }) => {
  await shoot(); await roll(); await page.click('.work >> nth=1'); await until(v => v.edit && v.views > 1); await page.click('.edit [aria-label="回到相機"]'); let v = await until(v => !v.edit); await wait(600); v = await see();
  ok('the finder has a picture, and the progress over it', v.inFinder && v.busy, [v.inFinder, v.busy].join()); go(); v = await until(v => v.edit && v.views > 1); ok('then the photo opens', v.edit && !v.work.startsWith('seed') && v.views > 1, v.work);
});
console.log(bad ? bad + ' bad' : 'all good'); process.exit(bad ? 1 : 0);
