// The picture itself: one canvas, one renderer, one player, shared by all screens.
import { h, clamp } from './dom.js';
import { Player } from '../player.js';
import { FilmRenderer } from '../film/renderer.js';
import { resolve } from '../film/looks.js';
import { geometry, paintOverlay, widthFor, fonts } from '../film/frame.js';
import { cropFor, identityPlan } from '../engine/plan.js';
import { decode, canvasOf } from '../develop.js';
import { SMOOTH } from '../motion.js';
import { singlePlan, SingleViews } from '../depth/single.js';

export const planOptions = (work, edit) => {
  const m = edit.motion, geo = geometry(edit.layout, work.w / work.h, 1080), sweep = work.kind === 'video';
  return { count: m.count, strength: m.strength ?? null, at: m.at ?? null, spot: m.spot || null, aspect: geo.pic.w / geo.pic.h, zoom: edit.layout.zoom || 1, centre: edit.layout.centre || null, every: !sweep };
};

/** The iPhone is set to 減少動態效果: nothing starts to move by itself. */
export const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Stage {
  constructor(engine) {
    this.engine = engine; engine.onreset = () => { if (this.work) this.warm(this.work, this.turn); }; this.canvas = h('canvas', { 'aria-hidden': 'true' }); this.wait = h('p.painting', { role: 'status', hidden: true }, h('i'), h('span', '正在畫其他視角')); this.el = h('div.stage', this.canvas, this.wait); this.turn = 0; this.edition = 0; this.work = null; this.paused = quiet; this.make();
    document.addEventListener('visibilitychange', () => { const r = this.renderer; if (document.hidden) { if (performance.now() - r.fed < 500) r.stale = true; return; } if (r.lost || !this.work || this.asleep) return; if (r.stale) { r.stale = false; this.open(this.work, this.edit).catch(() => {}); } else if (this.plan) { r.forget(); this.player.redraw(); } });
    new ResizeObserver(() => { cancelAnimationFrame(this.sizing); this.sizing = requestAnimationFrame(() => this.resize()); }).observe(this.el);
  }
  make() {
    this.renderer = new FilmRenderer(this.canvas); this.player ? (this.player.r = this.renderer) : (this.player = new Player(this.renderer));
    this.renderer.onLost = () => setTimeout(() => this.revive(), 250); // the phone took the graphics memory away (app in the background)
  }
  async revive() {
    const c = h('canvas', { 'aria-hidden': 'true' }); this.canvas.replaceWith(c); this.canvas = c; try { this.make(); } catch { return void setTimeout(() => this.revive(), 1500); }
    if (this.asleep) { this.lost = true; this.plan = null; return this.player.pause(); } // behind the phone's camera: again() sees to it
    const { work } = this; for (let i = 0; i < 6 && work && this.work === work; i++) try { await this.open(work, this.edit); return; } catch { await new Promise(r => setTimeout(r, 1500)); } // what it needs may have gone with the graphics
    if (work && this.work === work) this.ongone?.(work);
  }

  /** Run the loop, unless the person has stopped it. */
  play() { if (!this.paused) this.player.play(); }

  /** The phone's camera is about to open: it needs the memory. Whatever is still being painted waits until again(), or until something else is wanted. */
  rest() { this.asleep = true; this.single?.rest(); addEventListener('pointerdown', () => this.again(), { once: true, capture: true }); } // an older iOS does not say that its camera was closed
  /** It was closed without a picture. */
  again() { if (this.asleep) this.update(this.edit).then(() => { if (this.plan) this.play(); }).catch(() => {}); }

  /** It is another picture from now on: what was made from the one before is out of date. */
  touch() { this.edition++; this.onedition?.(); }

  /** Whatever changes the picture goes through here, so that others can wait for its end. */
  track(p) { const q = this.pending = Promise.allSettled([this.pending, p]).then(() => { if (this.pending === q) this.pending = null; }); return p; }
  /** Settles when the picture stands as the newest edit wants it. */
  async calm() { while (this.pending) await this.pending; }

  /** Show a work. Its frames are decoded as they are needed. */
  open(work, edit) { return this.track(this.show(work, edit)); }
  async show(work, edit) {
    const turn = ++this.turn; this.asleep = this.lost = false; this.touch(); this.player.pause(); this.renderer.dropSources(); this.work = work; this.edit = structuredClone(edit); this.plan = null; this.shown = null; this.single?.dispose(); this.single = work.kind === 'single' ? new SingleViews(work) : null;
    this.renderer.setRecipe(resolve(edit.look, edit.adj)); this.wait.hidden = true; if (this.single) await this.flat(turn); await this.replan(turn); if (turn !== this.turn) return false; this.play(); this.warm(work, turn); return true;
  }
  /** One photo: the photo itself stands there at once, the other viewpoints follow. */
  async flat(turn) {
    const { work, edit } = this, b = await decode(work.frames[0].blob, work.w, work.h, 1600); if (turn !== this.turn) return b.close(); const geo = geometry(edit.layout, work.w / work.h, 1080), p = singlePlan(work, edit.motion, { aspect: geo.pic.w / geo.pic.h, zoom: edit.layout.zoom || 1, centre: edit.layout.centre || null });
    this.renderer.setSource('flat', b); b.close(); this.plan = { ...p, views: [{ ...p.views[0], t: 0, frame: 'flat' }] }; this.renderer.setPlan(this.plan); this.lay(); this.player.setLoop(1, edit.motion);
  }
  /** The subject lock needs the small frames; a work from the roll brings them back in the background. When an import is cancelled meanwhile the engine starts afresh: then once more. */
  async warm(work, turn) {
    if (work.kind === 'single' || this.warming === turn) return; this.warming = turn;
    for (let i = 0; i < 3 && turn === this.turn; i++) try {
      if (await this.engine.has(work.id)) break; await work.rest;
      for (const [k, f] of work.frames.entries()) { await this.engine.feed(work.id, k, await decode(f.blob, f.w, f.h, 640)); if (turn !== this.turn) return void (this.work?.id === work.id || this.engine.forget(work.id)); }
      if (await this.engine.adopt(work.id, work.analysis)) { if (turn === this.turn) await this.track(this.replan(turn)); break; }
    } catch (e) { if (e?.name !== 'AbortError') break; /* the picture is fine without */ }
    if (this.warming === turn) this.warming = null;
  }
  /** change: { look | adj | motion | layout } as far as it changed. draft: a slider is still moving. */
  update(edit, o) { return this.track(this.change(edit, o)); }
  async change(edit, { draft = false } = {}) {
    const was = this.edit, same = (a, b) => JSON.stringify(a) === JSON.stringify(b); const slept = this.asleep && this.single; this.edit = structuredClone(edit); this.asleep = false; if (!this.work) return; if (this.lost) return this.show(this.work, edit); if (!same(was, edit)) this.touch();
    if (!same([was.look, was.adj], [edit.look, edit.adj]) || (!draft && this.drafted)) { this.drafted = draft; this.renderer.setRecipe(resolve(edit.look, edit.adj), { draft }); if (was.look !== edit.look && edit.layout.border !== 'none') this.lay(); this.player.redraw(); }
    if (slept || !same(was.motion, edit.motion) || !same(was.layout, edit.layout)) await this.replan(this.turn);
  }
  async replan(turn) {
    if (turn !== this.turn) return; // an opening that was overtaken ends late: it must not push the newest one aside
    const { work, edit } = this, geo = geometry(edit.layout, work.w / work.h, 1080), aspect = geo.pic.w / geo.pic.h, ask = this.asked = {};
    const p = work.kind === 'single' ? singlePlan(work, edit.motion, { aspect, zoom: edit.layout.zoom || 1, centre: edit.layout.centre || null }) : await this.planOf(work, edit);
    if (!p || turn !== this.turn || ask !== this.asked) return;
    if (this.asleep && this.single) return; if (this.single && this.plan && this.single.missing(p).length) { this.wait.hidden = false; if (p.edge > (this.plan.edge || 0)) { this.plan = { ...this.plan, crop: p.crop, edge: p.edge }; this.renderer.setPlan(this.plan); } } // more depth needs a tighter frame, before the new views come
    let there; try { there = await this.sources(p, turn, ask); } finally { if (ask === this.asked) this.wait.hidden = true; } if (turn !== this.turn || ask !== this.asked || there === false) return;
    if (JSON.stringify(p) !== JSON.stringify(this.plan)) this.touch(); this.plan = p; this.renderer.setPlan(p); this.lay(); const keep = new Set(p.views.map(v => v.frame)); if (this.single || this.renderer.sources.size > Math.max(10, keep.size + 4)) this.renderer.dropSources([...keep]); this.player.setLoop(p.views.length, edit.motion); this.onplan?.(p); if (work.analysis?.ok && p.moved === undefined) this.warm(work, turn); // the engine has let its small frames go
  }
  /** A cancelled import restarts the engine and takes a plan that was on its way with it: ask again. */
  async planOf(work, edit) { const o = planOptions(work, edit); for (let i = 0; ; i++) try { return await this.engine.plan(work.id, o, work.analysis); } catch (e) { if (i > 1 || e?.name !== 'AbortError') throw e; } }
  /** Bring the frames of a plan onto the graphics card. */
  async sources(p, turn, ask, renderer = this.renderer, max = p.views.length > 8 ? 1280 : 2048) {
    const need = [...new Set(p.views.map(v => v.frame))].filter(f => { const s = renderer.sources.get(f); return !s || Math.max(s.w, s.h) < Math.min(max, Math.max(this.work.w, this.work.h)); }); // a smooth swing leaves small ones
    if (this.single) return this.single.fill(p, renderer, () => turn === this.turn && ask === this.asked);
    const { frames, rest } = this.work; if (need.some(f => !frames[f].blob)) { await rest; if (need.some(f => !frames[f].blob)) throw Object.assign(new Error('frame'), { code: 'decode' }); } // a clip is on screen before all of its frames are printed
    for (let i = 0; i < need.length; i += 3) { const part = await Promise.all(need.slice(i, i + 3).map(async f => [f, await decode(this.work.frames[f].blob, this.work.w, this.work.h, max)])); for (const [f, b] of part) { if (turn === this.turn && ask === this.asked) renderer.setSource(f, b); b.close(); } if (turn !== this.turn || ask !== this.asked) return; }
  }
  /** Size of the canvas on this screen, border and date. */
  lay() {
    if (!this.work) return; const box = this.el.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1), { edit, work } = this, shape = geometry(edit.layout, work.w / work.h, 1080), k = Math.min(box.width / shape.width, box.height / shape.height); if (!(k > 0)) return;
    const css = [shape.width * k, shape.height * k]; this.canvas.style.width = css[0] + 'px'; this.canvas.style.height = css[1] + 'px';
    const geo = geometry(edit.layout, work.w / work.h, Math.min(1080, Math.round(css[0] * dpr))); this.box = [box.width, box.height].join(); this.geo = geo; this.renderer.setLayout({ ...geo, overlay: overlayOf(geo, edit) }); this.player.redraw();
  }
  resize() { const b = this.el.getBoundingClientRect(); if (this.work && this.plan && [b.width, b.height].join() !== this.box) this.lay(); else if (!this.work && this.sight) this.proof(null, this.sight.edit); }

  /**
   * The finished views at another size, for a file: { width, height, count, motion, view(k) -> { rgba, width, height, flipY }, close() }. The loop on
   * screen goes on meanwhile. view() throws 'changed' when the picture is not the one any more that this was opened for. bare: the photo only.
   */
  async darkroom(short, { bare = false } = {}) {
    await fonts(); await this.calm(); const { work, plan, renderer, edition, single } = this; if (!plan) throw new Error('no picture'); if (this.drafted) { this.drafted = false; renderer.setRecipe(resolve(this.edit.look, this.edit.adj)); this.player.redraw(); }
    const { pic } = this.geo, edit = bare ? { ...this.edit, layout: { ...this.edit.layout, border: 'none', date: { on: false } } } : this.edit, shot = work.w / work.h, geo = bare ? geometry({ border: 'none', aspect: 'shot' }, pic.w / pic.h, pic.w < pic.h ? short : short * pic.w / pic.h) : geometry(edit.layout, shot, widthFor(edit.layout, shot, short));
    const room = renderer.side({ ...geo, overlay: overlayOf(geo, edit) }), same = () => { if (this.edition !== edition || this.renderer !== renderer) throw Object.assign(new Error('changed'), { code: 'changed' }); };
    return { width: geo.width, height: geo.height, count: plan.views.length, motion: edit.motion, look: edit.look, date: this.edit.layout.date, edition,
      view: async k => { const f = plan.views[k].frame, sharp = !single && (plan.views.length > 8 || !renderer.hasSource(f)) ? await decode(work.frames[f].blob, work.w, work.h, 2048) : null; try { same(); return room.read(k, sharp); } finally { sharp?.close(); } }, // a smooth swing has too many frames to keep them all in full size
      close: () => { if (this.renderer === renderer) room.close(); } };
  }

  /** What is on screen now as an ordinary canvas. */
  still() { const c = canvasOf(this.canvas.width, this.canvas.height); this.renderer.draw(Math.max(0, this.player.now)); c.getContext('2d', { alpha: false }).drawImage(this.canvas, 0, 0); return c; }

  /** A point of the picture (0..1 of the canvas) as a spot of the reference frame, for "this is my subject". */
  spotAt(u, v) {
    const { geo, plan: p } = this; if (!p) return null; const x = (u * geo.width - geo.pic.x) / geo.pic.w, y = (v * geo.height - geo.pic.y) / geo.pic.h; if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    const w0 = 1 - p.rho0 * p.base[2], rx = (p.crop.cx + (x * 2 - 1) * p.crop.hw) * w0 + p.rho0 * p.base[0], ry = (p.crop.cy + (y * 2 - 1) * p.crop.hh) * w0 + p.rho0 * p.base[1]; return { x: clamp(rx * p.F / p.w + .5, .03, .97), y: clamp(ry * p.F / p.h + .5, .03, .97) };
  }
  /** A shot that is still being worked on, in the film that is loaded: one untouched view. Without a picture: the one before, in another film. */
  proof(image, edit) {
    const s = image ? { w: image.width, h: image.height } : this.sight; if (!s) return; if (image) { this.single?.rest(); ++this.turn; this.touch(); this.player.pause(); this.work = null; this.plan = null; this.renderer.dropSources(); this.renderer.setSource(0, image); this.wait.hidden = true; } this.sight = s; s.edit = edit;
    const box = this.el.getBoundingClientRect(), shape = geometry(edit.layout, s.w / s.h, 1080), k = Math.min(box.width / shape.width, box.height / shape.height); if (!(k > 0)) return; this.canvas.style.width = shape.width * k + 'px'; this.canvas.style.height = shape.height * k + 'px';
    const geo = geometry(edit.layout, s.w / s.h, Math.min(1080, Math.round(shape.width * k * Math.min(3, devicePixelRatio || 1)))); this.renderer.setPlan(identityPlan(s.w, s.h, { aspect: geo.pic.w / geo.pic.h })); this.renderer.setRecipe(resolve(edit.look, edit.adj)); this.renderer.setLayout({ ...geo, overlay: overlayOf(geo, edit) }); this.renderer.draw(0);
  }
  /** The live camera in the finder: one untouched view with the film on it. */
  live(video, edit) {
    this.sight = null; ++this.turn; this.touch(); this.player.pause(); this.work = null; this.plan = null; this.renderer.dropSources(); const w = video.videoWidth, vh = video.videoHeight, wide = w > vh, r = wide ? 4 / 3 : 3 / 4; if (!w) return; this.liveEdit = edit; this.livePlan = identityPlan(w, vh, { aspect: r }); this.renderer.setPlan(this.livePlan); this.renderer.setRecipe(liveRecipe(edit)); const geo = geometry({ aspect: wide ? '4:3' : '3:4', border: 'none' }, r, 540); this.renderer.setLayout({ ...geo, overlay: null });
    const box = this.el.getBoundingClientRect(), k = Math.min(box.width / geo.width, box.height / geo.height); this.canvas.style.width = geo.width * k + 'px'; this.canvas.style.height = geo.height * k + 'px'; this.liveKey = this.liveShape(video);
  }
  liveShape(video) { return [video.videoWidth, video.videoHeight, this.el.clientWidth, this.el.clientHeight].join(); }
  /** The phone may be turned while the finder is open: then the camera's picture changes its shape, and the page too. */
  liveFrame(video) { if (this.liveShape(video) !== this.liveKey || !this.renderer.plan /* a new one: the phone took the graphics memory away */) this.live(video, this.liveEdit); try { this.renderer.setSource(0, video); this.renderer.draw(0); } catch { /* the stream just stopped */ } }
  liveLook(edit) { this.liveEdit = edit; this.renderer.setRecipe(liveRecipe(edit)); }

  /** Always four small finished pictures side by side, for the roll. */
  async thumb(w = 240) {
    const { renderer: r, geo, plan } = this; if (!plan) return null; const n = 4, hh = Math.round(w * geo.height / geo.width), c = canvasOf(w * n, hh), g = c.getContext('2d', { alpha: false });
    for (let i = 0; i < n; i++) { if (!r.draw(Math.round(i * (plan.views.length - 1) / (n - 1)))) return null; g.drawImage(this.canvas, w * i, 0, w, hh); } this.player.redraw();
    return c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: .82 }) : new Promise(r => c.toBlob(r, 'image/jpeg', .82));
  }
}
const liveRecipe = edit => { const r = resolve(edit.look, edit.adj); return { ...r, dust: 0, lens: 0, leak: 0, chroma: 0 }; };
/** Border and date as a canvas, or null when there is nothing to draw. */
export function overlayOf(geo, edit) {
  if (edit.layout.border === 'none' && !edit.layout.date?.on) return null; const c = canvasOf(geo.width, geo.height); paintOverlay(c.getContext('2d'), geo, { layout: edit.layout, look: edit.look }); return c;
}
export { SMOOTH, cropFor };
