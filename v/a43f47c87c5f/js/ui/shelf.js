// The rail with films: tap = load it. The chosen one stands out with its leader pulled.
import { h, svg } from './dom.js';
import { canister, carton } from './canister.js';
export function shelf({ label = '底片', onpick, empty }) {
  const el = h('div.shelf', { role: 'listbox', 'aria-label': label, 'aria-orientation': 'horizontal' }); let items = [], chosen = null;
  const draw = (it, on) => svg(it.kind === 'set' ? carton(it.can) : canister(it.can, { leader: on }));
  const make = it => { const on = it.id === chosen; return h('button.film' + (it.kind === 'set' ? '.set' : ''), { type: 'button', role: 'option', 'aria-selected': on, 'aria-label': `${it.name}，${it.note || ''}`, 'data-id': it.id, tabindex: on ? 0 : -1, onclick: () => onpick(it) }, draw(it, on), h('span', it.short)); };
  el.fill = (list, id, { jump = true } = {}) => { items = list; chosen = id; el.replaceChildren(...(list.length ? list.map(make) : [empty?.()].filter(Boolean))); if (list.length && !el.querySelector('[tabindex="0"]')) el.firstElementChild.tabIndex = 0; if (jump) centre(false); };
  el.choose = id => { // only the two that change are drawn again
    if (id === chosen) return; const old = chosen; chosen = id; for (const b of el.children) { const i = b.dataset?.id; if (i !== old && i !== id) continue; const it = items.find(x => x.id === i), on = i === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; b.firstElementChild.replaceWith(draw(it, on)); } centre(true);
  };
  const centre = smooth => requestAnimationFrame(() => { const b = el.querySelector('[aria-selected="true"]'); if (b) el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); });
  el.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || !items.length) return; e.preventDefault(); const b = [...el.children], i = b.indexOf(document.activeElement), n = b[Math.min(b.length - 1, Math.max(0, i + d))]; n?.focus(); n?.click(); });
  return el;
}
