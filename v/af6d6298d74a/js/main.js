// Start, links from the widget (#shoot, #roll, #film-noon, #set-four, #mode-one, #no_universal_links), and going from one screen to the other.
import { h, $, toast } from './ui/dom.js';
import { app, findItem, nextOf, whole, say, works } from './app.js';
import { FilmRenderer } from './film/renderer.js';
import { fonts } from './film/frame.js';
import { Stage } from './ui/stage.js';
import { shootScreen } from './ui/shoot.js';
import { editScreen } from './ui/edit.js';
import { rollSheet } from './ui/roll.js';
import { settings, diary, trace, connectCloud } from './store.js';
import { trouble } from './diag.js';
import { part } from './part.js';
import { pace } from './pace.js';
import { settleIn } from './offline.js';
import { ios, webkit, standalone, framed, MAKE, limit } from './env.js';

/** The ring around what has the focus is for who goes by the keys; only a field that is being written in has it always. Safari on an iPhone draws it around the first button of every sheet that opens, and nobody there has keys. */
const ring = on => document.documentElement.classList.toggle('keys', on); addEventListener('keydown', e => { if (e.key === 'Tab' || !e.target.closest?.('input, textarea')) ring(true); }, true); addEventListener('pointerdown', () => ring(false), true);
const root = $('#app'); let shoot, edit, last = null, busy = false;
for (const t of ['error', 'unhandledrejection']) addEventListener(t, e => { const x = e.reason || e.error || e; if (x?.name === 'AbortError') return; trouble.push(`${x?.name || t} ${x?.message || ''} ${String(x?.stack || '').split('\n')[1] || ''}`.slice(0, 200)); });

/** dark: a photo is on its way there, so the camera stays off. straight: it is developed at once. */
async function showShoot(dark = false, straight = false) { if (root.contains(edit)) await edit.leave(); works.settle(); root.replaceChildren(shoot); await shoot.enter(last || await sample(), { dark, straight }); }
async function showEdit(work, o = {}) { if (o.fresh) await app.batch; /* the roll is changing films: that first */ shoot.leave(); if (root.contains(edit)) await edit.leave(); if (!work.sample) { last = work; asked++; } work.edit = work.sample ? app.startEdit(work) : whole(works.fresh(work).edit); root.replaceChildren(edit); await edit.enter(work, { ...o, rescue }); if (o.fresh && !work.sample) keep(work); }
/** clear: the roll needs the stage, so what is on the light table goes back to the others. */
const roll = () => { shoot.stopLive(); rollSheet({ open: w => showEdit(w), first: () => first(), clear: () => root.contains(edit) && showShoot(), closed: () => setTimeout(() => shoot.back()) /* a work that was tapped is on the table by then */ }); };
/** After works were deleted or changed: what the finder and the pile show. */
let asked = 0, early = true; /* early: the account may still say what was taken last */ async function first(kept = false) {
  const turn = ++asked, list = await works.list(), [w] = list, full = w && await works.load(w.id).catch(() => null); if (turn !== asked) return; const open = root.contains(edit) && edit.work(); last = null;
  if (open && list.some(x => x.id === open.id)) last = open; else if (full?.frames?.length) { full.thumb = w.thumb; full.edit = whole(full.edit); last = full; } shoot.pile(last); // not a second copy of what is on the table
  const show = last || (early && works.joining() ? null : await sample()); if (turn === asked && root.contains(shoot)) await shoot.enter(show, { kept }); // nobody waits for a megabyte of example who has photos of their own
}
/** Deleted in another tab of this browser: it goes from the light table, the finder and the pile of this one too. */
works.ongone = async is => { const open = root.contains(edit) && edit.work(), there = open && !open.sample && is(open.id); if (!there && !(last && is(last.id))) return; for (const d of document.querySelectorAll('dialog[open]')) d.shut?.(); await first(); if (there) await showShoot(); toast('這張已經刪掉了。', 4000); };
/** 不留底, and the page is left for another one. The browser may keep it as it stands and show it again to whoever goes back: without the picture then, and begun anew. Safari's page always (see aside in store.js), unless it holds the only copy of a shot: that goes on, and is seen again when all that was deleted meanwhile is out of it. */
if (!framed) { const anew = () => webkit || trace.none(); addEventListener('pagehide', () => { document.body.hidden = anew(); }); addEventListener('pageshow', async e => { if (e.persisted && anew() && !(works.only() && await limit(works.recall(), 7000).catch(() => false))) location.reload(); else document.body.hidden = false; }); }
/** A marked example so that the finder is not empty on the first day. */
let example; const sample = () => example ||= part('sample').then(m => m.sample()).catch(e => { console.warn(e); return null; });
/** No usable movement in the shot: its best frame still makes a wigglegram through the depth model. */
async function rescue(work) { const f = work.frames[work.analysis?.ref || 0] || work.frames[0]; if (!f.blob) await work.rest; if (trace.holds(work.id)) trace.hold(f.blob); await showShoot(true, !!f.blob); if (f.blob) shoot.single(f.blob); }
/** Works vanish with the page inside claude.ai on an iPhone: offer the person's own storage there, once. */
async function keep(work) {
  await works.known(); if (!works.canAsk() && !works.keeps()) return; await edit.print(); // not before the account has said what was answered in an earlier visit
  const here = () => root.contains(edit) && edit.work() === work;
  if (works.keeps()) return void works.upload(work).catch(e => toast(say(e), 6000));
  const up = $('.edit .finder .note'); if (up) await up.closed; const nap = ms => new Promise(r => setTimeout(r, ms)); await nap(900); while (here() && $('.edit .cap.on')) await nap(200); if (!here()) return; const { note } = await import('./ui/busy.js'); // one thing after the other: a note, the tip for the picture, then this question
  const store = () => works.decide(true, work).catch(() => { /* bring() tries it again */ }).then(() => works.bring()).then(all => all && toast('存好了，到底片匣就找得到。')).catch(e => toast(say(e), 6000));
  if (!here()) return; const q = note('留著以後換底片？', `${MAKE} 會清掉這裡的照片。要把原始畫面存到你的 Claude 帳號嗎？之後拍的也一樣。`, [['保留', store], ['不用', () => works.decide(false), true]]), end = settings.onChange(keys => { if (keys.includes('cloud')) { q.remove(); end(); } }); edit.ask(q); // answered on another page meanwhile: nothing to ask any more
}

/* ---------- links ---------- */
/** What the address asks for: { film } | { mode } | { live } | { roll } | { sets } | { shoot }, or null. It is taken out, so that the same key of the widget works twice. */
function wish() {
  let name = location.hash.slice(1); if (!name) return null; try { name = decodeURIComponent(name); } catch { /* as it is */ }
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* the address is not ours to change */ }
  const film = findItem(/^film-/.test(name) ? name.slice(5) : name), mode = /^mode-(\w+)$/.exec(name)?.[1]; return film ? { film } : mode ? { mode } : name === 'no_universal_links' ? { live: true } : /^(roll|sets|shoot)$/.test(name) ? { [name]: true } : null;
}
async function route(w = wish()) {
  if (!w) return; for (const d of document.querySelectorAll('dialog[open]')) d.shut?.(); if (root.contains(edit)) await showShoot(); if (w.roll) roll(); else if (w.film) shoot.film(w.film); else if (w.mode) shoot.mode(w.mode); else if (w.sets) shoot.sets(); else if (w.live) shoot.finder();
}

/** What a later tap needs, while the net is there: first what comes next (photos are followed by a file to save, a clip has to be read before that), then the rest, each time all files at once.
 *  Ask for a sign of life first and import only then: see part.js. tests/preload.py checks the list. */
const LATER = ['media/mediabunny-lite.min', 'media/hdr', 'media/clip', 'media/rear', 'media/live', 'media/pixels', 'media/mp4', 'media/gif', 'export', 'film/words', 'film/type', 'film/sheets', 'ui/words', 'ui/install', 'ui/qr'];
let stocked = false; async function stock() {
  if (stocked) return; stocked = true;
  const photos = /one|many/.test(shoot.now()), soon = LATER.filter(f => /bunny/.test(f) || /clip|hdr|rear|live/.test(f) !== photos);
  for (const wave of [soon, LATER.filter(f => !soon.includes(f))]) for (let k = 0; k < 7; k++) try {
    await Promise.all(wave.map(f => fetch(new URL(`./${f}.js`, import.meta.url), { method: 'HEAD', cache: 'no-store' }))); await Promise.all(wave.map(part)); break;
  } catch { await new Promise(r => setTimeout(r, 1500 * 2 ** k)); } finally { shoot.ready(0); }
}

async function start(state) {
  app.engine.wake();
  try { sessionStorage.removeItem('late'); } catch { /* see index.html */ }
  if (!FilmRenderer.ok()) { root.replaceChildren(h('p.empty', { style: { padding: '30px' } }, say({ code: 'webgl' }))); return; }
  fonts(); app.stage = new Stage(app.engine); shoot = shootScreen({ open: showEdit, roll, come: showShoot }); edit = editScreen({ back: () => showShoot(), again: () => shoot.again() }); edit.onthumb = t => { if (edit.work() === last) { last.thumb = t; shoot.pile(last); } works.changed(); };
  if (ios && standalone) root.before(h('div.lid')); /* the bar with the clock takes its colour from what is fixed at the top; without that, iOS 26 and 27 are reported to blur the upper edge */ root.replaceChildren(shoot); pace.up(); connectCloud(changed => { if (changed) { app.next = nextOf(settings.get('next', null)); shoot.reload(changed === 'later'); } if (!busy && root.contains(shoot)) shoot.refresh(); if (!last && (works.can() || early)) { early = false; first(true); } works.sync().catch(() => {}); }); setTimeout(() => { if (early) { early = false; if (!last) first(true); } }, 2500); works.onlate = () => toast('剛才沒存到的，現在存進帳號了。');
  const w = state?.work ? null : wish(); if (w?.film) shoot.film(w.film); if (w?.mode) shoot.mode(w.mode); if (w?.sets) shoot.sets(); // before anything is shown
  setTimeout(stock, 1500); // the first picture has the net for itself, but not for ever
  settleIn(new Promise(r => setTimeout(r, 5000)));
  const id = state?.work, again = id && await works.load(id).catch(() => null); if (again?.frames?.length) { const e = whole(state.edit || again.edit); if (JSON.stringify(e) !== JSON.stringify(whole(again.edit))) works.update(id, { edit: e }); again.thumb = null; await showEdit(again); } else await first(true);
  if (w?.roll || w?.live) route(w); addEventListener('hashchange', () => route()); addEventListener('pointerdown', () => { busy = true; }, { once: true });
  setTimeout(stock, 300); document.addEventListener('visibilitychange', () => { if (document.hidden) { settings.hurry(); diary.hurry(); edit.hurry(); works.settle(); shoot.away(); } else { settings.look(); shoot.back(); } });
}
// claude.ai puts a new version into an open page: hand over what is on the table
const hot = globalThis.claude?.hot; hot?.snapshot?.(() => ({ work: root.contains(edit) ? edit.work()?.id : null, edit: root.contains(edit) && edit.touched() ? app.edit : null }));
hot?.ready ? hot.ready(s => { start(s); }) : start(); // not `ready(start)`: claude.ai covers the page until a returned promise settles
