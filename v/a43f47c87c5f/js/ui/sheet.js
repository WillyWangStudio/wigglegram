// A panel that comes up from the bottom, on <dialog> so that focus and Escape are taken care of.
import { h, tool, lift } from './dom.js';
const tell = () => document.dispatchEvent(new Event('sheet')); // one has come or gone: the camera is not on behind it (ui/shoot.js)
export function sheet(title, build, { onclose, cls = '' } = {}) {
  const el = h('dialog.sheet' + cls, { 'aria-label': title }); let gone = false; const born = performance.now();
  const close = result => { if (gone) return; gone = true; el.classList.remove('on'); const end = () => { el.close(); el.remove(); onclose?.(result); tell(); }; matchMedia('(prefers-reduced-motion: reduce)').matches ? end() : setTimeout(end, 210); };
  el.append(h('header', h('h2', title), tool('x', '關閉', () => close())), h('div.body', build(close)));
  el.addEventListener('cancel', e => { e.preventDefault(); close(); }); el.addEventListener('close', () => close()); // a browser may shut it without asking first (Escape, the back gesture)
  el.addEventListener('click', e => { if (e.target === el && e.timeStamp - born > 600) close(); });
  document.body.append(el); el.showModal(); lift(); tell(); requestAnimationFrame(() => el.classList.add('on')); el.shut = close; return el;
}
/** A yes/no question, with a picture of what it is about if there is one. Resolves to true or false. */
export const confirm = (title, text, yes, danger = false, picture = null) => new Promise(r => sheet(title, close => [picture, h('p', text), h('div.row', h('button.btn', { type: 'button', onclick: () => close(false) }, '取消'), h('button.btn.main' + (danger ? '.danger' : ''), { type: 'button', onclick: () => close(true) }, yes))], { onclose: v => r(v === true) }));
