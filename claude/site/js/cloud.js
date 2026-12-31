// The artifact's own storage, private to the person: small things as documents, a work as one file plus its thumbnail.
// Only there when the page runs in claude.ai; everything returns null or false elsewhere.
import { pack, unpack } from './pack.js';
import { toJpeg, decode } from './develop.js';
import { limit, hanging } from './env.js';
let db = null, assets = null, id = null, opening = null, listed = false; const rows = new Map(), marked = new Map(), unsure = new Set(), LIMIT = 30e6; // listed: rows holds all works of the account, not only those that have come by. marked: to be deleted, id -> its files, see condemn(). unsure: nobody knows whether the row was written
const get = name => Promise.resolve(globalThis.claude?.use?.(name)).catch(() => null), filesOf = v => [v?.thumb, v?.pack, ...(Array.isArray(v?.drop) ? v.drop : [])].filter(Boolean), swept = new Set(), pics = new WeakMap(); // pics: small picture -> the file it is in the account. drop: small pictures that a newer one has taken the place of. Should the page end before they are deleted, the row still knows them. swept: those that are gone for sure
/** Resolves to true once documents can be read and written, to false where there is no account. Throws when it could not be reached. */
export const connect = () => opening ||= (async () => { try { const [d, u] = await Promise.all([get('db'), get('user')]); if (!d || !u) return false; id = await u.id(); if (!id) return false; db = d; assets = await get('assets'); return true; } catch (e) { opening = null; throw e; } })();
export const canKeepWorks = () => !!(db && assets);
export const docs = () => db && db.collection('data/users/' + id);
const list = () => db.collection('data/users/' + id + '/lists/works'), rowAt = id => list().doc(id);
/** What the row says now. An answer that has taken long may be from before the phone went to sleep, and one out of the browser's own memory from an earlier visit: then it is asked again, three times at most. */
async function read(id) { for (let k = 0; ; k++) { const t = Date.now(), s = await limit(rowAt(id).get(), 20000), v = s.data(), old = !!s.metadata?.fromCache; if (k < 2 && (old || Date.now() - t > 10000)) continue; if (old) throw new Error('away'); return v; } }
/** A row is written. claude.ai answers such a request after two minutes and a bit at the latest, if only with a no. Whoever gives it up before that does not know whether it still gets there, and it might come in after a newer one. */
const write = (id, row) => {
  let back; const same = v => v && !v.gone && v.at === row.at && v.pack === row.pack && v.thumb === row.thumb, there = new Promise(yes => { back = async () => { for (let k = 0; k < 4 && hanging.has(back); k++) { if (same(await read(id).catch(() => null))) return yes(); await new Promise(r => setTimeout(r, 2000 << k)); } }; hanging.add(back); }); // the phone slept in the middle of it, and the answer may be lost: does the row say it already? Then nothing can come in later any more
  return limit(Promise.race([rowAt(id).set(row), there]), 140000, true).finally(() => hanging.delete(back));
};
let chain = Promise.resolve(); const inTurn = f => { const p = chain.then(f); chain = p.catch(() => {}); return p; }; // one thing at a time: a phone's upload is thin. Every question in it has an end (limit): one that is never answered would hold up all that comes behind it, for the whole visit
/** Files that nobody needs any more. What the account will not delete now is tried again by itself, for as long as the page is open: such a file has no row, so nobody could ever see it or delete it. */
const trash = new Set(); let broom = 0, mop = 0, tries = 0; const toss = (...files) => { for (const f of files) if (f && !swept.has(f)) trash.add(f); return sweep(); };
async function sweep() { clearTimeout(broom); await Promise.all([...trash].map(f => limit(assets.delete(f), 20000).then(() => { trash.delete(f); swept.add(f); }, () => {}))); clearTimeout(broom); if (trash.size) broom = setTimeout(sweep, Math.min(2000 * 2 ** tries++, 60000)); else tries = 0; }
/** A file on its way. Slow is not dead, and what is on its way cannot be called back: claude.ai itself gives up after four and a half minutes, so this waits a little longer than that. Should the answer come even later, the file goes again, for the next try brings its own. */
async function send(file, type) { const p = assets.upload(file, { type }); try { return await limit(p, 285000, true); } catch (e) { p.then(a => toss(a.id)).catch(() => {}); throw e; } }
/** A small picture, unless it is there already. again: nobody can say whether it still is. -> its file */
async function sendPic(pic, again = false) { const had = pics.get(pic); if (had && !again && !swept.has(had) && !trash.has(had)) return had; const { id } = await send(pic, 'image/jpeg'); pics.set(pic, id); return id; }
/** The files of a work got there, and the row did not: the net went away in between. id -> { big: { id, bytes, n }, small }. The next try takes them, so nothing is sent twice. */
const ready = new Map();
/** Files of a work that no row speaks of and that nobody will use: a small picture that was to take the place of another one, or all of a work that was thrown away or refused while it was being sent. id -> files. They stay on this list until they are gone, so that whoever
 *  deletes the work hears of it when the account would not let them go. */
const stray = new Map(), astray = (id, ...files) => stray.set(id, [...new Set([...stray.get(id) || [], ...files.filter(Boolean)])]);
/** They go. used: those that a row does speak of. -> are they gone? */
async function shed(id, used = []) { const l = (stray.get(id) || []).filter(f => !used.includes(f)); await toss(...l); const left = l.filter(f => trash.has(f)); left.length ? stray.set(id, left) : stray.delete(id); return !left.length; }
/** A work that is to go. Deleting it takes some requests, one after another, so its row is marked at once: nobody sees it any more, and should the page be closed in the middle of it, the next visit does the rest (sync in store.js). Asked at the same time what the row says now, for
 *  another visit may have given it a new small picture. */
async function condemn(id) {
  const had = rows.get(id), files = marked.get(id) || new Set(), note = v => { for (const f of [...filesOf(v), ...stray.get(id) || []]) files.add(f); }; rows.delete(id); marked.set(id, files); note(had);
  const mark = limit(rowAt(id).update({ gone: true }), 30000).catch(() => {}), now = await read(id); note(now); await mark; return had || now ? files : void marked.delete(id); // only the mark is added: what somebody else has written into the row stays there, and a row that is gone stays gone
}

/** At most `n` frames: the reference and those on the table now, evenly spread if they are too many, so that the next visit shows the same part of the sweep. Then rather those between them (for more lenses), each time the one farthest from all that are in. */
function thin(work, n, { subset, plan }) {
  const N = work.frames.length; if (N <= n) return work; const s = new Set([work.analysis?.ref ?? 0]); let a = N, z = 0;
  try { const on = [...new Set(plan(work.analysis, work.edit.motion).views.map(v => v.frame))].sort((x, y) => x - y), k = Math.min(on.length, n - 1); a = on[0]; z = on.at(-1); for (let i = 0; i < k; i++) s.add(on[Math.round(i * (on.length - 1) / Math.max(1, k - 1))]); } catch { /* spread evenly then */ }
  const far = i => s.has(i) ? -1 : Math.min(...[...s].map(j => Math.abs(i - j))) + (i > a && i < z ? 2 : 0); while (s.size < n) s.add([...Array(N).keys()].reduce((x, y) => far(y) > far(x) ? y : x));
  const keep = [...s].sort((x, y) => x - y); return { ...work, frames: keep.map(i => work.frames[i]), analysis: subset(work.analysis, keep) };
}
/** The row was not written: do not leave its files behind. Only the answer got lost and the row is there: all is well. Nobody can say, or it may still get there: a file too many is better than a work without its photos. */
async function clear(e, id, ...files) { const s = await limit(rowAt(id).get(), 20000).catch(() => null), v = s?.data(); if (!s || s.metadata?.fromCache) throw e; if (v && files.some(f => f && (f === v.pack || f === v.thumb))) return; if (e?.message !== 'no answer') { ready.delete(id); await toss(...files); } throw e; }
export const cloudWorks = {
  /** near: what is known already, without asking. */
  async list(near) { if (!near) { const snap = await limit(list().get(), 30000); if (!snap.metadata?.fromCache) { rows.clear(); for (const d of snap.docs) if (!d.data()?.gone) marked.delete(d.id); listed = true; } for (const d of snap.docs) { const v = d.data(); if (marked.has(d.id) || v?.gone) marked.set(d.id, new Set([...marked.get(d.id) || [], ...filesOf(v)])); else if (v && v.pack && typeof v.created === 'number') rows.set(d.id, v); } } return [...rows.values()].map(v => ({ ...structuredClone(v), thumb: v.thumb ? '/_blob/' + v.thumb : null, cloud: true })); },
  /** Resolves to what was stored ({ at, thumb }, or true when it was there already), or to false when it is not wanted any more. may(): is it? Asked when its turn has come, for that may be minutes later. now(): the work as it is by now, or false: it was changed, thrown away or
   *  refused while it was being sent, which takes a while on a phone. */
  save: (work, may, now = () => work) => inTurn(async () => {
    if (unsure.has(work.id)) { const v = await read(work.id); if (v?.pack && !v.gone) rows.set(work.id, v); unsure.delete(work.id); }
    if (rows.has(work.id)) { ready.delete(work.id); return true; } const kit = await import('./engine/plan.js'), had = ready.get(work.id); let w = thin(work, 12, kit), file = null;
    if (!had) for (const [n, side, q] of [[12, 2048, .84], [12, 1800, .8], [10, 1600, .78]]) { w = thin(work, n, kit); const frames = []; for (const f of w.frames) { const k = Math.min(1, side / Math.max(f.w, f.h)); if (f.blob.size < 420000 && k === 1) { frames.push(f); continue; } const b = await decode(f.blob, f.w, f.h, side); frames.push({ ...f, blob: await toJpeg(b, b.width, b.height, q) }); b.close(); } file = await pack({ ...w, frames }); if (file.size < LIMIT) break; }
    if (!await may()) return false; let asked = Date.now(); const still = async () => !!now() && (Date.now() - asked < 10000 || await may() && !!(asked = Date.now()) && !!now()), no = async (...files) => { astray(work.id, ...files); ready.delete(work.id); await shed(work.id); return false; }; // a photo takes a while, and the person may say no meanwhile on another phone
    const big = had?.big || await send(file, 'application/json').then(a => ({ id: a.id, bytes: a.sizeBytes, n: w.frames.length })); ready.set(work.id, { ...had, big }); if (!await still()) return no(big.id, had?.small); const pic = now().thumb, small = pic instanceof Blob && await sendPic(pic).catch(() => null) || had?.small || null; if (had?.small && had.small !== small) toss(had.small); ready.set(work.id, { big, small });
    if (!await still()) return no(big.id, small); const is = now();
    const row = { id: work.id, created: work.created, at: is.at || work.created, kind: work.kind, w: work.w, h: work.h, n: big.n, edit: structuredClone(is.edit), pack: big.id, bytes: big.bytes, thumb: small, ...((is.still || is.thumb !== pic) && { still: true }) }; // still: this picture is not the last one, as in update()
    unsure.add(work.id); await write(work.id, row).catch(e => clear(e, work.id, big.id, small)); unsure.delete(work.id); ready.delete(work.id); rows.set(work.id, row); return { at: row.at, thumb: pics.get(pic) === small && pic };
  }),
  async load(id) { const v = rows.get(id) || (await limit(rowAt(id).get(), 30000)).data(); if (!v || v.gone) return null; rows.set(id, v); const r = await fetch('/_blob/' + v.pack); if (!r.ok) throw new Error('pack ' + r.status); return { ...structuredClone(v), ...unpack(await r.text()) }; },
  has: id => rows.has(id),
  /** Has the account said what is in it? */
  known: () => listed,
  row: id => rows.get(id),
  /** Those that are to go and are not all gone yet, from this visit or from one that was closed in the middle of it. */
  marked: () => [...marked.keys()],
  /** What has been changed on a work, as it is when its turn has come: now(). dated: its small picture shows an older state, the new one is just being made. Does nothing for a work that is not there. Throws when the account cannot be reached. */
  update: (id, now) => inTurn(async () => {
    const had = rows.get(id), look = async () => { const v = await read(id); v && !v.gone ? rows.set(id, v) : rows.delete(id); return v; }; let v = await look(); const { edit, at = Date.now(), thumb, dated } = now(), first = v?.at;
    const over = then => !v?.pack || v.gone || marked.has(id) || (v.at || 0) > (edit ? at : then ?? Infinity); if (over(had?.at)) return void await shed(id, filesOf(v)); // it was thrown away, here or in another visit, or changed later there
    const was = pics.get(thumb), lost = was && !(stray.get(id) || []).includes(was), pic = thumb instanceof Blob && (!was || was !== v.thumb) && !(dated && v.thumb); /* lost: it stood in the row, and somebody has put another one in its place. It may be deleted, or nobody knows of it any more. So it is sent once more, and that one goes */ if (!pic && !(edit && v.at !== at)) return void await shed(id, filesOf(v)); /* all of it went along with the work itself */ let sent = null;
    if (pic) { const since = Date.now(); if (lost) astray(id, was); sent = await sendPic(thumb, lost).catch(e => { if (e?.code !== 'quota_or_state') throw e; return null; /* the account is full: the small picture stays the old one, but what was changed counts */ }); if (sent) astray(id, sent); /* until its row is written */
      if (Date.now() - since > 10000) v = await look(); if (over(first)) return void await shed(id, filesOf(v)); } // on a slow net, or when the phone slept in the middle of it, the other one had time to change or delete it. This must not bring it back, nor take the mark off again
    const next = { ...v, ...(edit ? { edit: structuredClone(edit), at } : {}), thumb: sent || v.thumb }, fresh = sent !== v.thumb && sent, old = [...new Set([...filesOf({ drop: v.drop }), ...stray.get(id) || [], ...(fresh && v.thumb ? [v.thumb] : [])])].filter(f => !swept.has(f) && f !== next.thumb && f !== next.pack); if (old.length) next.drop = old; else delete next.drop; if (sent) delete next.still; else if (edit && v.at !== at) next.still = true; /* its small picture is behind: the light table makes a new one when the work is opened */
    await write(id, next).catch(e => clear(e, id, fresh)); stray.delete(id); rows.set(id, next); await toss(...old);
  }),
  /** Several are to go: all of them are marked before the first one is deleted. */
  condemn: ids => Promise.all(ids.map(id => condemn(id).catch(() => {}))),
  remove: id => inTurn(async () => {
    const half = ready.get(id); if (half) astray(id, half.big.id, half.small); ready.delete(id); const files = await condemn(id); if (!files) { if (!await shed(id)) throw new Error('refused'); return; }
    await Promise.all([...files].map(f => swept.has(f) || limit(assets.delete(f), 30000).then(() => { trash.delete(f); swept.add(f); }))); await limit(rowAt(id).delete(), 30000); marked.delete(id); stray.delete(id); // the photos first: as long as the row is there, they can be found and deleted
  }),
  /** Is there something that lies in the account and belongs to no work? */
  untidy: () => trash.size + ready.size > 0,
  /** wanted(): do works go to the account? No: what has got there without its row goes too, now or as soon as the account can be asked. */
  tidy: wanted => inTurn(async () => {
    clearTimeout(mop); if (trash.size) await sweep(); if (wanted()) return; for (const [id, { big, small }] of [...ready]) { const v = await read(id).catch(() => 0); /* 0: nobody can say */ if (v === 0) continue; ready.delete(id); unsure.delete(id); if (v?.pack !== big.id) await toss(big.id, small); }
    if (ready.size) mop = setTimeout(cloudWorks.tidy, 60000, wanted);
  }),
  async usage() { return (await assets.list()).usage; }
};
