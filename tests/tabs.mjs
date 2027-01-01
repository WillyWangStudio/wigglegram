// Photos that are not developed yet, with the page open in several tabs: each tap on the iPhone widget opens one more. None is lost because of another tab, none is offered again once it is developed. node tests/tabs.mjs <outdir> <photo,photo,photo> [webkit]
import { host } from './host.mjs'; import { visit, checks } from './page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const [,, out, list, engine] = process.argv, files = list.split(',').map(f => [path.basename(f), 'image/jpeg', fs.readFileSync(f)]); fs.mkdirSync(out, { recursive: true }); const h = await host(), { check, fail, end } = checks(), W = ms => new Promise(r => setTimeout(r, ms)); let first = null;
const tab = async () => { const p = await visit({ url: h.url, out, wk: engine === 'webkit', ...(first && { beside: first }) }); first ||= p; await p.open(); await W(900); return p; };
/** What waits on the screen of this tab, and what lies in the store: how many photos, and under how many names */
const waits = p => p.run(`const t = document.querySelector('.tray'); return t.hidden ? 0 : t.querySelectorAll('.shot').length`), mode = p => p.run(`return document.querySelector('.modes [aria-checked=true]').innerText.trim()`);
const inStore = (p, code) => p.run(`const db = await new Promise((y, n) => { const r = indexedDB.open('huangpian', 1); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }), t = db.transaction('parts', 'readwrite'), s = t.objectStore('parts'), got = q => new Promise(y => { q.onsuccess = () => y(q.result); }), keys = (await got(s.getAllKeys())).filter(k => k[0] === 'tray'), rows = await Promise.all(keys.map(k => got(s.get(k)))), over = new Promise(y => { t.oncomplete = y; }); ${code}; await over; db.close(); return keys.length`);
const shelf = p => inStore(p, ''), settled = async (p, n) => { for (let i = 0; i < 40 && await shelf(p) > n; i++) await W(250); await W(300); }, /* the work is written first, only then its photo goes */ take = async (p, f) => { const n = await waits(p); await p.give([f]); await p.press('拍下一張', '.screen'); await p.until('the photo in the tray', `return document.querySelectorAll('.tray .shot').length === ${n + 1}`, 20000); await W(500); }, one = async (p, f) => { await p.press('單張', '.modes'); await p.give([f]); await p.press('拍一張', '.screen'); };
const come = async (p, n, most = 10000) => { for (const t0 = Date.now(); Date.now() - t0 < most && await waits(p) !== n;) await W(200); await W(500); return waits(p); }, none = async p => { await W(2500); return waits(p); };
const gone = p => p.until('the tray to be empty', `return document.querySelector('.tray').hidden`, 5000).then(() => true, () => false), close = p => p.shut();
try {
  // the first tab has been open for a while, the second one collects a set
  const a = await tab(), b = await tab(); await b.press('多張', '.modes'); await take(b, files[0]); await take(b, files[1]); check('two photos wait in the second tab', [await waits(b), await shelf(b)], [2, 2]);
  await one(a, files[2]); await a.ready(); await settled(a, 2); check('one is developed in the first: the two are still on the shelf', [await shelf(a), await waits(b)], [2, 2]);
  await close(b); const c = await tab(); check('the second tab is gone: a new one has them', [await come(c, 2), await mode(c), await c.run(`return document.querySelector('.toast.on')?.innerText`)], [2, '多張', '上次拍的照片還在，可以接著拍或直接沖洗。']); await c.shot('found');
  // two tabs show the same two
  const d = await tab(); check('so does one more', await come(d, 2), 2); await take(d, files[2]); check('a third one is taken there', [await waits(d), await waits(c), await shelf(c)], [3, 2, 3]);
  await d.press('沖洗 3 張'); await d.ready(); await settled(d, 0); check('developed there: the other tab does not offer them again', [await gone(c), await shelf(c)], [true, 0]); await close(d); const e = await tab(); check('nor does a new one', [await none(e), await shelf(e)], [0, 0]);
  // one is taken out
  await e.press('多張', '.modes'); await take(e, files[0]); await take(e, files[1]); const f = await tab(); check('two again, in both', [await waits(e), await come(f, 2)], [2, 2]); await f.run(`document.querySelector('.tray .shot').click()`); await f.press('拿掉', 'dialog[open]');
  check('one is dropped: it goes in the other tab too', [await come(f, 1), await come(e, 1), await shelf(e)], [1, 1, 1]);
  // the last one, by itself, and the widget is tapped while it is being developed
  await e.press('只用這張'); const g = await tab(), seen = await waits(g); await e.ready(); await settled(e, 0); check('a tab that comes while it is being developed offers it only until it is done', [seen <= 1, await gone(g), await shelf(g)], [true, true, 0]);
  // as the version before has put them there: all in one row
  await inStore(g, `s.put({ at: Date.now(), shots: [1, 2].map(n => ({ buf: new Uint8Array(70000).fill(n).buffer, type: 'image/jpeg' })) }, ['tray', 'a'])`); const i = await tab(); check('from the version before', [await come(i, 2), await inStore(i, `if (keys.some(k => k[1] === 'a')) keys.length = 99`)], [2, 2]);
  // nobody comes back for hours
  await inStore(i, `keys.forEach((k, n) => s.put({ ...rows[n], at: Date.now() - 7 * 3600e3 }, k))`); const j = await tab(); check('after seven hours they are deleted, but not in the tab that still has them open', [await none(j), await shelf(j), await waits(i)], [0, 0, 2]);
  await i.press('多張', '.modes').catch(() => {}); await take(i, files[0]); check('and with the next photo all of them lie there again', [await waits(i), await shelf(i)], [3, 3]);
  if (a.errors) check('no error', a.errors, []);
} catch (e) { fail(e); } finally { await first?.quit(); h.close(); end(); }
