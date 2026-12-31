// While the phone's camera is open nothing is painted behind it, however fast the shutter was tapped; and whoever comes back without a photo finds the picture where it was. node tests/behind.mjs <photo,photo,photo,photo>
import { visit, wait } from './visit.mjs';
const pics = process.argv[2].split(','), only = process.argv[3]; let bad = 0;
const part = async (name, o, f) => { if (only && !new RegExp(only).test(name)) return; console.log('\n' + name); const p = await visit({ ...o, before: COUNT }); try { await f(p); } catch (e) { p.ok('it runs', false, e.message.split('\n')[0]); } const odd = p.errors.filter(e => !/404/.test(e)); p.ok('no errors', !odd.length, odd.slice(0, 2).join(' | ')); bad += await p.end(); };
const COUNT = `{ const W = window.Worker, all = window.__workers = []; window.Worker = class extends W { constructor(u, o) { super(u, o); this.about = { file: String(u).split('/').slice(-2).join('/').split('?')[0], job: '', alive: true, big: false, views: 0 }; all.push(this.about); } postMessage(m, t) { if (m?.op) { this.about.job ||= m.op; if (['numbers', 'photo', 'rehearse'].includes(m.op)) this.about.big = true; if (m.op === 'view') this.about.views++; } super.postMessage(m, t); } terminate() { this.about.alive = false; super.terminate(); } }; }`;
/** big: workers of 單張 that hold memory, views: painted so far, screen: which one, at: in which of them the picture is, shows: what it is, n: its views */
const see = p => p.f.evaluate(() => { const s = window.__app.stage, d = window.__workers.filter(w => w.file === 'depth/worker.js'); return { big: d.filter(w => w.alive && w.big).length, views: d.reduce((n, w) => n + w.views, 0), screen: document.querySelector('.edit') ? 'table' : 'finder', at: s.el.isConnected ? s.el.closest('.screen').classList.contains('edit') ? 'table' : 'finder' : 'nowhere', shows: s.work ? s.work.sample ? 'example' : s.work.kind : '', n: s.plan?.views.length || 0, moves: !!s.player.on }; });

await part('a later visit, the shutter at once; the last photo arrives from the account behind the open camera', { settings: { mode: 'one' }, delay: 200 }, async p => {
  await p.start(1500); await (await p.camera()).setFiles(pics[0]); await p.moves(); await p.until(() => p.works()[0]?.thumb); await wait(6000); await p.wipe();
  await p.context.route('**/_blob/*', async r => { const f = p.m.files.get(r.request().url().split('/').pop()); if (f) await wait(2500); return r.fulfill({ status: f ? 200 : 404, contentType: f?.type || 'text/plain', body: f?.data || 'no' }); });
  await p.start(300); const c = await p.camera(); let most = 0, views = 0; for (let i = 0; i < 40; i++) { const v = await see(p); if (i > 6) most = Math.max(most, v.big); views = v.views; await wait(200); } const v = await see(p); p.ok('nothing of it is painted while the camera is open', views === 0 && most === 0, { most, ...v });
  await p.closed(); await p.f.waitForFunction(() => window.__app.stage.plan?.views.length > 1, null, { timeout: 20000 }).catch(() => {}); await wait(500); const w = await see(p); p.ok('closed without a photo: the last work is in the finder and moves', w.screen === 'finder' && w.at === 'finder' && w.shows === 'single' && w.n > 1 && w.moves, w);
  const d = await p.camera(); await wait(800); await d.setFiles(pics[1]); await p.moves(); p.ok('the next photo works', (await see(p)).shows === 'single'); void c;
});

await part('再拍 on the light table, the camera is closed without a photo', { settings: { mode: 'one' } }, async p => {
  await p.start(1500); await (await p.camera()).setFiles(pics[0]); await p.moves(); await p.until(() => p.works()[0]?.thumb); await p.camera('.edit .again'); await wait(1500); await p.closed(); await wait(1800); const v = await see(p); p.ok('the picture is on the light table and moves', v.screen === 'table' && v.at === 'table' && v.n > 1 && v.moves, v);
});

await part('the first visit: the example', { settings: { mode: 'one', 'seen.one': 0 } }, async p => {
  await p.start(100); await p.camera(); await wait(3500); const a = await see(p); await p.closed(); await wait(2500); const v = await see(p); p.ok('closed without a photo: the example moves in the finder', v.at === 'finder' && v.shows === 'example' && v.n > 1 && v.moves, { open: a.shows, ...v });
  await p.camera(); await wait(500); await p.f.evaluate(() => document.querySelector('.shoot .film[data-id=vivid]')?.click()); await wait(1500); await p.closed(); await wait(1200); const w = await see(p); p.ok('also when a film was tapped just before', w.n > 1 && w.moves && await p.f.evaluate(() => window.__app.stage.edit.look) === 'vivid', w);
});

await part('多張: one photo in the tray, 單張 in between', { settings: { mode: 'many' } }, async p => {
  const trayed = n => p.f.waitForFunction(n => document.querySelectorAll('.tray .shot').length === n, n, { timeout: 20000 }); await p.start(1500); await (await p.camera()).setFiles(pics[0]); await trayed(1); await wait(700); let v = await see(p); p.ok('after the first photo the finder goes on', v.at === 'finder' && v.n > 1 && v.moves, v); await (await p.camera()).setFiles(pics[1]); await trayed(2); await p.f.waitForFunction(() => window.__app.stage.work?.kind === 'photos', null, { timeout: 30000 }); p.ok('two of them move', true);
  // the engine that has matched them starts afresh for the photo in between
  await p.f.click('.modes button:has-text("單張")'); await wait(300); await (await p.camera()).setFiles(pics[3]); await p.moves(); p.ok('one photo in between', (await see(p)).shows === 'single'); await p.back(); await p.f.click('.modes button:has-text("多張")'); await trayed(2); await (await p.camera()).setFiles(pics[2]); await trayed(3); await p.f.waitForFunction(() => window.__app.stage.work?.frames?.length === 3, null, { timeout: 40000 }); await wait(500);
  await p.f.click('.tray .btn'); await p.moves(); v = await p.f.evaluate(() => { const s = window.__app.stage; return { n: s.work.frames.length, all: s.work.analysis.N, fit: s.work.analysis.cams.filter(Boolean).length, views: s.plan.views.length, held: s.plan.moved !== undefined }; }); p.ok('then the set of three is whole', v.n === 3 && v.all === 3 && v.fit === 3 && v.views === 3 && v.held, v);
});
console.log(bad ? `\n${bad} BAD` : '\nall good'); process.exit(bad ? 1 : 0);
