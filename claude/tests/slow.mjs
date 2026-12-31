// 單張, where it was slow or soft without need. 1. The net swallows the request of the network's second worker: nobody hears of it, and it must not cost the person any time. 2. A photo of 24 megapixels:
// iOS reads a JPEG at a half, a quarter … of its size, the one below what is asked for, so it has to be asked for just its half. node tests/slow.mjs <a photo of 12 MP> <24 MP> <48 MP>
import { visit, wait } from './visit.mjs';
const [,, p12, p24, p48, only] = process.argv; let bad = 0;
const part = async (name, o, f) => { if (only && !new RegExp(only).test(name)) return; console.log('\n' + name); const p = await visit({ settings: { mode: 'one' }, ...o }); try { await f(p); } catch (e) { p.ok('it runs', false, e.message.split('\n')[0]); } const odd = p.errors.filter(e => !/404/.test(e)); p.ok('no errors', !odd.length, odd.slice(0, 2).join(' | ')); bad += await p.end(); };

{ let asked = [], swallow = 0; // the second worker is asked for by the first one: its request names the first one's script
  await part('the scripts of the second worker never come', { rule: (path, method, q) => { if (!/depth\/worker\.js$/.test(path)) return; const inner = /depth\/worker\.js/.test(q.headers.referer || ''); asked.push(inner ? 'second' : 'first'); if (inner && swallow > 0) { swallow--; return 'hang'; } } }, async p => {
    await p.start(300); await wait(9000); // the rehearsal is over, two empty workers stand by
    await (await p.camera()).setFiles(p12); await p.moves(); await p.back(); await wait(3000); asked = []; swallow = 1; // of the next network, which stands by after this
    const t = async () => { const c = await p.camera(); await wait(15000); /* the camera is open */ const a = Date.now(); await c.setFiles(p12); await p.moves(); return Date.now() - a; };
    const same = await t(); await p.back(); await wait(2500); const next = await t(); p.ok('it was swallowed', swallow === 0, asked.join(' ')); p.ok('and nobody waits for it', Math.max(same, next) < 6500, `the photos move after ${same} and ${next} ms`); const said = await p.f.evaluate(async () => (await import(new URL('js/env.js', location.href).href)).facts['最近的單張'] || ''); p.ok('and it is two workers again', /兩個核心/.test(said), said);
  }); }

await part('big photos', { before: `{ window.__drawn = []; for (const C of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) { const d = C.prototype.drawImage; C.prototype.drawImage = function (im, ...a) { if (im instanceof HTMLImageElement && im.naturalWidth > 2500) __drawn.push([im.naturalWidth, Math.round(a[2] ?? im.naturalWidth)]); return d.call(this, im, ...a); }; } }` }, async p => {
  await p.start(1200); for (const [name, f] of [['12', p12], ['24', p24], ['48', p48]]) if (f) {
    await p.f.evaluate(() => { __drawn.length = 0; }); await (await p.camera()).setFiles(f); await p.moves(); const [n, w] = await p.f.evaluate(() => { const [first] = __drawn; return first; }), v = await p.f.evaluate(() => { const { frames, w, h } = window.__app.work; return [w, h, frames[0].blob.size]; });
    // what iOS reads for a drawing of this size: one of its halves, not larger than wanted
    const read = n / 2 ** Math.max(0, Math.ceil(Math.log2(n / w) - 1e-9)); p.ok(`${name} megapixels: enough is read for ${v[0]} × ${v[1]}`, read >= v[0] * .98, `asked for ${w} of ${n}, iOS reads ${Math.round(read)}`); await p.back();
  }
});
console.log(bad ? `\n${bad} BAD` : '\nall good'); process.exit(bad ? 1 : 0);
