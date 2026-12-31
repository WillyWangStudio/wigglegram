// Talks to engine/worker.js. Calls to plan() are thinned out: while one runs, only the newest waits.
import { markOf, folded, unfolded } from './plan.js';

export class Engine {
  /** The worker is started by wake(), or by the first call. */
  constructor() { this.n = 0; this.open = new Map(); this.silent = 0; this.down = true; this.worker = null; }
  wake() { if (!this.worker) this.start(); }
  start() {
    this.down = false; this.fed = null; let here = false, left = 10 * (this.silent + 1); const w = this.worker = new Worker(new URL('./worker.js' + (this.silent ? '?' + this.silent : ''), import.meta.url), { type: 'module' });
    const dog = setInterval(() => { if (here || w !== this.worker || this.down) return clearInterval(dog); if (!left--) { clearInterval(dog); this.silent++; w.onerror({ message: 'engine stopped: no answer' }); w.terminate(); if (this.silent < 6) this.start(); } }, 1000); // the net swallows a request now and then, and nobody hears of it: another worker then, under a new address
    this.worker.onmessage = ({ data: { n, ok, error, p } }) => {
      here = true; const c = this.open.get(n); if (!c) return; if (p !== undefined) return c.tell?.(p);
      this.open.delete(n); error ? c.no(new Error(error)) : c.yes(ok);
    };
    this.worker.onerror = e => { e.preventDefault?.(); this.down = true; const bad = new Error(e.message || 'engine stopped'); for (const c of this.open.values()) c.no(bad); this.open.clear(); };
  }
  /** Its frames and its memory go back, and an empty worker stands by. iOS gives a page three fast memories for WebAssembly, every other one is checked at each step: a single photo needs all three. */
  rest() { if (this.fed && !this.open.size) { this.worker.terminate(); this.start(); } }
  /** After a worker that did not load (the net was away) or broke: with a new one. */
  call(job, args, move = [], tell) {
    if (this.down) { this.worker?.terminate(); this.start(); }
    return new Promise((yes, no) => { const n = ++this.n; this.open.set(n, { yes, no, tell }); this.worker.postMessage({ n, job, args }, move); });
  }
  /**
   * Hand over small frame i (an ImageBitmap, about 640 px on the long side). Settles when the frame before it is taken in, so that the next one is decoded meanwhile.
   * total: how many frames a sweep will have; the worker then follows it while it still comes in, and analyse() has less left to do.
   */
  async feed(id, i, frame, total) { const done = this.call('feed', { id, i, frame, total }, [frame]), before = this.fed; this.fed = { id, done }; done.catch(() => {}); if (before?.id === id) await before.done; }
  /** kind: 'video' (in time order, close together) or 'photos'. Returns the analysis (plain data). */
  async analyse(id, { kind = 'video', onProgress } = {}) { return unfolded((await Promise.all([this.call('analyse', { id, kind }, [], onProgress), this.fed?.id === id && this.fed.done]))[0]); }
  subset(id, keep) { return this.call('subset', { id, keep }); }
  adopt(id, analysis) { return this.call('adopt', { id, analysis: folded(analysis) }); }
  has(id) { return this.call('has', { id }); }
  forget(id) { return this.call('forget', { id }); }
  /** Newest wins: a call that was overtaken resolves to null. analysis: for a worker that does not have it (any more). */
  plan(id, opts, analysis) {
    if (this.waiting) this.waiting.yes(null); this.waiting = null;
    return new Promise((yes, no) => { this.waiting = { id, opts, analysis, yes, no }; this.pump(); });
  }
  async pump() {
    if (this.busy || !this.waiting) return; const w = this.waiting; this.waiting = null; this.busy = true;
    try { const { id, opts, analysis } = w, mark = analysis && markOf(analysis), p = await this.call('plan', { id, opts, mark }) || (analysis && await this.call('plan', { id, opts, mark, analysis: folded(analysis) })); if (!p) throw new Error('unknown work'); w.yes(p); } catch (e) { w.no(e); } finally { this.busy = false; this.pump(); }
  }
  /** Give up whatever runs (a long analysis) and start afresh. onreset: the frames of all works are gone. */
  reset() { this.worker?.terminate(); const e = new DOMException('Aborted', 'AbortError'); for (const c of this.open.values()) c.no(e); this.open.clear(); this.waiting?.no(e); this.waiting = null; this.busy = false; this.start(); this.onreset?.(); }
}
