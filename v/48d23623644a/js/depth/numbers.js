// The numbers of the depth network, 25 MB: fetched ahead of time, taken up again where a download broke off, and kept by the browser where it can.
import { facts, inClaude, framed } from '../env.js';
const SIZE = 25117828, shelf = () => caches.open('depth'), key = () => new URL('/dav2s-1', location.origin).href, fail = (e, code) => typeof e?.code === 'string' ? e : Object.assign(new Error(code, { cause: e }), { code });
/** What is fetched, one after the other. all: bytes of the file, head: those before the numbers, size: the numbers in it, sign: how it begins.
 *  claude.ai hands out no .bin files (it answers 415), so the numbers sit at the end of an otherwise empty WebAssembly file. */
const FILE = [{ url: new URL('./dav2s-weights.wasm', import.meta.url).href.replace(/\/v\/\w+\//, '/') /* under its plain name: sw.js does not keep it */, all: SIZE + 15, head: 15, size: SIZE, sign: [0, 97] }];
/** claude.ai forbids the browser to keep the files of a page: 25 MB at every visit. What lies in the storage of the artifact may be kept for a year. So the same numbers lie there too, in
 *  four parts (a browser keeps no very large file), each as the attached file of a PDF (that storage takes no other binary data). A copy of the artifact does not have them and reads the file above. */
const PARTS = [].map(id => ({ url: '/_blob/' + id, all: 6280168, head: 506, size: SIZE / 4, sign: [37, 80] }));
/** Of all numbers together. What is not exactly that is thrown away: a wrong copy would otherwise be kept for good. */
const SUM = 'a271c34fce3e05bc7669ce3f0ca15f756290052e4b947a4e66d76f705bf53bfa'; let past = false; // past: the copy in the browser's cache is the wrong one
const sound = async b => { if (!globalThis.crypto?.subtle) return b; const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())); if ([...h].map(x => x.toString(16).padStart(2, '0')).join('') === SUM) return b; past = true; throw fail(new Error('not the numbers'), 'model'); };
let whole = null, kept = false, loading = false, theirs = inClaude, from = FILE, done = [], bits = [], got = 0, nudge = null; // done: what is there of the files before, bits and got: of the one that is coming in
/** onStep of everybody who needs them now */
export const waiting = new Set();
const sum = l => l.reduce((s, f) => s + f.all, 0);
/** cut: the net is away, and the download goes on when it is back. more: bytes that are not yet counted in got */
let cut = false, more = 0;
export const tell = () => { if (loading) for (const f of waiting) f('model', Math.min(1, (sum(from.slice(0, done.length)) + got + more) / sum(from)), cut ? '連不上網路，連上就接著下載' : '約 25 MB，第一次要等一下'); };
/** Somebody new asks, or the net or the page is back: a line that hangs gets some seconds more, a pause ends. */
export const hurry = () => nudge?.();
globalThis.addEventListener?.('online', hurry); globalThis.addEventListener?.('offline', () => { cut = true; tell(); }); globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(hurry, 1000); }); // not at once: on iOS 18 a fetch that begins right when the page comes back often dies
/** The file after this one, asked for while the last of this one still comes in: every answer takes the net a moment to begin. { f, c, r } */
let soon = null; const drop = () => { soon?.c.abort(); soon = null; };
/** One try, from where the last one broke off. A line that has gone quiet counts as broken. next: the file that comes after it. */
async function fetchOn(f, resume, next) {
  const early = soon?.f === f && !got ? soon : null; if (!early) drop(); soon = null; const c = early?.c || new AbortController(), feed = ms => { clearTimeout(dog); dog = setTimeout(() => c.abort(), ms); }; let dog, now = [], n = 0; feed(30e3); nudge = () => feed(4000);
  const keep = () => { if (n) bits.push(new Blob(now)); got += n; now = []; n = more = 0; };
  try {
    const r = await (early?.r || fetch(f.url, { signal: c.signal, ...(past && { cache: 'reload' }), ...(resume && got && { headers: { Range: `bytes=${got}-` } }) })), rest = r.status === 206; if (r.status >= 400 && r.status < 500 && ![408, 416, 429].includes(r.status)) throw fail(r.status, 'model');
    if (!r.ok || (rest && !(r.headers.get('content-range') || '').startsWith(`bytes ${got}-`))) throw new Error('answer ' + r.status); let skip = rest ? 0 : got, first = !rest; const reader = r.body.getReader(); // no answer in parts: what is there already is passed over
    for (;;) {
      let { done, value: v } = await reader.read(); if (done) break; feed(12e3); if (first && (v[0] !== f.sign[0] || v.length > 1 && v[1] !== f.sign[1])) throw Object.assign(new Error('not the numbers'), { other: true }); first = false; // some networks answer everything with a page of their own
      if (skip) { const k = Math.min(skip, v.length); skip -= k; v = v.subarray(k); } now.push(v); more = n += v.length; cut = false; tell(); if (n > 1e6) keep();
      if (next && !soon && got + n > f.all - 2e6) { const c = new AbortController(); soon = { f: next, c, r: fetch(next.url, { signal: c.signal }) }; soon.r.catch(() => { /* said when its turn comes */ }); }
    }
  } finally { keep(); clearTimeout(dog); nudge = null; c.abort(); }
}
const lull = s => new Promise(r => { const t = setTimeout(r, s * 1000); nudge = () => { clearTimeout(t); r(); }; });
/** All of these files. A download that breaks off is taken up again as long as somebody waits for it, and by whoever asks next. */
async function bring(files) {
  if (from !== files) { from = files; done = []; bits = []; got = 0; }
  for (const f of files.slice(done.length)) {
    for (let dry = 0; got !== f.all;) {
      const had = got; try { await fetchOn(f, dry < 3, files[files.indexOf(f) + 1]); if (got === f.all) break; throw new Error(`${got} of ${f.all} bytes`); } catch (e) { if (got > f.all) { got = 0; bits = []; } dry = got > had ? 1 : dry + 1; if (e.code === 'model' || (e.other && files === PARTS) || (!waiting.size && (document.hidden || dry > 2)) /* the camera is open, or the page has just begun: somebody will want it in a moment */ || dry > (got ? 5 : 3)) throw e; }
      cut = true; tell(); do await lull(2 ** (dry - 1)); while (waiting.size && (document.hidden || navigator.onLine === false));
    }
    done.push(new Blob(bits).slice(f.head, f.head + f.size)); bits = []; got = 0;
  }
  const b = new Blob(done); done = []; return b;
}
/** They came out of the browser's own cache, so they can be read again at any time */
const near = f => performance.getEntriesByName(new URL(f.url, location.href).href).at(-1)?.transferSize === 0;
/** The browser's own storage, for the next visit. Its ordinary cache does not do on claude.ai: the answer varies with the cookie, and that is a new one at every visit. Safari empties the storage of a
 *  foreign frame some five seconds after each visit has begun: there they are read at once, stay with the page, and are put back when that is over. */
const read = async () => { const b = await (await (await shelf()).match(key()))?.blob(); return b?.size === SIZE ? b : null; }, early = framed ? read().catch(() => null) : null;
const over = () => new Promise(r => { const t = setTimeout(r, framed ? Math.max(0, 15e3 - performance.now()) : 0); if (framed) globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden && performance.now() > 7000) { clearTimeout(t); r(); } }); });
const store = b => over().then(shelf).then(c => c.put(key(), new Response(b))).then(() => { kept = !framed; }, () => { /* no room, or not allowed here: they stay in memory, and are fetched again next time */ });
/** The numbers as a blob. */
export const numbers = () => whole ||= (async () => {
  const t = performance.now(), say = how => { facts['深度模型'] = `${how}，${Math.round(performance.now() - t)} ms`; }, old = await early || await read().catch(() => null); if (old) { kept = !framed; if (framed) store(old); say('留在這個瀏覽器'); return old; } loading = true; cut = navigator.onLine === false; tell(); let b = null;
  if (theirs) try { b = await sound(await bring(PARTS)); kept = PARTS.every(near); say(kept ? '瀏覽器留著' : '下載'); if (!kept) store(b); return b; } catch (e) { if (e.code !== 'model' && !e.other) throw e; theirs = false; /* not here: asking again is no use */ }
  b = await sound(await bring(FILE)); say('下載整個檔'); store(b); return b;
})().catch(e => { whole = null; throw fail(e, 'model'); }).finally(() => { loading = false; nudge = null; drop(); });
/** Give the memory back, if they are at hand in the browser. */
export const letGo = () => { if (kept) { whole = null; kept = false; } };
