// What covers the finder while a shot is being developed, and the card that says what went wrong.
import { h, svg, clamp } from './dom.js';
/** -> { el, step(text, 0..1, small?), } ; oncancel is offered as a button */
export function busy(oncancel) {
  const R = 40, L = 2 * Math.PI * R, ring = svg(`<svg viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="${R}"/><circle cx="46" cy="46" r="${R}" stroke-dasharray="${L}" stroke-dashoffset="${L}"/></svg>`), what = h('strong'), more = h('p');
  const el = h('div.busy', { role: 'status', 'aria-live': 'polite' }, ring, what, more, oncancel && h('button.btn', { type: 'button', onclick: oncancel }, '取消'));
  return { el, step(text, part, small = '') { if (what.textContent !== text) what.textContent = text; if (more.textContent !== small) more.textContent = small; ring.lastElementChild.setAttribute('stroke-dashoffset', L * (1 - clamp(part || 0, 0, 1))); } };
}
/** actions: [[label, handler or address, plain?], ...]. closed: settles when it was only put away. */
export function note(title, text, actions = []) {
  let shut; const closed = new Promise(r => { shut = r; }), el = h('div.note', { role: 'alert' }, h('h3', title), h('p', text), h('div.row', actions.map(([label, f, plain]) => { const cls = '.btn.small' + (plain ? '.plain' : ''); return typeof f === 'string' ? h('a' + cls, { href: f, target: /^https/.test(f) ? '_blank' : null, rel: 'noopener' }, label) : h('button' + cls, { type: 'button', onclick: () => { el.remove(); f ? f() : shut(); } }, label); }))); el.closed = closed; return el;
}
