// From what the camera or the library gives to a work that can be edited.
// Work: { id, created, kind: 'video'|'photos'|'single', w, h, frames: [{ blob, w, h, t }], analysis, edit, extra, rest }
// Everybody wants to see it move at once, so the slow parts are done early or late: photos are read and matched while the next one is being
// taken (PhotoSet), and a clip opens when the frames of its first picture are printed. rest: settles when all the others are, too.
// Common options: onStep(name, 0..1), onSight(image, w, h): a first look at the shot, signal.
import { worthKeeping, subset } from './engine/plan.js';
const SMALL = 640, FULL = 2048, LOOK_AT = 48, KEEP = 32, JPEG = .92, MOST = 210e6; // MOST: pixels of one photo. The largest a phone takes has 200 million; a file of some kilobytes can claim any number, and the page dies of it
export class DevelopError extends Error { /** code: 'few' | 'still' | 'match' | 'read' | 'small' */ constructor(code, message, cause) { super(message || code, { cause }); this.code = code; } }
const stop = s => { if (s?.aborted) throw s.reason ?? new DOMException('Aborted', 'AbortError'); };
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fit = (w, h, max) => { const k = Math.min(1, max / Math.max(w, h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };

export function canvasOf(w, h) { return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); }
const kept = new WeakMap(); // Blob -> its bytes, see fresh() in ui/export.js
export async function toJpeg(image, w, h, q = JPEG) {
  const c = canvasOf(w, h), g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, w, h);
  const b = c.convertToBlob ? await c.convertToBlob({ type: 'image/jpeg', quality: q }) : await new Promise(r => c.toBlob(r, 'image/jpeg', q)); c.width = c.height = 1; if (!b) throw new DevelopError('read', 'JPEG'); b.arrayBuffer().then(a => kept.set(b, a), () => {}); return b;
}
async function shrink(image, w, h) { // a small ImageBitmap that can be handed to a worker
  const c = canvasOf(w, h), g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, w, h);
  const b = c.transferToImageBitmap ? c.transferToImageBitmap() : await createImageBitmap(c); return b;
}
/** Decode a stored picture, no larger than max on its long side. */
export async function decode(blob, w, h, max = Infinity) { try { return await bitmap(blob, w, h, max); } catch (e) { const a = kept.get(blob); if (!a) throw e; return bitmap(new Blob([a], { type: blob.type }), w, h, max); } }
async function bitmap(blob, w, h, max) {
  const [W, H] = fit(w, h, max); if (W === w) return createImageBitmap(blob);
  try { const b = await createImageBitmap(blob, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' }); if (b.width === W) return b; b.close(); } catch { /* no resize option here */ }
  const b = await createImageBitmap(blob); try { return await shrink(b, W, H); } finally { b.close(); }
}
/** A picked photo on a canvas, its long side no larger than max. Through <img>: as a bitmap an iPhone photo of 48 megapixels takes 200 MB. */
export async function photo(file, max = FULL) {
  if (/svg/i.test(file.type)) throw new DevelopError('read', file.type); // a drawing is a document: it can hold pages and addresses
  const url = URL.createObjectURL(file), im = new Image();
  try {
    await new Promise((yes, no) => { im.onload = yes; im.onerror = no; im.src = url; }); const W = im.naturalWidth, H = im.naturalHeight; if (!W) throw new Error('empty'); if (W * H > MOST) throw new DevelopError('huge', `${W}x${H}`); const [w, h] = fit(W, H, max), c = canvasOf(w, h), g = c.getContext('2d', { alpha: false }), k = 2 ** Math.round(Math.log2(W / w)); g.imageSmoothingQuality = 'high';
    // iOS reads a JPEG at a half, a quarter … of its size, the one below what is asked for: 24 megapixels would come with 1428 pixels for 2048. So they are read at just their half first
    const half = k > 1 && W / k > w * 1.02 ? canvasOf(Math.ceil(W / k), Math.ceil(H / k)) : null; half?.getContext('2d', { alpha: false }).drawImage(im, 0, 0, half.width, half.height); g.drawImage(half || im, 0, 0, w, h); if (half) half.width = half.height = 1; return c;
  } catch (e) { throw e.code === 'huge' ? e : new DevelopError('read', file.type, e); } finally { im.onload = im.onerror = null; im.src = ''; URL.revokeObjectURL(url); }
}
const spread = (n, k) => n <= k ? [...Array(n).keys()] : Array.from({ length: k }, (_, i) => Math.round(i * (n - 1) / (k - 1)));

/**
 * A sideways sweep on video. open(): the clip from media/clip.js, asked for again when iOS has stopped the decoder because the page was away.
 * onStep: 'read' -> 'align' -> 'print'. first(work): the numbers of the frames that the first picture needs; without it all are printed before the work comes back.
 */
export async function developClip(open, engine, o = {}) {
  for (let again = 0; ; again++) {
    const clip = await open(); let done = null;
    try { done = await sweepOf(clip, engine, o); return done.work; } catch (e) { if (again || o.signal?.aborted || !AWAY.test(e?.code)) throw e; } finally { if (done) done.work.rest = finish(done, clip, open); else clip.close(); }
  }
}
const AWAY = /^(decode|timeout)$/;
/** Resolves when the page is in front of somebody: iOS stops every decoder while it is not. */
export const seen = () => new Promise(r => { if (!document.hidden) return r(); const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
/** The other frames of a clip whose first picture is on screen already. Never fails: a frame that could not be read stays empty. */
async function finish({ work, print }, clip, open) {
  const left = () => work.frames.flatMap((f, i) => f.blob ? [] : [i]); let c = clip; if (left().length) await new Promise(r => setTimeout(r, 400)); // the first picture comes first
  for (let k = 0; k < 4 && left().length; k++) try { c ||= await open(); await print(c, left()); } catch (e) { console.warn('print', e); c?.close(); c = null; await seen(); }
  c?.close(); return !left().length;
}
async function sweepOf(clip, engine, { onStep = () => {}, onSight, first, signal }) {
  const id = newId(), times = clip.frameTimes, n = times.length; if (n < 3) throw new DevelopError('few'); let from = 0, to = n; if (clip.duration > 6) [from, to] = await findSweep(clip, engine, { onStep, signal });
  const pick = spread(to - from, LOOK_AT).map(i => i + from), [w, h] = fit(clip.width, clip.height, FULL), fed = []; let k = 0;
  for await (const f of clip.framesAt(pick, { maxSize: SMALL, signal })) { if (!k) onSight?.(f.image, f.width, f.height); fed.push(engine.feed(id, k++, f.image, pick.length)); onStep('read', k / pick.length); } await Promise.all(fed);
  stop(signal); const a = await engine.analyse(id, { kind: 'video', onProgress: p => onStep('align', p) }); stop(signal); const keep = worthKeeping(a, KEEP); await engine.subset(id, keep);
  const work = { id, created: Date.now(), kind: 'video', w, h, frames: keep.map(i => ({ blob: null, w, h, t: times[pick[i]] })), analysis: subset(a, keep) };
  /** which: numbers of frames, ascending */
  const print = async (c, which, tell) => { let m = 0; for await (const f of c.framesAt(which.map(i => pick[keep[i]]), { maxSize: FULL, as: 'canvas', signal: tell && signal })) { const q = work.frames[which[f.position]]; q.blob = await toJpeg(f.image, w, h); q.t = f.time; f.close(); tell?.(++m / which.length); } };
  const all = keep.map((_, i) => i), need = first && a.ok ? new Set([...await first(work), work.analysis.ref]) : null; await print(clip, need ? all.filter(i => need.has(i)) : all, p => onStep('print', p)); stop(signal); return { work, print };
}
/** The part of a long clip with the longest quick sweep: look at all of it coarsely, take the best 2.5 s. */
async function findSweep(clip, engine, { onStep, signal }) {
  const id = newId(), n = clip.frameTimes.length, pick = spread(n, LOOK_AT); let k = 0;
  for await (const f of clip.framesAt(pick, { maxSize: SMALL, signal })) { await engine.feed(id, k++, f.image, pick.length); onStep('read', k / pick.length / 2); }
  const a = await engine.analyse(id, { kind: 'video' }); engine.forget(id); const t = pick.map(i => clip.frameTimes[i]); if (!a.ok) return [0, n];
  let best = -1, from = 0, to = n;
  for (let i = 0; i < pick.length; i++) for (let j = i + 2; j < pick.length && t[j] - t[i] <= 2.6; j++) { const d = Math.abs(a.s[j] - a.s[i]) - .05 * (t[j] - t[i]) * Math.abs(a.s[pick.length - 1] - a.s[0]); if (d > best) { best = d; from = pick[i]; to = pick[j] + 1; } }
  return best > 0 && to - from > 4 ? [from, to] : [0, n];
}

/**
 * 2 to 12 pictures of one scene from slightly different places, in any order. Each is read as soon as it is laid in, and from the second on the set is
 * matched while the person takes the next one, so that developing it takes no time.
 */
export class PhotoSet {
  constructor(engine) { this.engine = engine; this.cards = new Map(); this.job = null; }
  /** The photos (Blobs) as they lie there now. -> the work of two or more, when it is made, null otherwise or when others were laid in meanwhile. */
  async lay(files) {
    for (const f of [...this.cards.keys()]) if (!files.includes(f)) this.cards.delete(f); for (const f of files) this.card(f).catch(() => { /* said when it is developed */ });
    if (files.length < 2) return void this.drop(); const j = this.start(files); try { const w = await j.done; return this.job === j ? w : null; } catch { return null; }
  }
  /** The finished work, at once when it was made meanwhile. onStep: 'read' -> 'align' */
  async work(files, { onStep = () => {}, onSight, signal } = {}) {
    const j = this.start(files); if (!j.ready) this.card(files.at(-1)).then(c => j.ready || onSight?.(c.small, c.w, c.h), () => {}); j.tell = onStep; const off = new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason), { once: true }));
    try { return await Promise.race([j.done, off]); } catch (e) { if (this.job === j) this.job = null; throw e; }
  }
  /** Forget it all; the work that was made of it lives on. */
  clear() { this.cards.clear(); this.job = null; }
  drop() { if (this.job) this.engine.forget(this.job.id).catch(() => {}); this.job = null; }
  start(files) {
    if (this.job && !this.job.bad && this.job.files.length === files.length && files.every((f, i) => f === this.job.files[i])) return this.job; this.drop();
    const j = this.job = { id: newId(), files: [...files], tell: null }; j.done = this.make(j); j.done.then(() => { j.ready = true; }, () => { j.bad = true; }); return j;
  }
  card(file) { let c = this.cards.get(file); if (!c) { c = this.turn = (this.turn || Promise.resolve()).catch(() => {}).then(() => read(file)); this.cards.set(file, c); c.catch(() => this.cards.delete(file)); } return c; } // one after the other: a big photo takes a lot of memory
  async make(j) {
    const { engine } = this, { id, files } = j, frames = [], here = () => { if (this.job !== j) throw new DOMException('Aborted', 'AbortError'); }; let w = 0, h = 0;
    for (const [i, file] of files.entries()) { let c = await this.card(file); here(); if (!w) [w, h] = [c.w, c.h]; if (c.w !== w || c.h !== h) c = await like(c, w, h); await engine.feed(id, i, await createImageBitmap(c.small)); frames.push({ blob: c.blob, w, h, t: i }); j.tell?.('read', (i + 1) / files.length); here(); }
    const analysis = await engine.analyse(id, { kind: 'photos', onProgress: p => j.tell?.('align', p) }); return { id, created: Date.now(), kind: 'photos', w, h, frames, analysis };
  }
}
const cardOf = async c => { const { width: w, height: h } = c, [sw, sh] = fit(w, h, SMALL), small = canvasOf(sw, sh), g = small.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, sw, sh); const blob = await toJpeg(c, w, h); c.width = c.height = 1; return { w, h, small, blob }; };
const read = async file => cardOf(await photo(file));
/** Another shape than the first of the set (the phone was turned): cut to it. */
async function like({ blob }, w, h) { const b = await createImageBitmap(blob), k = Math.max(w / b.width, h / b.height), c = canvasOf(w, h), g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(b, (w - b.width * k) / 2, (h - b.height * k) / 2, b.width * k, b.height * k); b.close(); return cardOf(c); }

/** One photo: a depth map takes the place of the movement. onStep: 'model' (first time only) -> 'depth'. */
export async function developSingle(file, { onStep = () => {}, onSight, signal, fine } = {}) {
  const { start, depthOf } = await import('./depth/single.js'); start(); const c = await photo(file), w = c.width, h = c.height; stop(signal); onSight?.(c, w, h); const jpeg = toJpeg(c, w, h), rgba = c.getContext('2d').getImageData(0, 0, w, h).data; c.width = c.height = 1; jpeg.catch(() => {});
  const [extra, blob] = await Promise.all([depthOf(rgba, w, h, { onStep, signal, fine }), jpeg]); stop(signal); return { id: newId(), created: Date.now(), kind: 'single', w, h, frames: [{ blob, w, h, t: 0 }], analysis: null, extra };
}

/** Pictures the live camera caught: [{ image (ImageBitmap or canvas) | blob, w, h, t }] in time order. */
export async function developShots(shots, engine, { onStep = () => {}, onSight, signal } = {}) {
  shots = await Promise.race([shots, new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason), { once: true }))]); stop(signal); // from the finder they come while the last ones are still being packed
  if (shots.length < 3) throw new DevelopError('few'); const id = newId(), pick = spread(shots.length, LOOK_AT), [w, h] = fit(shots[0].w, shots[0].h, FULL); let k = 0;
  for (const i of pick) { stop(signal); const s = shots[i], [sw, sh] = fit(w, h, SMALL), b = s.blob ? await decode(s.blob, s.w, s.h, SMALL) : await shrink(s.image, sw, sh); if (!k) onSight?.(b, b.width, b.height); await engine.feed(id, k++, b, pick.length); onStep('read', k / pick.length); }
  const a = await engine.analyse(id, { kind: 'video', onProgress: p => onStep('align', p) }); stop(signal); const keep = worthKeeping(a, KEEP), frames = []; await engine.subset(id, keep);
  for (const i of keep) { const s = shots[pick[i]]; frames.push({ blob: s.blob || await toJpeg(s.image, w, h), w, h, t: s.t }); onStep('print', frames.length / keep.length); }
  return { id, created: Date.now(), kind: 'video', w, h, frames, analysis: subset(a, keep) };
}

/** What to tell the person about a finished work: '' | 'flat' (no match) | 'still' (camera hardly moved) | 'turned' (turned instead of moved) | 'small' (tiny picture) */
export function verdict(work) {
  if (work.kind === 'single') return Math.min(work.w, work.h) < 600 ? 'small' : ''; const a = work.analysis; if (!a.ok) return 'flat';
  const part = a.parallax * a.F / Math.min(a.w, a.h); if (part < .012) { const xs = a.obs.map(o => { if (!o) return 0; const v = []; o.forEach((q, j) => { if (q) v.push(q.x - a.pts[j].x); }); v.sort((x, y) => x - y); return v[v.length >> 1] || 0; }); return Math.max(...xs) - Math.min(...xs) > .08 ? 'turned' : 'still'; }
  return Math.min(work.w, work.h) < 600 ? 'small' : '';
}
