// Several pages with one account in one process, on a clock of their own: the real store.js, cloud.js and env.js, no browser and no waiting. An hour goes by in a moment, and every request takes its time there and back.
// Every browser has its own storage and its own database, the account has its documents and its files. For stories.mjs (settings, own films) and lives.mjs (works). Needs node --experimental-vm-modules. SITE=<folder>: another version of the site, to see that a test finds what was wrong there.
import vm from 'node:vm'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const JS = path.resolve(process.env.SITE || fileURLToPath(new URL('../site', import.meta.url))) + '/js', src = new Map(), text = f => { if (!src.has(f)) src.set(f, fs.readFileSync(f, 'utf8')); return src.get(f); };
export const HOME = 'data/users/u_test', OLD = HOME + '/settings', PACE = HOME + '/pace', WORKS = HOME + '/lists/works', KEYS = ['cloud', 'mode', 'export', 'next', 'seen.save'];
export const APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Claude', SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Mobile/15E148 Safari/604.1', DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const drain = async () => { for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r)); }, freeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; }, buffer = v => Object.prototype.toString.call(v) === '[object ArrayBuffer]', named = (name, more) => Object.assign(new Error(name), { name, ...more });
/** A Blob whose bytes are there at once, so that the clock of the world is the only one. */
export class Pic { constructor(parts = [], { type = '' } = {}) { this.s = parts.map(p => typeof p === 'string' ? p : p instanceof Pic ? p.s : Buffer.from(p).toString('latin1')).join(''); this.type = type; } get size() { return this.s.length; } async arrayBuffer() { const b = Buffer.from(this.s, 'latin1'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } async text() { return this.s; } }
class PicFile extends Pic { constructor(p, name, o) { super(p, o); this.name = name; } }
/** As claude.ai lays an update onto a document: objects into each other, all else takes the old one's place. */
const flat = v => v && typeof v === 'object' && !Array.isArray(v), merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = flat(o[k]) && flat(b[k]) ? merge(o[k], b[k]) : b[k]; return o; };
/** A document out of the browser's own memory, from an earlier visit. */
class Old { constructor(v) { this.v = v && structuredClone(v); } }
/** What the account takes: plain JSON and nothing else. */
const plain = (v, at = '') => { if (v === undefined || typeof v === 'function' || v instanceof Pic || (typeof v === 'number' && !Number.isFinite(v))) throw new TypeError('not plain JSON at ' + at); if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) plain(x, at + '/' + k); return JSON.stringify(v); };
/** Parts of the page that these stories do not need, in small. A work in the account is its pictures as text. */
const SMALL = { 'pack.js': { pack: async w => new Pic([JSON.stringify({ frames: await Promise.all(w.frames.map(f => f.blob.text())), analysis: w.analysis })]), unpack: s => { const j = JSON.parse(s); return { analysis: j.analysis, extra: null, frames: j.frames.map(x => ({ blob: new Pic([x]), w: 3, h: 4 })) }; } }, 'develop.js': { toJpeg: async () => new Pic(['x']), decode: async () => null }, 'plan.js': { subset: a => a, plan: () => ({ views: [] }) } };

export class World {
  constructor(start = Date.UTC(2026, 11, 30, 8)) { this.now = this.t0 = start; this.q = []; this.n = 0; this.docs = new Map(); this.files = new Map(); this.sent = 0; this.log = []; this.full = false; } // files: id -> { by, page, t, asked, text, type }. full: the account takes no more files
  at(ms, f, page = null) { const e = { t: this.now + Math.max(0, ms), n: this.n++, f, page, off: false }; this.q.push(e); return e; }
  /** Let ms go by. */
  async run(ms) {
    const end = this.now + ms; await drain();
    for (;;) {
      let next = null; for (const e of this.q) if (!e.off && e.t <= end && (!e.page || (!e.page.frozen && !e.page.dead)) && (!next || e.t < next.t || (e.t === next.t && e.n < next.n))) next = e;
      if (!next) break; next.off = true; this.now = Math.max(this.now, next.t); this.q = this.q.filter(e => !e.off && !e.page?.dead); next.f(); await drain();
    }
    this.now = end;
  }
  /** Let ms go by and say what has come of the promise by then. */
  async go(promise, ms = 3000) { let r = 'nothing yet'; Promise.resolve(promise).then(v => { r = v; }, e => { r = 'error ' + (e?.code || e?.message || e); }); await this.run(ms); return r; }
  /** The settings that the account has: key -> value. */
  get settings() { const v = { ...this.docs.get(OLD)?.v }; for (const [p, d] of this.docs) if (p.startsWith(HOME + '/set-')) v[d.key] = d.v; return v; }
  /** Every writing of a setting so far. */
  get writes() { return this.log.filter(l => l.op === 'set' && (l.path === OLD || l.path.startsWith(HOME + '/set-'))); }
  /** The rows of the works in the account: id -> row. Those that are marked for deletion too. */
  get works() { return new Map([...this.docs].filter(([k]) => k.startsWith(WORKS + '/')).map(([k, v]) => [k.split('/').pop(), v])); }
  /** Files that no row speaks of: they lie in the account, and nobody can see or delete them. */
  get lost() { const known = new Set([...this.works.values()].flatMap(v => [v.pack, v.thumb, ...v.drop || []])); return [...this.files].filter(([k]) => !known.has(k)).map(([, f]) => f); }
}

/* ---------- a small IndexedDB: one transaction after another, and all of it or nothing ---------- */
const keyOf = k => JSON.stringify(k), cmp = (a, b) => { const A = [a].flat(), B = [b].flat(); for (let i = 0; i < Math.max(A.length, B.length); i++) { if (A[i] === undefined) return -1; if (B[i] === undefined) return 1; if (A[i] < B[i]) return -1; if (A[i] > B[i]) return 1; } return 0; };
const fit = (v, at = '') => { if (v instanceof Pic || typeof v === 'function') throw named('DataCloneError', { message: 'at ' + at }); if (v && typeof v === 'object' && !ArrayBuffer.isView(v) && !buffer(v)) for (const [k, x] of Object.entries(v)) fit(x, at + '/' + k); return v; }, size = v => buffer(v) || ArrayBuffer.isView(v) ? v.byteLength : v && typeof v === 'object' ? Object.values(v).reduce((n, x) => n + size(x), 0) : 8;
function database(b, w, p) {
  const disk = b.disk, line = b.line ||= [], next = () => { while (line.length && (line[0].over || line[0].page.dead)) line.shift(); const t = line[0]; if (t && !t.active) { t.active = true; w.at(.01, t.step, p); } };
  const transaction = () => {
    const t = { page: p, over: false, active: false, error: null, oncomplete: null, onerror: null, onabort: null, addEventListener: (k, f) => (ears[k] ||= []).push(f), abort() { if (t.over) throw named('InvalidStateError'); end('abort'); } }, ears = {}, todo = [], writes = [], view = {}, st = n => view[n] ||= new Map(disk.get(n)); // reads see what this transaction has written
    const end = how => { t.over = true; t['on' + how]?.(); for (const f of ears[how] || []) f(); w.at(0, next); }, add = run => { if (t.over) throw named('TransactionInactiveError'); const req = { onsuccess: null, onerror: null, result: undefined }; todo.push(() => { req.result = run(); return req; }); return req; };
    t.step = () => { if (t.over) return; const f = todo.shift(); if (f) { const req = f(); return void w.at(.01, () => { req.onsuccess?.({ target: req }); w.at(.01, t.step, p); }, p); } if (b.trips > 0 && writes.length) { b.trips--; t.error = named('UnknownError', { message: 'Connection to Indexed Database server lost. Refresh the page to try again' }); return void end('abort'); } if (b.quota && writes.length && b.bytes() > b.quota) { t.error = named('QuotaExceededError'); return void end('abort'); } for (const f of writes) f(); end('complete'); };
    const hit = k => x => k?.lo ? cmp(x.k, k.lo) >= 0 && cmp(x.k, k.hi) <= 0 : keyOf(x.k) === keyOf(k), rows = (n, range) => [...st(n).values()].filter(x => !range || hit(range)(x)).sort((x, y) => cmp(x.k, y.k)), copy = v => v === undefined ? undefined : structuredClone(v);
    t.objectStore = n => ({
      get: k => add(() => copy(st(n).get(keyOf(k))?.v)), getKey: k => add(() => copy(st(n).get(keyOf(k))?.k)), getAll: range => add(() => rows(n, range).map(x => copy(x.v))), getAllKeys: range => add(() => rows(n, range).map(x => copy(x.k))),
      put: (v, k) => { const c = structuredClone(fit(v)), row = { k: n === 'works' ? c.id : k, v: c }, key = keyOf(row.k); return add(() => { st(n).set(key, row); writes.push(() => disk.get(n).set(key, row)); }); },
      delete: k => add(() => { for (const m of [st(n), 0]) { const f = () => { const s = m || disk.get(n); for (const [q, x] of [...s]) if (hit(k)(x)) s.delete(q); }; m ? f() : writes.push(f); } }), clear: () => add(() => { st(n).clear(); writes.push(() => disk.get(n).clear()); })
    });
    line.push(t); w.at(0, next); return t;
  };
  return { open() { const r = { onsuccess: null, onupgradeneeded: null, onerror: null, onblocked: null, result: null }; w.at(1, () => { if (b.forbidden) { r.error = named('SecurityError'); return void r.onerror?.(); } r.result = { transaction, close() {}, createObjectStore: n => disk.set(n, new Map()) }; if (!disk.size) r.onupgradeneeded?.(); r.onsuccess?.(); }, p); return r; } };
}

/** A browser. keeps false: as in the Claude app, nothing stays from visit to visit. alone: the public page, without an account. skew: its clock. room: how many characters it can keep, quota: how many bytes its database takes. trips: how many of the next writes break off, as Safari does it when it loses its database. forbidden: it keeps nothing at all.
 *  rule(op, path, page) -> 'fail', 'hold' (it gets there, and no answer ever comes), 'never' (it does not even get there), { code }, { cached: an old copy }, { up, down } or nothing. */
export class Browser {
  constructor(world, { name = '?', ua = SAFARI, keeps = true, alone = false, skew = 0, room = Infinity, quota = 0, trips = 0, forbidden = false, up = 60, down = 60 } = {}) { Object.assign(this, { world, name, ua, keeps, alone, skew, room, quota, trips, forbidden, up, down }); this.items = new Map(); this.disk = new Map(); this.pages = new Set(); this.off = false; this.rule = null; }
  bytes() { let n = 0; for (const s of this.disk.values()) for (const x of s.values()) n += size(x.v); return n; }
  storage(p) {
    const b = this, no = name => { throw named(name); }, tell = () => { for (const q of b.pages) if (q !== p && b.alone) b.world.at(1, () => q.hear('storage'), q); };
    return { getItem: k => b.forbidden ? no('SecurityError') : b.items.get(k) ?? null, removeItem: k => { b.items.delete(k); tell(); }, clear: () => b.items.clear(), key: i => [...b.items.keys()][i], get length() { return b.items.size; }, setItem(k, v) { if (b.forbidden) no('SecurityError'); v = String(v); let n = k.length + v.length; for (const [x, y] of b.items) if (x !== k) n += x.length + y.length; if (n > b.room) no('QuotaExceededError'); b.items.set(k, v); tell(); } };
  }
  /** Open the page. then(changed, page): what main.js does with the answer of the account. */
  async open(then = () => {}) {
    const w = this.world, b = this, p = { browser: b, dead: false, died: Infinity, frozen: false, hidden: false, ids: [], again: 0, says: [] }, ears = new EventTarget(), clock = () => w.now + b.skew, born = w.now; if (!b.keeps) { b.items.clear(); b.disk.clear(); b.line = []; } b.pages.add(p);
    const call = (op, path, body) => new Promise((yes, no) => {
      const h = b.rule?.(op, path, p), asked = w.now; if (b.off || h === 'fail') return void w.at(60, () => no(named('unavailable', { code: 'unavailable' })), p); if (h === 'never') return; if (typeof h === 'object' && h && 'cached' in h) return void w.at(1, () => yes(new Old(h.cached)), p); if (h?.code) return void w.at(b.up + b.down, () => no(named(h.code, h)), p);
      w.at(h?.up ?? b.up, () => {
        if (op === 'upload' && w.full) return void w.at(b.down, () => no({ code: 'quota_or_state', message: 'storage limit' }), p);
        let r; if (op === 'get') r = w.docs.has(path) ? structuredClone(w.docs.get(path)) : null; else if (op === 'list') r = [...w.docs].filter(([k]) => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).map(([k, v]) => [k.slice(path.length + 1), structuredClone(v)]);
        const was = w.docs.get(path); if (op === 'set') w.docs.set(path, JSON.parse(body)); else if (op === 'update') { if (!was) return void w.at(b.down, () => no({ code: 'invalid_argument', message: 'no such document' }), p); w.docs.set(path, merge(was, JSON.parse(body))); } else if (op === 'delete') w.docs.delete(path); else if (op === 'upload') w.files.set(r = 'a' + ++w.sent, { by: b.name, page: p, t: w.now, asked, text: body.s ?? '', type: path }); else if (op === 'unasset') w.files.delete(path); else if (op === 'fetch') r = w.files.get(path)?.text ?? null;
        w.log.push({ op, path, by: b.name, page: p, t: w.now, asked, was, now: w.docs.get(path), text: op === 'upload' ? body.s : undefined }); if (h !== 'hold') w.at(h?.down ?? b.down, () => yes(r), p); // on its way back
      });
    });
    const meta = { fromCache: false, hasPendingWrites: false }, snap = (id, v) => ({ id, exists: v != null, data: () => v == null ? undefined : freeze(v), metadata: meta }), doc = x => ({ get: async () => { const id = x.split('/').pop(), v = await call('get', x); return v instanceof Old ? { ...snap(id, v.v), metadata: { ...meta, fromCache: true } } : snap(id, v); }, set: async v => { await call('set', x, plain(v)); }, update: async v => { await call('update', x, plain(v)); }, delete: () => call('delete', x) }), collection = x => ({ doc: id => doc(x + '/' + id), get: async () => ({ docs: (await call('list', x)).map(([id, v]) => snap(id, v)), metadata: meta }) });
    const spaces = { db: { collection, doc }, user: { id: async () => 'u_test' }, assets: { upload: async (f, o) => ({ id: await call('upload', o?.type, f), sizeBytes: f.size }), delete: async id => { await call('unasset', id); }, list: async () => ({ usage: { bytes: 1, maxBytes: 2e9 } }) } }, D = class extends Date { constructor(...a) { a.length ? super(...a) : super(clock()); } static now() { return clock(); } };
    const end = () => { p.dead = true; p.died = w.now; b.pages.delete(p); w.q = w.q.filter(e => e.page !== p); };
    const ctx = vm.createContext({ console: { warn() {}, log: console.log, error: console.error }, structuredClone, Blob: Pic, File: PicFile, URL, performance: { now: () => w.now - born, timeOrigin: born + b.skew }, navigator: { userAgent: b.ua, maxTouchPoints: /iPhone/.test(b.ua) ? 5 : 0, storage: { persist: async () => true } }, localStorage: b.storage(p), indexedDB: database(b, w, p), IDBKeyRange: { bound: (lo, hi) => ({ lo, hi }) }, crypto: { getRandomValues: a => a }, Date: D, isSecureContext: true,
      fetch: async u => { const t = await call('fetch', String(u).split('/').pop()); return { ok: t != null, status: t == null ? 404 : 200, text: async () => t }; }, location: { reload: () => { p.again++; end(); } }, document: { get hidden() { return p.hidden; }, addEventListener: (t, f) => ears.addEventListener(t, f) },
      setTimeout: (f, ms = 0, ...a) => p.ids.push(w.at(ms, () => f(...a), p)), clearTimeout: n => { const e = p.ids[n - 1]; if (e) e.off = true; }, addEventListener: (t, f) => ears.addEventListener(t, f), removeEventListener: (t, f) => ears.removeEventListener(t, f),
      ...(b.alone ? { BroadcastChannel: class { constructor() { this.onmessage = null; p.wire = this; } postMessage(data) { for (const q of b.pages) if (q !== p && q.wire) w.at(2, () => { if (!q.dead && !q.frozen) q.wire.onmessage?.({ data: structuredClone(data) }); }); /* a page that sleeps never hears of it */ } } } : { top: {}, claude: { use: name => new Promise(r => { if (b.rule?.('use', name, p) !== 'never') w.at(80, () => r(spaces[name] || null), p); }) } }) });
    vm.runInContext('globalThis.self = globalThis; globalThis.top ??= globalThis;', ctx);
    const mods = new Map(), small = (f, of) => new vm.SyntheticModule(Object.keys(of), function () { for (const k in of) this.setExport(k, of[k]); }, { context: ctx, identifier: f }), get = f => { if (!mods.has(f)) { const of = SMALL[path.basename(f)]; mods.set(f, of ? small(f, of) : new vm.SourceTextModule(text(f), { context: ctx, identifier: f, importModuleDynamically: async (s, from) => { const m = get(path.resolve(path.dirname(from.identifier), s)); if (m.status === 'unlinked') await m.link(link); await m.evaluate(); return m; } })); } return mods.get(f); }, link = (s, from) => get(path.resolve(path.dirname(from.identifier), s));
    const main = get(JS + '/store.js'); await main.link(link); await main.evaluate(); const store = p.store = main.namespace, { works, settings, diary } = store; p.hear = (name, more) => ears.dispatchEvent(Object.assign(new Event(name), more)); p.set = settings.set; p.get = k => settings.get(k, null); p.answer = (k, v) => { p.set(k, v); settings.flush(); };
    /* as main.js does when the page is left and comes back */
    p.goOn = () => { p.hear('pagehide', { persisted: true }); p.leave(); p.frozen = true; }; /* to another address: the browser keeps the page for the back button */ p.goBack = () => { p.hidden = p.frozen = false; p.hear('pageshow', { persisted: true }); if (!p.dead) p.hear('visibilitychange'); };
    p.leave = () => { p.hidden = true; p.hear('visibilitychange'); settings.hurry(); diary.hurry(); works.settle(); }; p.back = () => { p.hidden = p.frozen = false; p.hear('visibilitychange'); settings.look(); }; p.kill = end;
    /** Take a photo, as main.js and roll.js do it. ask(): what the person says to 留著以後換底片？ true, false, or null: does not see it. -> true or false: is it in the account? Or a word */
    p.shoot = async (id, ask = () => null, more = {}) => {
      const pic = new Pic(['THUMB ' + id + ' 0'], { type: 'image/jpeg' }), work = { id, created: clock(), kind: 'single', w: 3, h: 4, edit: { n: 0 }, analysis: {}, frames: [{ blob: new Pic(['PHOTO ' + id + '.'], { type: 'image/jpeg' }), w: 3, h: 4 }], ...more }, saved = works.save(work); await works.known(); if (!works.canAsk() && !works.keeps()) { await saved; return false; }
      work.thumb = pic; works.update(id, { thumb: pic }); if (works.keeps()) return works.upload(work).catch(e => e.code); await new Promise(r => w.at(900, r, p)); if (!works.canAsk()) return 'answered elsewhere'; const a = ask(); if (a === null) return 'not answered'; if (!a) { await works.decide(false); return false; } return p.bring(works.decide(true, work).catch(() => {}));
    };
    /** Everything of this browser goes to the account, and what the page says to it */
    p.bring = async (first = null) => { await first; const all = await works.bring().then(v => v, e => e.code); if (all === true) p.says.push('存好了'); return all; };
    p.edit = async (id, n) => { await works.update(id, { edit: { n } }); w.at(700, () => works.update(id, { thumb: new Pic(['THUMB ' + id + ' ' + n], { type: 'image/jpeg' }), still: false }), p); }; // as ui/edit.js does it
    p.flip = async on => { await works.decide(on); return on ? p.bring() : null; }; works.onlate = () => p.says.push('剛才沒存到的，現在存進帳號了');
    store.connectCloud(changed => { then(changed, p); works.sync().catch(() => {}); }); await drain(); return p;
  }
}
