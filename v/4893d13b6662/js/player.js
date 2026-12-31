// Shows a loop on the renderer's canvas. Draws only when the view changes.
import { TICK, loopOf } from './motion.js';
export class Player {
  constructor(renderer) { this.r = renderer; this.loop = [0]; this.on = false; this.t0 = 0; this.now = -1; this.bare = false; this.hold = null; this.step = this.step.bind(this); this.wake = () => { if (this.on && !document.hidden) this.play(); }; document.addEventListener('visibilitychange', this.wake); }
  setLoop(n, motion) { this.n = n; this.loop = loopOf(n, motion); this.redraw(); }
  play() { this.on = true; cancelAnimationFrame(this.id); this.id = requestAnimationFrame(this.step); }
  pause(view) { this.on = false; cancelAnimationFrame(this.id); if (view != null) this.show(view, true); }
  /** Keep one view on screen for a moment (while a slider moves), null = go on */
  stay(view) { this.hold = view; if (view != null) this.show(view, true); }
  step(t) {
    if (!this.on) return; if (document.hidden) return; this.t0 ||= t; const k = Math.floor((t - this.t0) / TICK + .125) % this.loop.length;
    this.show(this.hold ?? this.loop[k] ?? 0); this.id = requestAnimationFrame(this.step);
  }
  show(v, force) { v = Math.min(v, (this.n || 1) - 1); if (v === this.now && !force && !this.dirty) return; this.now = v; this.dirty = false; this.r.draw(v, { bare: this.bare }); this.onview?.(v); }
  redraw() { this.dirty = true; if (!this.on) this.show(this.now < 0 ? 0 : this.now, true); }
  dispose() { this.pause(); document.removeEventListener('visibilitychange', this.wake); }
}
