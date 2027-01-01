import { icon } from './icons.js';
/** h('button.tool#x', { onclick, 'aria-label': '…' }, child, 'text') - children that are arrays are spread, null and false are skipped. */
export function h(sel, props, ...kids) {
  const [, tag, rest] = /^([a-z0-9-]*)(.*)$/.exec(sel), el = document.createElement(tag || 'div');
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === '.' ? el.classList.add(m[2]) : (el.id = m[2]);
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('aria-') && v != null) { el.setAttribute(k, v); continue; } if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [p, q] of Object.entries(v)) el.style.setProperty(p, q);
    else if (k in el && !k.startsWith('aria') && !/^(list|role|spellcheck|autocorrect|translate)$/.test(k) /* as an attribute: these are yes or no there, and every word means yes */) el[k] = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k != null && k !== false)); return el;
}
/** Trusted markup of our own (icons, canisters) as an element. */
export function svg(markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstElementChild; }
export const ico = (name, cls) => svg(icon(name, cls));
/** A strip of four views as one moving picture. a: width / height of one view, box: the same of the place it goes to. */
export const flip = (url, a, box, cover = false) => h('i.flip', { style: { 'background-image': `url(${url})`, 'aspect-ratio': a, [(a < box) !== cover ? 'height' : 'width']: '100%' } });
export const $ = (s, r = document) => r.querySelector(s);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Enter, but not the one that confirms a character (注音): in Safari it comes when that is over already, and only its number tells. */ export const enter = e => e.key === 'Enter' && !e.isComposing && e.keyCode !== 229;
export const frame = () => new Promise(r => requestAnimationFrame(r));
/** Run f once things have been quiet for ms. */
export const later = (f, ms) => { let t = 0; const g = (...a) => { clearTimeout(t); t = setTimeout(() => { t = 0; f(...a); }, ms); }; g.stop = () => { clearTimeout(t); t = 0; }; g.now = () => { if (!t) return; g.stop(); return f(); }; return g; }; // now(): do what is waiting, at once
/** Buttons with an icon only: the label is for the screen reader and the long press. */
export const tool = (name, label, onclick, cls = '') => h('button.tool' + cls, { type: 'button', 'aria-label': label, title: label, onclick }, ico(name));
/** A row of choices of which one holds. items: [[value, label], ...] */
export function segment(items, value, onchange, label) {
  const el = h('div.seg', { role: 'radiogroup', 'aria-label': label });
  const set = v => { value = v; for (const b of el.children) { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } };
  el.append(...items.map(([v, text]) => h('button', { type: 'button', role: 'radio', 'data-v': v, onclick: () => { if (String(v) === String(value)) return; set(v); onchange(v); } }, text)));
  el.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = [...el.children], i = b.findIndex(x => x.getAttribute('aria-checked') === 'true'), n = b[(i + d + b.length) % b.length]; n.focus(); n.click(); });
  set(value); el.set = set; return el;
}
let bar = null, gone = 0;
/** Brings the line above everything again: a sheet that has just opened lies over it. */
export function lift() { if (bar?.classList.contains('on')) try { bar.hidePopover(); bar.showPopover(); } catch { /* no popovers here */ } }
/** One short line at the bottom; it leaves by itself. */
export function toast(text, ms = 3200) {
  if (!text) return void bar?.classList.remove('on'); bar ||= document.body.appendChild(h('div.toast', { role: 'status', 'aria-live': 'polite', popover: 'manual' }));
  try { bar.hidePopover(); bar.showPopover(); } catch { /* no popovers here: it may sit under a sheet */ } bar.textContent = text; bar.classList.add('on'); // shown anew, so that it lies above an open sheet
  clearTimeout(gone); gone = setTimeout(() => { bar.classList.remove('on'); gone = setTimeout(() => { try { bar.hidePopover(); } catch { /* same */ } }, 250); }, ms);
}
