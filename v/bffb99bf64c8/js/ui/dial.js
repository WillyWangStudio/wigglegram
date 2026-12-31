// A focus-ring style slider: an engraved scale slides under a fixed needle. Drag, wheel, arrow keys; double tap = back to the default.
import { h, clamp } from './dom.js';
const GAP = 9; // px between two marks
export function dial({ min, max, step = (max - min) / 100, value, base = 0, label, format = v => v, oninput, onchange }) {
  const marks = Math.round((max - min) / step), per = marks > 60 ? marks / 50 : 1, n = Math.round(marks / per), width = n * GAP; let v = value, moved = false;
  const zero = Math.round((base - min) / (max - min) * n), ring = h('div.ring', { style: { width: width + 'px' } });
  for (let i = 0; i <= n; i++) ring.append(h('i' + ((i - zero) % 5 ? '' : '.m') + (i === zero ? '.z' : ''), { style: { left: i * GAP + 'px' } }));
  const read = h('output'), el = h('div.dial', { role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, read, h('div.win', ring, h('b')));
  const snap = x => { x = clamp(Math.round(x / step) * step, min, max); return Math.abs(x - base) < step * .51 ? base : +x.toFixed(5); };
  const show = () => { ring.style.transform = `translateX(${-(v - min) / (max - min) * width}px)`; const t = String(format(v)); read.textContent = t; el.setAttribute('aria-valuenow', +v.toFixed(3)); el.setAttribute('aria-valuetext', t); el.classList.toggle('base', v === base); };
  const put = (x, live = true) => { x = snap(x); if (x === v) return; v = x; show(); moved = true; if (live) oninput?.(v); };
  const end = () => { if (moved) { moved = false; onchange?.(v); } };
  let down = null, last = 0, raw = 0;
  el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture(e.pointerId); down = e.clientX; raw = v; });
  el.addEventListener('pointermove', e => { if (down == null) return; const near = Math.abs(raw - base) < step * 2.2 ? .5 : 1; raw = clamp(raw - (e.clientX - down) / width * (max - min) * near, min, max); down = e.clientX; put(raw); }); // the default holds a little
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, e => {
    if (down == null) return; down = null; const now = e.timeStamp;
    if (t === 'pointerup' && !moved) { if (now - last < 350) { put(base); last = 0; } else last = now; } else last = 0; end();
  });
  el.addEventListener('wheel', e => { e.preventDefault(); put(v + Math.sign(e.deltaY || e.deltaX) * -step); clearTimeout(el.t); el.t = setTimeout(end, 250); }, { passive: false });
  el.addEventListener('keydown', e => {
    const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key], to = { Home: min, End: max, Delete: base, Backspace: base }[e.key];
    if (k == null && to == null) return; e.preventDefault(); put(to ?? v + k * step); end();
  });
  el.set = x => { v = clamp(x, min, max); show(); }; el.again = show; /* what format says depends on something else, too */ show(); return el;
}
