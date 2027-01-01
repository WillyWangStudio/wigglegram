// What stays: settings and own films (localStorage plus a private document), works (IndexedDB, and the artifact's private storage
// when the person wants that, because an iPhone clears what a page inside claude.ai keeps in the browser).
import { connect, docs, cloudWorks, canKeepWorks } from './cloud.js';
import { webkit, ios, framed, standalone, inClaude, PHONE, DEVICE, HERE, END, hanging, limit } from './env.js';
const mem = new Map(), stuck = new Set(); let shut = false; // stuck: the browser would not take the newest value, so the one in the page counts. shut: all has been cleared, nothing is written any more
const local = {
  get(k, d) { if (stuck.has(k)) return mem.get(k); try { const v = localStorage.getItem('hp.' + k); return v == null ? (mem.has(k) ? mem.get(k) : d) : JSON.parse(v); } catch { return mem.has(k) ? mem.get(k) : d; } },
  set(k, v) { if (stale()) leave(); mem.set(k, v); if (shut) return true; try { localStorage.setItem('hp.' + k, JSON.stringify(v)); stuck.delete(k); return true; } catch { stuck.add(k); /* private mode or full: this visit only */ return false; } },
  hold(k, v) { mem.set(k, v); stuck.add(k); },
  drop(k) { mem.delete(k); stuck.delete(k); try { localStorage.removeItem('hp.' + k); } catch { /* not there */ } }
};
// The public page may be open in several tabs. What is deleted in one of them goes from the others too, and is not written back by them. After 全部清掉 a new mark lies in the browser: a tab that knows another one, or none, holds what
// has been cleared, so it writes nothing more and loads itself anew, also when it was asleep and hears of it late. (In Claude the account tells the pages about each other.)
const markNow = () => { try { return localStorage.getItem('hp.mark'); } catch { return mark; } }, stale = () => !framed && !shut && markNow() !== mark, leave = () => { shut = true; location.reload(); }; let mark = null; mark = markNow();
const wire = (() => { try { return framed ? null : new BroadcastChannel('hp'); } catch { return null; } })(); // the other tabs. ['gone', ids], or null for all that is written down in this browser. ['tray', names]: photos that do not wait any longer
// Safari keeps a page in its memory for the back button, just as it stood. What has been deleted since would be on the screen again, and a write that was under way would keep the database locked for every other page of ours. So there such a page gives its
// writes up when it is put away, and begins anew when it comes back. Unless it holds a shot that is nowhere else yet (works.only): then it goes on with that, as soon as it has looked what was deleted meanwhile (recall).
const live = new Set(), underway = t => { live.add(t); for (const k of ['complete', 'abort']) t.addEventListener(k, () => live.delete(t)); return t; };
let aside = null, wake = null; if (!framed && webkit) addEventListener('pagehide', e => { if (e.persisted && !shut) { shut = true; aside = new Promise(r => { wake = r; }); for (const t of live) try { t.abort(); } catch { /* through already */ } } }); // aside: until it comes back
const back = e => { if (stale() || (aside || webkit && e?.persisted) && !works.only()) return leave(); if (aside) { aside = null; shut = false; wake(); } };
if (!framed) { addEventListener('storage', () => { if (stale()) leave(); }); addEventListener('pageshow', back); globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) back(); }); }
/** Only for this browser, never in the account. */
export const here = { get: (k, d) => local.get(k, d), set: (k, v) => local.set(k, v), drop: k => local.drop(k) };
/** Words out of the store, which another version may have written, or a store that has suffered: only the blocks that can be set; null where there are none. */
export const sound = w => { const l = Array.isArray(w?.list) ? w.list.filter(b => b && typeof b === 'object' && (b.k || (typeof b.t === 'string' && typeof b.f === 'string'))) : []; return l.length ? { ...w, list: l } : null; };
/** The words that somebody has written last, for the next picture: those of the newest work in this browser that has some. No copy is kept of them, so they go with that work, in every tab, and there are none under 不留底. (localStorage can be read in Chrome's folder long after it was cleared: tests/gone.mjs, part disk.) */
export const said = () => trace.none() ? Promise.resolve(null) : store(db => new Promise((yes, no) => { let n = 0; const q = db.transaction('works').objectStore('works').openCursor(null, 'prev'); q.onerror = () => no(q.error); q.onsuccess = () => { const c = q.result, w = c && !dead.has(c.key) && sound(fresh(c.value).edit?.words), own = w && w.list.some(b => b.own && b.t?.trim()); if (!c || own || ++n > 60) yes(own ? structuredClone(w) : null); else c.continue(); }; })).catch(() => null);
let cloud = null; const wait = {}, nap = (ms, wake) => new Promise(r => { const t = setTimeout(end, ms); function end() { clearTimeout(t); removeEventListener('online', end); r(); } addEventListener('online', end); wake?.(end); }); // the net is back: at once
/** Some answers come late: after 15 s it is asked once more, and whichever comes first counts. */
const patient = async (f, times = 5) => { const open = []; for (let k = 1; ; k++) try { open.push(f()); return await limit(Promise.any(open), 15000); } catch (e) { if (k >= times) throw e.errors?.at(-1) || e; await nap(600 * 2 ** k); } };
const never = e => /^(invalid_argument|transform_error|not_granted|revoked|capability_\w+)$/.test(e?.code); // the account will not take it, however often it is asked: somebody who may only look at the page
/** One thing at a time per document, the newest wins. What fails is tried again, later each time, or at once when there is something new to say. */
function queue(id, job) { if (!cloud) return; const w = wait[id] ||= { busy: false, next: null }; w.next = job; if (w.busy) return void w.wake?.(); w.busy = true; (async () => { let misses = 0; while (w.next) { const f = w.next; w.next = null; try { await f(); misses = 0; } catch (e) { if (never(e)) continue; misses = Math.min(misses + 1, 6); w.next ||= f; await nap(600 * 2 ** misses, end => { w.wake = end; }); w.wake = null; } } w.busy = false; })(); }
const push = (id, body) => { const at = performance.now(); queue(id, async () => { if (performance.now() - at > 10000) { const d = await read(id); if (d?.at > body.at) return void write([...all().filter(x => x.id !== id), d]); } /* it had to wait: the other page may have changed or deleted this film since */ await limit(cloud.doc(id).set(body)); }); }, heard = {}; // heard: what the account said last of the stopwatch, which another open page writes too
const read = async id => { const s = await patient(() => (cloud || docs()).doc(id).get(), 3); if (s.metadata?.fromCache) throw new Error('not the newest'); return heard[id] = s.data(); };

/* ---------- settings ---------- */
// The page may be open twice, in the Claude app and in Safari, and a document is only ever written as a whole. So every setting is a document of its own (set-<key>: { kind: 'set', key, v, at }), as every own film is:
// what one page writes cannot touch what the other one has set. due: key -> when it was set here, as long as the account does not have it. Only that is ever sent. All the rest is taken from the account as it is there,
// so neither an old copy nor a wrong clock brings a value back. (Before, they were one document, 'settings'. A page of that version may still write it: it counts only for what has no document of its own.)
let quiet = 0, again = 0, asOf = 0; const values = () => local.get('set', {}), docOf = k => 'set-' + k, sorted = (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v, same = (a, b) => JSON.stringify(a ?? null, sorted) === JSON.stringify(b ?? null, sorted);
// No due yet: this browser comes from the version before, which had one time for all settings. So a "yes, keep my works in the account" out of it may be older than a "no" that was said elsewhere, whatever its time says: it is not sent, and what the account says counts.
const due = () => local.get('due', null) ?? Object.fromEntries(Object.keys(values()).filter(k => k !== 'cloud' || values().cloud !== true).map(k => [k, local.get('when', {})?.[k] ?? local.get('setAt', 0)])), began = due().next, now = () => performance.now();
const seen = {}, asked = {}, made = new Map(), sent = new Map(), going = new Map(), changes = new Set(); // seen: key -> the time of what the account has. asked: key -> when it was asked for that, or got it from here, by the same clock as made. made: key -> when it was set in this visit, by a clock that nobody can turn. sent: written a moment ago. going: just being written
const lately = (k, ms = 10000) => now() - made.get(k) < ms, put1 = (k, v) => local.set('set', { ...values(), [k]: v }), owed = (k, at) => local.set('due', { ...due(), [k]: at }), drop = (k, at) => { const { [k]: t, ...rest } = due(); if (t === at) local.set('due', rest); };
/** The account has d = { v, at } for the setting k. What is still to be sent stays, unless the other page has set it later (a time that has not come yet is a clock that is wrong); what has just been sent is not taken back by an answer that is older.
 *  then: when the question was put that this is the answer to. A "no, not into the account" counts whenever it was asked for after all that is known here, also when a clock that runs ahead makes it look older than the yes before it. */
function take(k, d, then) { const no = k === 'cloud' && d.v === false && then >= (asked[k] || 0); if (!no && Math.max(sent.get(k)?.at || 0, seen[k] || 0) > d.at) return; asked[k] = Math.max(asked[k] || 0, then); seen[k] = Math.max(seen[k] || 0, d.at); const t = due()[k]; if (t != null) { if (d.at < t || lately(k) && d.at > Date.now()) return; drop(k, t); } if (!same(values()[k], d.v)) put1(k, structuredClone(d.v)); }
/** rows: all documents of the person. -> the settings in them, key -> { v, at } */
function settingsIn(rows) { const of = {}, old = rows.find(r => r?.kind === 'settings' && r.v && typeof r.v === 'object' && !Array.isArray(r.v)); for (const k in old?.v) of[k] = { v: old.v[k], at: +(old.t?.[k] ?? old.at) || 0 }; for (const r of rows) if (r?.kind === 'set' && typeof r.key === 'string') of[r.key] = { v: r.v, at: +r.at || 0 }; return of; }
/** All of it, and say what the other page has changed. */
function takeAll(of, then) { const was = values(); for (const k in of) take(k, of[k], then); const is = values(), keys = Object.keys(is).filter(k => !same(is[k], was[k])); if (keys.length) for (const f of changes) f(keys); }
const post = k => { const at = due()[k], body = { kind: 'set', key: k, at, v: values()[k] ?? null }, p = limit(cloud.doc(docOf(k)).set(body)).then(() => { drop(k, at); sent.set(k, body); asked[k] = now(); clearTimeout(again); again = setTimeout(recheck, 3000); }).finally(() => going.delete(k)); going.set(k, p); return p; };
/** Set a moment ago: at once, for nobody has set it later. Else (it waited for a net or for the end of many taps, or comes from an earlier visit) the account is asked first. */
async function send(k) { await going.get(k)?.catch(() => {}); if (due()[k] == null) return; if (!lately(k, 2500)) { const t = now(), d = await read(docOf(k)); if (d?.kind === 'set') takeAll({ [k]: { v: d.v, at: +d.at || 0 } }, t); if (due()[k] == null) return; } await (going.get(k) || post(k)); /* the page may have been left meanwhile, see hurry */ }
/** A little later: has an older write of the other page come in after ours? */
function recheck() { for (const [k, body] of [...sent]) queue(docOf(k), async () => { const t = now(), d = await read(docOf(k)); sent.delete(k); if (due()[k] != null) return send(k); if (d?.at < body.at && !same(d.v, body.v) && !(k === 'cloud' && d.v === false)) { put1(k, body.v); owed(k, body.at); await post(k); } else if (d?.kind === 'set') takeAll({ [k]: { v: d.v, at: +d.at || 0 } }, t); }); }
/** Before a photo leaves this phone: what does the account say now? No answer: it waits. An answer that has taken long (the page was asleep in between) may be out of date: it asks again. */
const heed = async k => { for (let i = 0, t; i < 3 && !(Date.now() - t < 10000); i++) { t = Date.now(); const then = now(), d = await read(docOf(k)), of = settingsIn([d ?? await read('settings')]); if (of[k]) takeAll({ [k]: of[k] }, then); } };
export const settings = {
  get: (k, d) => values()[k] ?? d,
  set(k, v) { if (same(values()[k], v)) return; if (!framed) return void put1(k, v); /* only an account needs the times */ const t = due(); local[put1(k, v) ? 'set' : 'hold']('due', { ...t, [k]: Math.max(asOf || Date.now(), (seen[k] || 0) + 1, (t[k] || 0) + 1) }); made.set(k, now()); clearTimeout(quiet); quiet = setTimeout(settings.flush, 1500); }, // later than all that is known, also when the clock of the other phone is ahead
  /** At once, not when things are quiet: for an answer that must not get lost. */
  flush() { clearTimeout(quiet); quiet = 0; for (const k in due()) if (made.has(k)) queue(docOf(k), () => send(k)); }, // not what another tab of this browser is just sending
  /** The page is being left: what was set just now goes at once, whatever else is being waited for. */
  hurry() { clearTimeout(quiet); quiet = 0; if (cloud) for (const k in due()) if (made.has(k)) lately(k) && !going.has(k) ? post(k).catch(() => queue(docOf(k), () => send(k))) : queue(docOf(k), () => send(k)); },
  /** The page is on screen again: another one may have changed something meanwhile. */
  look() { for (const f of [...hanging]) f(); delete heard.pace; queue('look', async () => { const t = now(), s = await patient(() => cloud.get(), 3); if (s.metadata?.fromCache) throw new Error('not the newest'); takeAll(settingsIn(s.docs.map(d => d.data())), t); }); settings.flush(); },
  /** Has the account got it? Waits a few seconds for that. */
  async landed(k) { for (let i = 0; i < 20 && due()[k] != null; i++) await nap(250); return due()[k] == null; },
  /** f(keys): the other page has changed these. -> a function that ends it */
  onChange(f) { changes.add(f); return () => changes.delete(f); }
};

/* ---------- how long the last shots took (pace.js) ---------- */
let owing = 0; const long = r => JSON.stringify(r).length, logOf = d => Array.isArray(d?.log) ? structuredClone(d.log) : [], some = l => [...new Map(l.filter(r => typeof r?.at === 'number' && r.at < Date.now() + 864e5).sort((a, b) => long(a) - long(b)).map(r => [r.at, r])).values()].sort((a, b) => a.at - b.at).slice(-20); // of two versions of an entry the longer one counts: they only grow
const both = log => some([...diary.list(), ...log]), lacks = log => !same(both(log), log); // is there something that the account does not have?
/** Small entries { at, ... } of this browser and of the account, the newest 20. */
let visit = []; // on the public page nobody reads them later: there they end with the visit
export const diary = {
  list: () => framed ? local.get('pace', []) : visit,
  put(r) { if (!framed) { visit = some([...visit, r]); return; } local.set('pace', some([...diary.list(), r])); clearTimeout(owing); owing = setTimeout(diary.send, 1500); },
  /** Looks once more 3 s later, for another page may have written in the same moment. (A page that is left in a hurry does not ask first: that may cost an entry of another one, and it is only a stopwatch.) */
  send(now) { clearTimeout(owing); owing = 0; let hasty = now === true; queue('pace', async () => { const h = hasty; hasty = false; const log = logOf(h && heard.pace || await read('pace')), n = { kind: 'pace', at: Date.now(), log: both(log) }, more = lacks(log); local.set('pace', n.log); if (!more) return; await limit(cloud.doc('pace').set(n)); heard.pace = n; clearTimeout(owing); owing = setTimeout(diary.send, 3000); }); },
  hurry() { if (owing) diary.send(true); }
};

/* ---------- own films (presets) ---------- */
// { id, name, look, adj, motion?, layout?, can: {a,b,t,w,n}, at }   deleted ones stay as { id, gone: true, at } so that they do not come back from the cloud
const listeners = new Set(), all = () => local.get('films', []), tellAll = () => listeners.forEach(f => { try { f(); } catch (e) { console.warn(e); } }), write = list => { local.set('films', list); tellAll(); };
export const presets = {
  list: () => all().filter(p => !p.gone).sort((a, b) => b.made - a.made),
  get: id => all().find(p => p.id === id && !p.gone),
  save(p) { const at = Date.now(), q = { made: at, ...p, id: p.id || 'my' + at.toString(36) + Math.random().toString(36).slice(2, 5), at }; write([...all().filter(x => x.id !== q.id), q]); push(q.id, q); return q; },
  remove(id) { const q = { id, gone: true, at: Date.now() }; write([...all().filter(x => x.id !== id), q]); push(id, q); },
  /** Will the own films still be there next time? */
  lasting: () => !stuck.has('films') || !!cloud,
  /** In the Claude app only the account keeps them. Has it got them? Waits a few seconds for that. */
  async landed() { const open = () => framed && webkit && (cloud ? all().some(p => wait[p.id]?.busy) : joining || away); for (let i = 0; i < 20 && open(); i++) await nap(250); return !open(); },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); }
};
/** Bring in what another visit has stored. Newest wins. then(changed) is called once the account has answered or cannot be reached, and in that case again when it can. changed: what is loaded for the next shot is
 *  now what the account knows, without the film that was asked for in this visit already (by a key of the widget, for one): that has to be loaded once more, on top. */
export async function connectCloud(then) { for (let k = 0; ; k++) { const r = await join(); joining = false; away = r === null; tell(true); if (r !== null) told(); if (r !== null || !k) { then(r || false); asOf = 0; } if (r !== null) return; await nap(10000 * 2 ** Math.min(k, 5)); } }
let joining = true, away = false, told; const known = new Promise(r => { told = r; }); // known: the account has answered, or there is none. away: it does not answer
/** -> true, false, or null when the account could not be reached. */
async function join() {
  try {
    if (!await connect()) return false; const col = docs(), snap = await patient(() => col.get()); if (snap.metadata?.fromCache && !snap.docs.length) return null; cloud = col;
    const rows = snap.docs.map(d => d.data()).filter(v => v && typeof v.at === 'number'), theirs = new Map(rows.filter(v => v.kind !== 'settings' && typeof v.id === 'string').map(v => [v.id, v])), mine = new Map(all().map(p => [p.id, p])), merged = new Map(mine); let changed = false;
    for (const [k, v] of theirs) if (!mine.has(k) || mine.get(k).at < v.at) { merged.set(k, structuredClone(v)); changed = true; } if (changed) write([...merged.values()]);
    for (const [k, p] of mine) if (!theirs.has(k) || theirs.get(k).at < p.at) push(k, p);
    const p = rows.find(v => v.kind === 'pace'), log = logOf(p), more = lacks(log); if (p) heard.pace = p; local.set('pace', both(log)); if (more) diary.send();
    const of = settingsIn(rows), was = values().next, tapped = made.has('next') ? due().next : null; if (local.get('due', null) === null) local.set('due', due());
    // A film was asked for before the account had answered: it belongs on top of what was set up in another visit, see above. But not when that was set after the tap, and what this browser has set up later than the account stays.
    let later = false; if (tapped != null && of.next) { if (of.next.at > tapped && of.next.at < Date.now()) later = true; else if (!(began > of.next.at)) { seen.next = of.next.at; put1('next', structuredClone(of.next.v)); drop('next', tapped); asOf = tapped; /* it is put on top again in a moment, and it was tapped then */ } }
    takeAll(of, 0); for (const k in due()) if (!made.has(k)) made.set(k, -Infinity); if (Object.keys(due()).length) { clearTimeout(quiet); quiet = setTimeout(settings.flush, globalThis.document?.hidden ? 0 : 1500); }
    tellAll(); return same(values().next, was) ? false : later ? 'later' : true;
  } catch { return null; /* offline, or refused: the local copy is enough for now */ }
}

/* ---------- works in the browser ---------- */
// 'works': { id, created, kind, w, h, n, edit, thumb }   'parts': key [id, name] -> frames as { buf, type, w, h, t }, or the analysis
let opening = null; const volatile = new Map(), laid = new Set();
function open() {
  return opening ||= new Promise(yes => {
    try {
      const r = indexedDB.open('huangpian', 1); r.onupgradeneeded = () => { r.result.createObjectStore('works', { keyPath: 'id' }); r.result.createObjectStore('parts'); };
      r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); opening = null; }; db.onclose = () => { opening = null; }; if (webkit && !framed) { const make = db.transaction.bind(db); db.transaction = (...a) => underway(make(...a)); } yes(db); }; r.onerror = r.onblocked = () => yes(null); setTimeout(() => yes(null), 6000);
    } catch { yes(null); }
  });
}
const ask = r => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); }), done = t => new Promise((yes, no) => { t.oncomplete = () => yes(); t.onerror = t.onabort = () => no(t.error || new Error('storage')); });
/** Safari may lose its connection to the database: open it again once. */
async function store(f, last = false) { for (let i = 0; i < 2; i++) { if (!last) await aside; if (shut && !last) return null; const db = await open(); if (!db) return null; try { return await f(db); } catch (e) { if (i || e?.name === 'QuotaExceededError') throw e; try { db.close(); } catch { /* gone already */ } opening = null; } } }
/** How a picture is written down: its bytes. Chrome puts a row of more than 64 kB into a file of its own, and that is gone as soon as the row is deleted. A smaller one stands in its log, where it can be read long after, so noise is put beside it
 *  (zeros would be packed away). A Blob has a file too, but that one stays for as long as anything in the page holds on to it, and Safari has lost such files. tests/gone.mjs, part disk, looks into the folder. */
const raw = async b => { const buf = await b.arrayBuffer(); return { buf, type: b.type, ...(!webkit && buf.byteLength < 65536 && { pad: crypto.getRandomValues(new Uint8Array(65536)) }) }; };
const bytes = async f => ({ ...await raw(f.blob), w: f.w, h: f.h, t: f.t }), frameOf = p => ({ blob: new Blob([p.buf], { type: p.type }), w: p.w, h: p.h, t: p.t }), name = i => 'f' + String(i).padStart(3, '0');
const rowOf = ({ id, created, at, kind, w, h, edit, frames }) => ({ id, created, at: at || created, kind, w, h, n: frames.length, edit, thumb: null }); // at: when its edit was changed last
/** A row that bears words but no small picture yet is a small one, see raw: noise beside it, until it has its picture. */ const large = ({ pad, ...r }) => webkit || r.thumb?.buf || !r.edit?.words ? r : { ...r, pad: pad || crypto.getRandomValues(new Uint8Array(65536)) };
const wants = () => settings.get('cloud', null); // null: not asked yet
/** A clip is on screen before all of its frames are printed. sofar: with those that are. printed: wait for the others, and leave out what could not be read any more. */
const printed = async w => { await w.rest; return sofar(w); };
async function sofar(w) { const have = w.frames.flatMap((f, i) => f.blob ? [i] : []); return have.length === w.frames.length ? w : { ...w, frames: have.map(i => w.frames[i]), analysis: (await import('./engine/plan.js')).subset(w.analysis, have) }; }

/** An iPhone keeps nothing of a private window, nor of the small one that a scanned code can open in. A page there gets 1 GB of room, and elsewhere more than half of what the whole phone has. */
let brief = false; if (ios && !framed && !standalone) globalThis.navigator?.storage?.estimate?.().then(e => { brief = e.quota < 1.5e9; }, () => {});
let making = 0; const chores = new Set(); // what another visit has left to be deleted, and this one has taken on. Once: settle() tries it again by itself, and the roll reads the list again after each try
export const works = {
  /** Something is being developed: -> to be called when that is over. */
  making() { making++; return () => { making--; }; },
  /** Does the page hold a shot that is nowhere else yet? Of 不留底 nothing counts: that may go at any moment. */
  only: () => !trace.none() && (making > 0 || [...volatile.keys()].some(id => !trace.holds(id))),
  /** Will a work still be there next time without the cloud? */
  get lasting() { return !(framed && webkit) && !brief && !trace.none(); },
  /** Is this a window that forgets everything, and nobody may have noticed? */
  get brief() { return brief; },
  canAsk: () => canKeepWorks() && wants() === null && !works.lasting,
  keeps: () => canKeepWorks() && wants() === true,
  can: canKeepWorks,
  async decide(yes, open) { settings.set('cloud', yes); settings.flush(); await (yes ? want() : unwant()); if (yes && open && !open.sample) return works.upload(open); },
  /** -> true when it is in the person's own storage */
  async upload(work) { const { id } = work, still = () => works.keeps() && !dead.has(id), may = async () => { await heed('cloud'); return still(); }; /* asked at its own turn: the ones before it take their time, and the person may have said no meanwhile, here or on another page */ if (!still()) return false; saving.add(id); tell(); try {
    const sent = await cloudWorks.save(await printed(work), may, () => still() && { ...work, ...newest.get(id) }); if (!sent) return false; if (dead.has(id)) await cloudWorks.remove(id);
    const n = newest.get(id), l = late.get(id); if (l && sent.at && !l.gone && !l.all && !(l.edit && l.at > sent.at) && !(l.thumb && l.thumb !== sent.thumb)) late.delete(id); /* it went along */ if (!dead.has(id) && n?.edit && n.at > (sent.at || work.at || work.created)) owe(id, { edit: n.edit, at: n.at, ...late.get(id) }, 100); /* changed on the way */ put(id, { owed: false, up: true }); return true; } catch (e) { console.warn('cloud', e); if (dead.has(id)) owe(id, { gone: true }); else if (e?.code !== 'quota_or_state') owe(id, { all: true, ...(work.thumb instanceof Blob && { thumb: work.thumb }) }); else full.add(id); throw Object.assign(new Error('cloud'), { code: e?.code === 'quota_or_state' ? 'cloudfull' : 'cloud', cause: e }); } finally { saving.delete(id); tell(); } },
  /** On its way to the person's own storage? watch(f): f(all) runs whenever that changes, all = the list may be another one. */
  saving: id => saving.has(id) && works.keeps(), // after a no they stay here, also the one that is on its way just now
  sending: () => saving.size > 0,
  /** Nobody knows yet what is in the person's own storage. */
  joining: () => joining,
  /** Settles when the account has said what is in it, or that there is none. */
  known: () => known,
  /** The account did not answer the last time. */
  away: () => away,
  watch(f) { eyes.add(f); return () => eyes.delete(f); },
  /** A work has got its picture: whoever shows the list reads it again. */
  changed: () => tell(true),
  /** Is this work still to go to the person's own storage? One that has been there (up) and is not any more was deleted on another phone: it does not go there again. */
  lacks: w => !works.stored(w.id) && !w.up,
  /** It goes there by itself, now or as soon as it can. false: it was shot here before the person said yes on another phone. Nobody has asked about it, so it stays here until somebody does. */
  waits: w => !!w.owed || saving.has(w.id) || late.has(w.id) || full.has(w.id) || volatile.has(w.id),
  /** It was deleted there, and lies in this browser only. Not taken away here by itself: nobody knows whether the account has said everything. */
  left: w => !!w.up && cloudWorks.known() && !works.stored(w.id),
  /** Everything of this browser that is not in the person's own storage yet. onStep(k, of). -> true when all of it is there, false when the person has said no in the middle of it */
  async bring(onStep) { const rest = (await works.list()).filter(works.lacks); let bad = null; for (const [i, w] of rest.entries()) { if (!works.keeps()) return false; onStep?.(i + 1, rest.length); const f = await works.load(w.id); if (f?.frames?.length) await works.upload({ ...f, thumb: newest.get(w.id)?.thumb || w.thumb }).catch(e => { bad ||= e; }); if (bad?.code === 'cloudfull') break; } if (bad) throw bad; return works.keeps(); }, // one that fails does not stop the others, settle() tries it again
  /** near: what this phone knows, at once. */
  async list(near) {
    const by = new Map(); if (canKeepWorks()) try { for (const r of await cloudWorks.list(near)) by.set(r.id, r); if (!near) { away = false; for (const id of cloudWorks.marked()) if (!dead.has(id) && !chores.has(id)) { chores.add(id); owe(id, { gone: true }, 100); } /* another visit was closed in the middle of deleting it */ } } catch (e) { away = true; console.warn('cloud', e); }
    const rows = await store(db => ask(db.transaction('works').objectStore('works').getAll())).catch(() => null); for (const r of rows || []) { if (!dead.has(r.id)) laid.add(r.id); const c = by.get(r.id), theirs = c && newer(c, r); by.set(r.id, { ...c, ...r, ...(theirs && { edit: c.edit, at: c.at }), thumb: r.thumb?.buf && !theirs ? picOf(r) : c?.thumb || picOf(r) }); } for (const w of volatile.values()) by.set(w.id, { ...rowOf(w), thumb: w.thumb || null }); return [...by.values()].filter(w => !dead.has(w.id)).map(fresh).sort((a, b) => b.created - a.created);
  },
  /** work: { id, created, kind, w, h, frames: [{blob,w,h,t}], analysis, edit, extra?, rest? }. fleeting: it was shot under 不留底. false: only until the page is closed. */
  async save(work, fleeting = trace.none()) {
    const { id } = work; volatile.set(id, work); if (fleeting) trace.hold(id); tell(true); if (fleeting) return true; // until it is written: a clip takes a moment to print
    try {
      let once = false; /* it has been written down for sure */ const write = async w => { const parts = await Promise.all(w.frames.map(bytes)); return dead.has(id) || await store(async db => { if (trace.none() || stale()) return trace.hold(id); const t = db.transaction(['works', 'parts'], 'readwrite'), s = t.objectStore('parts'), is = once && !framed && await ask(t.objectStore('works').get(id)); if (once && !framed && !is) { /* deleted in another tab, and this one has not heard of it. (Inside Claude a missing row says nothing: there Safari empties what a page keeps while it is open.) */ lose([id]); return true; } t.objectStore('works').put(large({ ...rowOf(work), ...(is && newer(is, work) && { edit: is.edit, at: is.at, thumb: is.thumb, still: is.still }) /* another tab has changed its film meanwhile */, n: w.frames.length })); parts.forEach((p, i) => s.put(p, [id, name(i)])); s.put({ analysis: w.analysis, extra: w.extra || null }, [id, 'a']); await done(t); once = true; laid.add(id); return true; }); };
      if (work.frames.some(f => !f.blob)) await write(await sofar(work)).catch(() => {}); const ok = await write(await printed(work)); // the page may end before the last frame is printed: then these few are there
      if (trace.holds(id)) return true; if (ok) { volatile.delete(id); keepStorage(); await put(id, { ...newest.get(id) /* changed on the way */, owed: works.keeps() && !cloudWorks.has(id), ...(cloudWorks.has(id) && { up: true }) }); return true; }
    } catch { /* full or refused */ } return false;
  },
  async load(id) {
    if (volatile.has(id)) return { ...volatile.get(id) };
    const w = await store(async db => { const row = await ask(db.transaction('works').objectStore('works').get(id)); if (!row) return null; const s = db.transaction('parts').objectStore('parts'), a = ask(s.get([id, 'a'])), f = ask(s.getAll(IDBKeyRange.bound([id, 'f'], [id, 'g']))); const [aa, ff] = [await a, await f]; return { ...row, thumb: null, analysis: aa?.analysis, extra: aa?.extra, frames: ff.map(frameOf) }; }).catch(() => null);
    if (!w?.frames.length) { await Promise.race([connect().catch(() => {}), nap(8000)]); /* the page has just begun */ return canKeepWorks() ? fresh(await cloudWorks.load(id)) : null; } const c = cloudWorks.row(id); return fresh(c && newer(c, w) ? { ...w, edit: structuredClone(c.edit), at: c.at } : w);
  },
  /** patch: { edit?, thumb? (Blob), still? (the thumb shows one view only, or an older state: a new one is made when the work is opened) } */
  async update(id, patch) {
    if (patch.edit) { patch = { ...patch, at: Math.max(Date.now(), (cloudWorks.row(id)?.at || 0) + 1) }; /* the clock of the other phone may be ahead */ const old = newest.get(id)?.thumb; if (old) dated.add(old); /* the new small picture comes a second later. Should the page end before that, the mark tells the next visit to make one (ui/edit.js) */ patch.still = !patch.thumb; } newest.set(id, { ...newest.get(id), ...patch });
    if (works.keeps() || works.stored(id)) owe(id, patch, 5000); // what is in the account already stays up to date there, also when new works do not go there any more. Before anything is waited for: the page may just be being left, and then settle() comes next
    if (volatile.has(id)) Object.assign(volatile.get(id), patch); await put(id, patch); // also while its other frames are printed: the first ones are in the store, and the page may end
  },
  /** Send what the account does not have yet (called when things are quiet, when the page is left, and when the net is back). What fails is tried again. */
  async settle() {
    clearTimeout(works.t); if (!canKeepWorks()) return; let back = 0;
    for (const id of [...late.keys()]) { const p = late.get(id); /* as it is now: it may have been changed while the others were sent */ if (late.delete(id)) try {
      if (p.gone) { await cloudWorks.remove(id); still([id], false); } else if (p.all && !cloudWorks.has(id)) { if (!works.keeps()) continue; const w = await works.load(id); if (w?.frames?.length) { if (await works.upload({ ...w, thumb: p.thumb || w.thumb })) back++; } } else await cloudWorks.update(id, () => { const n = { ...p, ...newest.get(id) }; return { ...n, dated: dated.has(n.thumb) }; }); misses = 0;
    } catch (e) { console.warn('cloud', e); if (e?.code !== 'cloudfull') owe(id, { ...p, ...late.get(id) }, ++misses < 8 ? 2500 * 2 ** misses : 0); } }
    if (cloudWorks.untidy()) await cloudWorks.tidy(works.keeps).catch(() => {}); if (back) works.onlate?.(back);
  },
  /** What was changed here before the account was there, or in a visit that ended without a net. */
  async sync() {
    if (!canKeepWorks()) return; await cloudWorks.list(); for (const id of cloudWorks.marked()) owe(id, { gone: true }, 100); /* a visit was closed while it was deleting */ for (const id of dead) if (cloudWorks.has(id)) owe(id, { gone: true }, 100); else if (cloudWorks.known()) still([id], false); const rows = await store(db => ask(db.transaction('works').objectStore('works').getAll())).catch(() => null);
    for (const r of rows || []) { const c = cloudWorks.row(r.id); if (c && !r.up) put(r.id, { up: true }); if (c && newer(r, c)) owe(r.id, { edit: r.edit, at: r.at, ...(r.thumb?.buf && { thumb: picOf(r) }), ...late.get(r.id) }, 100); else if (!c && r.owed && !r.up && works.keeps() && !saving.has(r.id) && !volatile.has(r.id)) owe(r.id, { all: true, ...(r.thumb?.buf && { thumb: picOf(r) }) }, 100); }
  },
  /** Deletes one work, or several (ids: an array): from here at once, from the account one after another. onStep(k, of). -> for each of them how it went. true: gone. 'here': this browser did not let us, the work is still there.
   *  false: it is still in the account, and tried again. 'maybe': gone here, and the account has not said yet whether it has it too. */
  async remove(ids, onStep) {
    if (!Array.isArray(ids)) return (await works.remove([ids]))[0]; const marked = cloudWorks.marked(), held = new Set(ids.filter(id => volatile.has(id))), there = ids.filter(id => works.keeps() || works.stored(id) || marked.includes(id)), dim = inClaude && !cloudWorks.known() && (joining || away || canKeepWorks()), unsure = ids.filter(id => dim && !held.has(id) && !cloudWorks.has(id)); for (const id of ids) dead.add(id);
    const ok = await store(async db => { const t = db.transaction(['works', 'parts'], 'readwrite'); for (const id of ids) { t.objectStore('works').delete(id); t.objectStore('parts').delete(IDBKeyRange.bound([id, ''], [id, '\uffff'])); } await done(t); return true; }).catch(() => false), here = id => ok ?? (held.has(id) || there.includes(id) || unsure.includes(id)); // null: no database, it was in the page only
    const how = new Map(ids.map(id => [id, here(id) || 'here'])), gone = ids.filter(here); for (const id of ids) if (!here(id)) dead.delete(id); for (const id of gone) { volatile.delete(id); late.delete(id); newest.delete(id); laid.delete(id); } if (gone.length) wire?.postMessage(['gone', gone]);
    const maybe = gone.filter(id => unsure.includes(id)), rest = gone.filter(id => there.includes(id) && !maybe.includes(id)); still([...maybe, ...rest]); /* before the account is asked: the page may be closed in the middle of it */ for (const id of maybe) { owe(id, { gone: true }, 2000); how.set(id, 'maybe'); }
    if (rest.length) await limit(cloudWorks.condemn(rest), 20000).catch(() => {}); let slow = false;
    for (const [i, id] of rest.entries()) { if (rest.length > 1) onStep?.(i + 1, rest.length); try { await limit(cloudWorks.remove(id), slow ? 1500 : 20000); still([id], false); } catch { /* the line stands still, or there is no net: it goes on behind the page */ slow = true; owe(id, { gone: true }, 2000); how.set(id, false); } }
    if (gone.some(id => how.get(id) === true)) { for (const x of full) if (!dead.has(x)) owe(x, { all: true }, 500); full.clear(); } return ids.map(id => how.get(id));
  },
  usage: () => canKeepWorks() ? cloudWorks.usage().catch(() => null) : Promise.resolve(null),
  stored: id => cloudWorks.has(id),
  /** A work that was read a while ago, with what has been changed on it since then, here or in another visit. */
  fresh(w) { const c = cloudWorks.row(w.id); return fresh(c && newer(c, w) ? { ...w, edit: structuredClone(c.edit), at: c.at } : w); },
  about: () => joining ? '' : away ? `現在連不到你的 Claude 帳號，先看得到${DEVICE}裡的。網路好了會自己補上。` : works.keeps() ? '作品存在你的 Claude 帳號裡，跟著這個網頁。只要不分享網頁，就只有你看得到；刪掉網頁，作品也會一起刪掉。' : works.lasting ? inClaude ? `作品存在這個瀏覽器裡，清除網站資料就會不見。喜歡的記得存到${PHONE}。` : `作品只存在${HERE}裡，沒有上傳，別人看不到。${!standalone ? '很久沒打開或清除網站資料，就會不見' : ios ? '刪掉 App，作品也會一起刪掉' : '清除瀏覽器的資料，這裡的也會不見'}，喜歡的記得存到${PHONE}。` : `作品只留到${END}為止。喜歡的記得存到${PHONE}。`
};
/** These were deleted in another tab. works.ongone(is): what the page shows of them goes too (main.js). */
const lose = (ids, is = id => ids.includes(id)) => { for (const id of ids) { dead.add(id); volatile.delete(id); newest.delete(id); laid.delete(id); } tell(true); return works.ongone?.(is); };
if (wire) wire.onmessage = ({ data: [what, ids] }) => { if (what === 'tray') { for (const n of ids) { had.delete(n); over.add(n); } return tray.ongone?.(ids); } const old = [...volatile.keys()]; ids ? lose(ids) : lose([], id => !old.includes(id)); };
/** The page was put away: the back button shows it again as it stood, and iOS puts tabs to sleep. Nobody has told it what was deleted meanwhile, so it looks when it comes back. laid: the works that it has seen in this browser. -> could it look? */
let looking = null; const recall = works.recall = () => looking ||= (async () => { if (!laid.size) return true; const ids = await store(db => ask(db.transaction('works').objectStore('works').getAllKeys())).catch(() => null), lost = ids ? [...laid].filter(id => !ids.includes(id) && !trace.holds(id)) : []; if (lost.length) await lose(lost); return !!ids; })().finally(() => { looking = null; });
if (!framed) { addEventListener('pageshow', e => { if (e.persisted) recall(); }); globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) recall(); }); }
// The person has said yes on another page: that is about what is shot from now on, and here about what this visit has made, where the browser would lose it. Older works of this browser do not leave it without a question: the roll says that they are not stored yet, and has the button for it.
settings.onChange(keys => { if (!keys.includes('cloud')) return; if (wants() !== true) return void unwant(); (works.lasting ? Promise.resolve() : want(performance.timeOrigin)).then(() => works.sync()).catch(() => {}); });
/** The person wants everything of this browser in the account (or all since then): marked in the rows, for the page may end before the turn of the last one comes. */
const want = (since = 0) => store(async db => { const t = db.transaction('works', 'readwrite'), s = t.objectStore('works'); for (const r of await ask(s.getAll())) if (works.lacks(r) && r.created >= since) s.put({ ...r, owed: true }); await done(t); }).catch(() => {});
/** The person has said no: what still waited does not go there with the next yes, which may be said on another phone. */
const unwant = () => { full.clear(); return store(async db => { const t = db.transaction('works', 'readwrite'), s = t.objectStore('works'); for (const r of await ask(s.getAll())) if (r.owed) s.put({ ...r, owed: false }); await done(t); }).catch(() => {}).then(() => { if (canKeepWorks() && cloudWorks.untidy()) works.settle(); }); };
/** Into the row of a work, if it has one. */
async function put(id, patch) { const p = { ...patch }; if (p.thumb instanceof Blob) p.thumb = await raw(p.thumb); await store(async db => { const t = db.transaction('works', 'readwrite'), s = t.objectStore('works'), row = await ask(s.get(id)); if (row) s.put(large({ ...row, ...p })); await done(t); }).catch(() => {}); }
const newer = (a, b) => (a.at || 0) > (b.at || b.created || 0), picOf = r => r.thumb?.buf ? new Blob([r.thumb.buf], { type: r.thumb.type }) : null;
/** newest: id -> what was changed in this visit. It counts at once: the account gets it a little later, and shows the old state until then. */
const newest = new Map(), dated = new WeakSet() /* small pictures that show an older state of their work */, fresh = w => { const p = w && newest.get(w.id); return !p || (p.at && newer(w, p)) ? w : { ...w, ...p, ...(p.edit && { edit: structuredClone(p.edit) }) }; };
const full = new Set(); // refused because the account was full: once more when something has been deleted
const dead = new Set(framed ? local.get('gone', []) : []); // deleted in this visit: the account may still show them for a while. And in an earlier one that ended before the account had heard of it
/** Written down until the account has deleted it too. */
function still(ids, yes = true) { const l = local.get('gone', []), n = yes ? [...new Set([...l, ...ids])] : l.filter(x => !ids.includes(x)); if (n.length !== l.length) local.set('gone', n); }
/** late: id -> what the person's own storage still has to get ({ edit, at, thumb }, all: the work itself, gone: that it was deleted). */
let misses = 0; const owe = (id, p, soon = 10000) => { late.set(id, { ...late.get(id), ...p }); clearTimeout(works.t); if (soon) works.t = setTimeout(works.settle, soon); }; // 0: with the next change, or when the net is back
addEventListener('online', () => { if (late.size || cloudWorks.untidy()) works.settle(); });
const late = new Map(), saving = new Set(), eyes = new Set(), tell = all => eyes.forEach(f => f(all));

/** Photos of the camera that are not developed yet. iOS may end the page while its camera is open, and nobody else has these pictures. The page may be open several times (each tap on a widget opens one more tab), and there is one shelf for all: every photo lies there by a name of its own,
 *  and a page takes away only what it has had in its hands. Who comes later finds the photos of the others too, so what is developed or dropped in one tab goes from the others as well (ongone). Names begin with the time, so the oldest comes first. */
const called = new WeakMap(), had = new Set(), over = new Set() /* another tab has said so */, SHELF = () => IDBKeyRange.bound(['tray', ''], ['tray', '\uffff']); let taken = 0;
export const tray = {
  last: Promise.resolve(), all: [], name: f => called.get(f) || (called.set(f, `${Date.now().toString(36)}-${String(++taken).padStart(5, '0')}-${Math.random().toString(36).slice(2, 7)}`), called.get(f)),
  keep(files) {
    tray.all = files; if (trace.none()) files.forEach(trace.hold); const names = files.map(tray.name), stay = files.filter(f => !trace.holds(f));
    return tray.last = tray.last.then(async () => {
      const gone = [...had].filter(n => !names.includes(n)); for (const n of names) had.add(n);
      try {
        const there = (await store(db => ask(db.transaction('parts').objectStore('parts').getAllKeys(SHELF())))) || [], more = stay.filter(f => !there.some(k => k[1] === tray.name(f))), rows = await Promise.all(more.map(raw));
        if (rows.length || gone.length) await store(async db => { if (stale()) return; const t = db.transaction('parts', 'readwrite'), s = t.objectStore('parts'); if (!trace.none()) rows.forEach((r, i) => s.put({ at: Date.now(), ...r }, ['tray', tray.name(more[i])])); for (const n of gone) s.delete(['tray', n]); await done(t); }); for (const n of gone) had.delete(n);
      } catch { /* no room: they stay in the page */ } if (gone.length) wire?.postMessage(['tray', gone]);
    });
  },
  /** What waits there, not more than `most`, the newest of it; the rest stays for the next visit. */
  async load(most) {
    const [keys, rows] = await store(db => { const s = db.transaction('parts').objectStore('parts'); return Promise.all([ask(s.getAllKeys(SHELF())), ask(s.getAll(SHELF()))]); }).catch(() => null) || [[]]; if (!keys.length) return [];
    if (Date.now() - Math.max(...rows.map(r => r.at)) >= 6 * 3600e3) { await store(async db => { if (stale()) return; const t = db.transaction('parts', 'readwrite'), s = t.objectStore('parts'); for (const k of keys) s.delete(k); await done(t); }).catch(() => {}); return []; } // nobody came back for them: they do not lie here for ever. A tab that is still open has its own in its hands, and puts them back with the next one
    const file = s => new File([s.buf], 'photo.jpg', { type: s.type || 'image/jpeg' }); return rows.flatMap((r, i) => { const n = keys[i][1]; if (!r.shots) { const f = file(r); called.set(f, n); return [[n, f]]; } /* all in one row: as the version before has put them there */ return r.shots.map(s => [n, file(s)]); }).filter(([n]) => !over.has(n)).slice(-most).map(([n, f]) => { had.add(n); return f; });
  }
};
/** What of all this stays in the browser. Only the public page has the switch and the button for it (ui/privacy.js): in Claude the works are the business of the account. */
const passing = new WeakSet(), fleet = new Set(), within = x => typeof x === 'string' ? fleet : passing; // photos (File, Blob) and works (by their ids) that belong to 不留底
export const trace = {
  /** 不留底: what is shot lives in the page only. Nothing of it is written into the browser, so nothing is left when the page is closed. */
  none: () => local.get('blank', false) === true,
  /** What was shot under 不留底 stays that way when it is switched off: it goes with the page. So does what is made of it. */
  hold: x => !!within(x).add(x), holds: x => within(x).has(x),
  /** How many works in this page are like that. */
  held: () => [...volatile.keys()].filter(trace.holds).length + tray.all.filter(trace.holds).length,
  /** What lies there already goes too. false: the browser did not let us. */
  async set(on) { local.set('blank', on); if (!on) return true; for (const x of [...volatile.keys(), ...tray.all]) trace.hold(x); return clear(); },
  /** 全部清掉: works, photos that wait, own films and settings. The page has to be loaded anew after that, and the other tabs do it by themselves. 不留底 stays as it is. */
  async wipe() {
    const none = trace.none(), was = mark; shut = true; try { mark = Math.random().toString(36).slice(2); localStorage.setItem('hp.mark', mark); if (!await clear()) { was === null ? localStorage.removeItem('hp.mark') : localStorage.setItem('hp.mark', was); mark = was; return false; } for (const k of Object.keys(localStorage)) if (k.startsWith('hp.') && k !== 'hp.mark') localStorage.removeItem(k); if (none) localStorage.setItem('hp.blank', 'true'); return true; } catch { return false; } finally { setTimeout(() => { shut = false; }, 5000); }
  }
};
/** Twice: another tab may just have been writing a work, and hears of it a moment later. */
async function clear() { const all = await empty(); if (!all) return false; wire?.postMessage(['gone', null]); await nap(300); return !!await empty(); }
/** Both stores, in one transaction: what was being written before comes first and goes with it. */
const empty = () => store(async db => { const t = db.transaction(['works', 'parts'], 'readwrite'); t.objectStore('works').clear(); t.objectStore('parts').clear(); await done(t); return true; }, true).catch(() => null);
/** Ask the browser not to clear the works, once there is one: Firefox puts that to the person. Harmless when refused. */
let begged = false; const keepStorage = () => { if (framed || begged || trace.none()) return; begged = true; try { navigator.storage?.persist?.().catch(() => {}); } catch { /* not there */ } };
