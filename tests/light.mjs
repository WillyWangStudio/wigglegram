// While the phone's camera is open the page holds none of the big memory of 單張: iOS may stop a page for that, and the photo would be lost with it. Its workers stand by empty,
// so that nothing has to come over the net once the photo is there. node tests/light.mjs [photo]
import path from 'node:path';
import { serve, phone } from './lib.mjs';
const photo = process.argv[2] || path.join(import.meta.dirname, '../../shots/b1.jpg'), wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok ' : 'BAD', what, typeof more === 'string' ? more : JSON.stringify(more)); };
const s = await serve({ base: path.join(import.meta.dirname, '..') }), { browser, page, errors, context } = await phone({ height: 740, scale: 1 });
let asked = []; context.on('request', q => { const u = q.url(); if (!/^(blob|data):/.test(u)) asked.push(u.split('/site/')[1] || u); });
await page.addInitScript(() => { // which workers of depth/worker.js live, what they were made for, and whether they have been given something big
  const W = window.Worker, all = window.__workers = [];
  window.Worker = class extends W {
    constructor(u, o) { super(u, o); this.about = { file: String(u).split('/').slice(-2).join('/'), job: '', alive: true, big: false }; all.push(this.about); }
    postMessage(m, t) { if (m?.op) { this.about.job ||= m.op; if (['numbers', 'photo', 'rehearse'].includes(m.op)) this.about.big = true; } super.postMessage(m, t); }
    terminate() { this.about.alive = false; super.terminate(); }
  };
});
/** net, paint: alive, bigNet, bigPaint: those of them that hold memory */
const count = () => page.evaluate(() => { const d = __workers.filter(w => w.file === 'depth/worker.js'), n = (job, big) => d.filter(w => w.job === job && w.alive && (!big || w.big)).length; return { net: n('net'), paint: n('paint'), bigNet: n('net', true), bigPaint: n('paint', true), ever: d.filter(w => w.big).length }; });
const until = async (test, ms = 30000) => { let v; for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (test(v = await count())) return v; return v; };
const open = async () => { await page.goto('about:blank'); await page.goto(s.url + '/site/#mode-one'); await page.waitForSelector('.shoot .film'); await page.evaluate(async () => { window.__app = (await import('/site/js/app.js')).app; }); };
const press = async () => (await Promise.all([page.waitForEvent('filechooser'), page.click('.shutter')]))[0];
const moves = () => page.waitForFunction(() => { const t = window.__app.stage; return !!document.querySelector('.edit') && t.player.n > 1 && t.wait.hidden && !t.pending; }, null, { timeout: 60000, polling: 50 });
const small = v => v.net === 1 && v.paint >= 1 && !v.bigNet && !v.bigPaint;

await open(); await wait(3000); let v = await count(); ok('the first visit: nothing before the shutter', !v.net && !v.ever, v);
let c = await press(); v = await until(v => v.ever === 2 && small(v)); ok('camera open for the first time: tried once, then two empty ones stand by', v.ever === 2 && small(v), v); await wait(500);
asked = []; await c.setFiles(photo); await moves(); v = await count(); ok('the photo moves; the network has gone, one painter stays', !v.net && v.bigPaint === 1, v); ok('and nothing had to come over the net', !asked.length, asked);
await page.click('.edit .bar .tool'); await page.waitForSelector('.shoot .film'); await wait(1500); v = await count(); ok('back at the camera: the network stands by empty', v.net === 1 && !v.bigNet, v);
c = await press(); await wait(300); v = await count(); ok('camera open again: no big one at all', small(v), v);
await wait(1500); v = await count(); ok('and none comes while it is open', small(v), v); asked = []; await c.setFiles(photo); await moves(); ok('the second photo moves, nothing came over the net', !asked.length, asked);

await open(); v = await until(v => v.ever >= 3 && v.net === 1 && !v.bigNet && v.bigPaint < 2, 30000); ok('a later visit: tried right after the start; only the painter of the photo in the finder is big', v.net === 1 && !v.bigNet && v.bigPaint < 2, v);
c = await press(); await wait(300); v = await count(); ok('which goes at the shutter', small(v), v); await page.clock.install(); await c.setFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('this is no picture') }); await page.waitForSelector('.note h3'); v = await count(); console.log('    a file that is no picture', JSON.stringify(v), await page.textContent('.note h3'));
for (let i = 0; i < 4; i++) { await page.clock.runFor(31e3); await wait(300); } v = await count(); ok('its workers go by themselves', !v.bigNet && !v.bigPaint, v);
ok('no errors', !errors.length, errors); await browser.close(); s.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
