// One photo: how far away everything is comes from a small network (25 MB of numbers), the other viewpoints are painted. Both in workers that can be made ready ahead of time.
import { identityPlan, cropFor, pivotDepth, place } from '../engine/plan.js';
import { percentile } from '../engine/image.js';
import { SMOOTH } from '../motion.js';
import { decode, canvasOf } from '../develop.js';
import { facts as log, times } from '../env.js';
import { normalise } from './wiggle3d.js';
import { numbers, waiting, tell, hurry, letGo } from './numbers.js';
const SIDE = 1600, TIERS = [.03, .045], file = f => new URL('./' + f, import.meta.url), now = () => performance.now();
/** Errors carry a code that the page has words for. What really happened is their cause. */
const fail = (e, code = 'depth') => typeof e?.code === 'string' ? e : Object.assign(new Error(code, { cause: e }), { code });

/* ---------- workers ---------- */
/** A worker that answers. end(): stops it and gives its memory back; whoever still waits for an answer hears of it. */
class Hand {
  constructor(kind, turn = 0) {
    const own = (navigator.serviceWorker?.controller ? kind : '') + (turn || ''); // two that start at the same moment under one address share a request in WebKit, and then sw.js does not serve the second one: its parts would come from the net, and without a net not at all
    this.port = new Worker(file('worker.js' + (own && '?' + own)), { type: 'module' }); this.open = new Map(); this.n = 0; this.port.onerror = this.port.onmessageerror = e => { e.preventDefault?.(); this.end(e.message || 'no worker'); };
    this.port.onmessage = ({ data: m }) => { const o = this.open.get(m.id); if (!o) return; if ('progress' in m) return o.step(m.progress); this.open.delete(m.id); m.error ? o.no(fail(m.error)) : o.yes(m); };
  }
  ask(op, m = {}, move = [], step = () => {}) { return new Promise((yes, no) => { if (this.over) return no(this.over); this.open.set(++this.n, { yes, no, step }); this.port.postMessage({ ...m, op, id: this.n }, move); }); }
  end(why = 'gone') { this.over ||= fail(why); this.port.terminate(); for (const o of this.open.values()) o.no(this.over); this.open.clear(); }
}
const code = {}; let slow = false, turn = 0; // code: compiled modules, what the engine has made of them stays for the next worker. slow: the last time one half waited more than it worked. turn: how often a request was never answered
const make = {
  async net(h) { code.net = (await h.ask('net', { code: code.net, pair: !slow && navigator.hardwareConcurrency !== 1 })).code; },
  async easel(h) { code.easel = (await h.ask('paint', { code: code.easel })).code; }
};
/** One worker of each kind, standing by or on the way to it: its scripts are there (claude.ai lets no browser keep them, so each is a trip to the server), but none of its memory. Whoever takes it ends it.
 *  Now and then the net swallows a request, and nobody ever hears of it: whose scripts are not there after some seconds is given up, and another asks for them. Under a new address, since a browser hangs a second request for a file on to the first. */
const ready = {}, get = kind => ready[kind] ||= (() => {
  let hand = new Hand(kind, turn), over = false; const p = (async () => {
    for (;;) {
      const h = hand; let left = 10 * (turn + 1), silent = false; const dog = setInterval(() => { if (!left--) { silent = true; turn++; h.end('silent'); } }, 1000); // counted, not measured: a page that iOS has stopped meanwhile starts where it was
      try { await make[kind](h); return h; } catch (e) { h.end(e); if (silent && !over && turn < 5) { hand = new Hand(kind, turn); continue; } if (ready[kind] === p) delete ready[kind]; throw e; } finally { clearInterval(dog); }
    }
  })(); p.end = why => { over = true; hand.end(why); }; p.catch(() => { /* whoever takes it hears of it */ }); return p;
})(), take = kind => { const p = get(kind); delete ready[kind]; return p; };
/** The numbers go into the network's worker, 100 MB with everything around them. calm: nobody waits yet, there is time to rehearse */
const fill = (p, calm = false) => p.full ||= (async () => {
  try { const [h, n] = await Promise.all([p, numbers()]); await h.ask('numbers', { numbers: n, calm: calm && !waiting.size }); return h; } catch (e) { if (ready.net === p) delete ready.net; p.end(e); throw e; }
})();
let rest = 0, nap = false, tried = null, near = false, busy = 0; // tried: the code has run once in this visit, near: a photo is being read, busy: one is being worked on
const quit = () => { for (const [k, p] of Object.entries(ready)) { delete ready[k]; p.end(); } };
/** Gets what takes long for one photo: the numbers, code that the engine has run once, and workers that stand by. None of them holds much memory then: the phone's camera is about to open, and a page
 *  that iOS stops meanwhile for its memory never gets the photo. As often as you like; it never throws. */
export function warm() {
  if (near || busy) return; clearTimeout(rest); // never two networks at once
  rest = setTimeout(cool, 600e3);
  try {
    if (tried) { numbers().catch(() => {}); get('net').catch(() => {}); get('easel').catch(() => {}); return; }
    const net = get('net'), easel = get('easel'), over = (k, p) => () => { if (ready[k] === p && !near) { delete ready[k]; p.end(); get(k).catch(() => {}); } }; // each on its own: the painter does not wait for the 25 MB
    tried = Promise.all([fill(net, true).then(over('net', net)), easel.then(h => h.ask('rehearse')).then(over('easel', easel))]).catch(() => { tried = null; });
  } catch { /* no workers: depthOf will say so */ }
}
/** A photo is being read: the network's worker takes its numbers beside that. */
export function start() { near = true; clearTimeout(rest); rest = setTimeout(cool, 60e3); try { fill(get('net')).catch(() => {}); get('easel').catch(() => {}); } catch { /* the same */ } }
/** Gives the memory back. A download that has begun goes on. */
export function cool() { near = false; clearTimeout(rest); quit(); letGo(); }
globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) { if (nap) setTimeout(() => { if (!document.hidden) warm(); }, 1000); nap = false; } else if (ready.net) { cool(); nap = true; } }); // in the background a page with less memory lives longer. On iOS 18 a fetch that begins right when the page comes back often dies: so a moment later

/** rgba (is transferred) -> { disp: Uint16Array (0 = far, 65535 = near), dw, dh }. onStep: 'model' while the numbers are on their way, then 'depth'. fine: how closely the network looks, as the side of a square of so many points */
export async function depthOf(rgba, w, h, { onStep = () => {}, signal, fine = 392 } = {}) {
  signal?.throwIfAborted(); near = false; busy++; clearTimeout(rest); const t0 = now(), hands = [], hold = kind => { const p = take(kind); hands.push(p); return p; }, off = new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason), { once: true })), or = p => Promise.race([p, off]);
  const k = fine / Math.sqrt(w * h) / 14, pw = Math.max(8, Math.round(w * k)), ph = Math.max(8, Math.round(h * k)), dw = pw * 14, dh = ph * 14, q = Math.min(1, SIDE / Math.max(w, h)), size = { w: Math.max(2, Math.round(w * q)), h: Math.max(2, Math.round(h * q)) }; let done = false; waiting.add(onStep); tell(); hurry();
  try {
    const net = fill(hold('net')), easel = hold('easel'), look = easel.then(e => e.ask('photo', { rgba, w0: w, h0: h, ...size, dw, dh, see: true }, [rgba.buffer])); look.catch(() => { /* heard of below */ });
    const n = await or(net), { input } = await or(look), t1 = now(), d = await or(n.ask('depth', { input, ph, pw }, [input.buffer], p => onStep('depth', p))), extra = { disp: Uint16Array.from(normalise(d.disp), v => v * 65535), dw, dh }, s = facts(extra), e = await easel;
    e.size = size; e.ask('map', { disp: s.d, tier: TIERS[1], auto: s.auto }).catch(() => { /* the first view will tell */ }); s.easel = e; setTimeout(() => { if (s.easel === e) { s.easel = null; e.end(); } }, 60e3); done = true; // whoever shows the work takes the painter over
    slow = d.late > .5; const ms = Math.round(now() - t1); times.depth = { ms, fine }; log['最近的單張'] = `${dw}×${dh}，等 ${Math.round(t1 - t0)} ms，判斷遠近 ${ms} ms，${d.pair ? `兩個核心，互等 ${Math.round(d.late * 100)}%` : '一個核心'}`; return extra;
  } catch (e) { signal?.throwIfAborted(); const x = fail(e); log['最近的單張'] = '沒有做成，' + String(x.cause?.message || x.cause || x.message).slice(0, 120); throw x; } finally { busy--; waiting.delete(onStep); hands[0]?.end(); if (!done) hands[1]?.end(); } // the network's memory goes back at once
}

/** The depth of the subject by the same rule as for real sweeps, from a grid of about 330 points. */
function subjectOf(d, dw, dh) {
  const s = Math.sqrt(dw * dh / 330), nx = Math.round(dw / s), ny = Math.round(dh / s), pts = [], rho = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) / nx * dw, y = (j + .5) / ny * dh; pts.push({ x: x - dw / 2, y: y - dh / 2 }); rho.push(d[(y | 0) * dw + (x | 0)]); }
  return Math.min(1, Math.max(0, pivotDepth({ pts, rho, trust: rho.map(() => 1), w: dw, h: dh, F: 1, near: percentile(rho, .96), far: percentile(rho, .04) }, null)));
}
const known = new WeakMap(); // depth map -> what follows from it. Not kept in the work: it would be stored with it, a megabyte for nothing
function facts({ disp, dw, dh }) { let s = known.get(disp); if (!s) { const n = Float32Array.from(disp, v => v / 65535), d = normalise(n); known.set(disp, s = { n, d, auto: subjectOf(d, dw, dh) }); } return s; }
const lain = new WeakMap(); // depth map -> the same, turned
/** A photo that was turned in its edit (layout.turn, degrees clockwise), as a work of its own: the camera goes from side to side all the same, so the photo and its depth are turned before that. */
export function laid(work, turn = 0) {
  if (!turn) return work; const { disp, dw, dh } = work.extra, flat = turn % 180, W = flat ? dh : dw, H = flat ? dw : dh; let m = lain.get(disp); if (!m) lain.set(disp, m = {});
  if (!m[turn]) { const d = m[turn] = new Uint16Array(dw * dh); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++) d[i++] = disp[turn === 90 ? (dh - 1 - x) * dw + y : turn === 180 ? (dh - 1 - y) * dw + dw - 1 - x : x * dw + dw - 1 - y]; }
  return { ...work, turn, w: flat ? work.h : work.w, h: flat ? work.w : work.h, extra: { ...work.extra, disp: m[turn], dw: W, dh: H } };
}
/** The photo of such a work, no larger than max on its long side. */
export async function photoOf({ frames, w, h, turn = 0 }, max) {
  const flat = turn % 180, b = await decode(frames[0].blob, flat ? h : w, flat ? w : h, max); if (!turn) return b;
  const c = canvasOf(flat ? b.height : b.width, flat ? b.width : b.height), g = c.getContext('2d', { alpha: false }); g.translate(c.width / 2, c.height / 2); g.rotate(turn * Math.PI / 180); g.drawImage(b, -b.width / 2, -b.height / 2); b.close(); c.close = () => { c.width = c.height = 1; }; return c;
}
/** How near everything in a photo is, 0..1: { d, dw, dh } */
export const nearness = work => ({ d: facts(work.extra).d, dw: work.extra.dw, dh: work.extra.dh });
/** What the views of a photo need: which depth stands still, how far the camera goes, what stays in the picture. */
function setup(work, motion) {
  const s = facts(work.extra), { dw, dh } = work.extra, spot = motion.spot && place(motion.spot, work.turn) /* what was tapped is kept as a place of the photo as it was taken */; let pivot = s.auto;
  if (spot) { const v = [], X = spot.x * dw, Y = spot.y * dh, r = Math.max(2, dw * .02); for (let y = Math.max(0, Y - r | 0); y < Math.min(dh, Y + r); y++) for (let x = Math.max(0, X - r | 0); x < Math.min(dw, X + r); x++) v.push(s.n[y * dw + x]); v.sort((a, b) => a - b); if (v.length) pivot = v[v.length * .6 | 0]; }
  const want = Math.min(TIERS[1], (motion.strength ?? .055) * .55), tier = want > TIERS[0] ? TIERS[1] : TIERS[0], amount = want / tier, gain = Math.min(tier / Math.max(s.auto, .12), tier * 2.2) * amount; return { pivot, auto: s.auto, tier, amount, gain, edge: Math.min(.12, .5 * gain * Math.max(pivot, 1 - pivot)) };
}
/** A plan like the one for real sweeps, but every view is a picture of its own that needs no warping. frame: its place on the graphics card, key: what is painted there. */
export function singlePlan(work, motion, opts) {
  if (opts.centre) opts = { ...opts, centre: place(opts.centre, work.turn) }; const n = motion.count >= SMOOTH ? 12 : Math.max(2, motion.count), { pivot, auto, tier, amount, gain, edge } = setup(work, motion), p = identityPlan(work.w, work.h, opts); p.crop = cropFor({ ...p, hx: p.hx * (1 - 2 * edge), full: p.hx }, opts);
  p.views = Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * 2 - 1; return { ...p.views[0], t, frame: 'v' + i, key: [t.toFixed(4), pivot.toFixed(3), tier, amount.toFixed(3)].join() }; }); return Object.assign(p, { pivot, auto, tier, amount, gain, edge, available: TIERS[1] / .55, single: true });
}
/** Paints the views of a plan and puts them on the graphics card. Newest request wins. */
export class SingleViews {
  constructor(work) {
    this.work = work; this.painted = new Map(); this.ahead = new Map(); const s = facts(work.extra), e = s.easel; s.easel = null; this.awake = e && !e.over ? Promise.resolve(e) : this.wake(); this.awake.catch(() => { /* the first view will tell */ });
    if (work.edit?.motion) { const p = singlePlan(work, work.edit.motion, {}); for (const v of p.views.slice(0, 4)) { const pic = this.view(v, p); pic.catch(() => {}); this.ahead.set(v.key, pic); } } // they are wanted in a moment
  }
  /** Views of this plan that still have to be painted. */
  missing(plan) { return plan.views.filter(v => this.painted.get(v.frame) !== v.key || this.card?.hasSource(v.frame) === false); }
  /** A painter of our own, with the photo as it is kept, at the size the views get. */
  async wake() {
    const { work } = this, { dw, dh } = work.extra, s = facts(work.extra), p = take('easel'); this.hand = p; const [e, pic] = await Promise.all([p, (async () => {
      const b = await photoOf(work, SIDE), c = canvasOf(b.width, b.height), g = c.getContext('2d', { alpha: false, willReadFrequently: true }); g.drawImage(b, 0, 0); b.close(); const d = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 1; return d;
    })()]), { width: w, height: h, data } = pic; e.size = { w, h };
    await e.ask('photo', { rgba: data, w0: w, h0: h, w, h, dw, dh }, [data.buffer]); await e.ask('map', { disp: s.d, tier: TIERS[1], auto: s.auto }); return e;
  }
  /** One view -> ImageData. A painter that has gone is replaced once: it goes by itself after a while, its memory is worth more than the third of a second to wake another. */
  async view(v, plan, again = true) {
    const mine = this.awake; try { const e = await mine, m = await e.ask('view', { t: v.t * plan.amount, pivot: plan.pivot, tier: plan.tier, auto: plan.auto }); return new ImageData(new Uint8ClampedArray(m.view), e.size.w, e.size.h); }
    catch (e) { if (this.gone || this.quiet || !again) throw e; if (this.awake === mine) { this.awake = this.wake(); this.awake.catch(() => {}); } return this.view(v, plan, false); }
    finally { clearTimeout(this.idle); this.idle = setTimeout(() => mine.then(e => { e.end(); if (!this.gone && !this.quiet) get('easel').catch(() => {}); /* the next one stands by: the net may be gone when it is wanted */ }, () => {}), 90e3); }
  }
  /** Settles when all views of the plan are on the graphics card, or a newer plan has come. False: rest() came first, they are not there. */
  async fill(plan, renderer, wanted) {
    this.quiet = false; const turn = this.turn = {}, need = this.missing(plan), on = () => turn === this.turn && !this.gone && wanted(); this.card = renderer; let k = 0;
    const one = async () => { while (k < need.length && on()) { const v = need[k++], early = this.ahead.get(v.key); this.ahead.delete(v.key); const pic = await (early || this.view(v, plan)); if (!on()) return; renderer.setSource(v.frame, pic); this.painted.set(v.frame, v.key); } };
    try { await Promise.all([one(), one()]); if (on()) this.ahead.clear(); } catch (e) { if (on() && !this.quiet) throw e; } return !this.quiet; // two at a time: the next one is painted while this one goes to the graphics card
  }
  /** The painter's memory, 100 MB, goes back, also in the middle of its work. Whoever wants a view later wakes another. */
  rest() { clearTimeout(this.idle); this.quiet = true; this.ahead.clear(); this.awake.then(e => e.end(), () => {}); }
  dispose() { this.gone = true; this.ahead.clear(); this.hand?.end(); this.awake.then(e => e.end(), () => {}); }
}
