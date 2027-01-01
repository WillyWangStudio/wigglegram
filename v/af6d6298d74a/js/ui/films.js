// Choosing a film: 底片 / 套版 / 我的 above one shelf. Used by the camera and by the editor.
import { h, tool } from './dom.js';
import { shelf } from './shelf.js';
import { films, sets, mine, findItem } from '../app.js';
import { presets } from '../store.js';
const LISTS = { film: films, set: sets, own: mine };
/** edit(): what is loaded now. onpick(item). onkeep(): make an own film of it. onown(item): change an own film. */
export function filmBox({ edit, onpick, onkeep, onown }) {
  let tab = 'film', asked = null; /* the shelf that a link has asked for: it stays up until something is chosen */ const names = [['film', '底片'], ['set', '套版'], ['own', '我的']];
  const rail = shelf({ onpick: it => { asked = null; onpick(it); }, empty: () => h('p.empty', '還沒有自己的底片。調好之後按右上的書籤，下次一按就套用。') });
  const heads = names.map(([id, text]) => h('button', { type: 'button', role: 'tab', 'data-tab': id, onclick: () => { asked = null; show(id); } }, text));
  const keep = tool('bookmark', '把現在的樣子存成我的底片', () => onkeep()), own = tool('pencil', '修改這捲底片', () => { const it = findItem(edit().preset); if (it) onown(it); });
  const el = h('div.films', h('div.tabs', { role: 'tablist', 'aria-label': '底片種類' }, heads, h('span.grow'), own, keep), rail);
  const current = () => edit().preset || edit().look;
  const mark = () => { for (const b of heads) b.setAttribute('aria-selected', b.dataset.tab === tab); own.hidden = findItem(edit().preset)?.kind !== 'own'; };
  const show = (id = tab) => { tab = id; mark(); rail.setAttribute('aria-label', names.find(n => n[0] === tab)[1]); rail.fill(LISTS[tab](), current()); };
  /** After an edit from outside (undo, a link): bring the right shelf up. */
  el.follow = () => { const up = asked || findItem(current())?.kind; if (up && up !== tab) show(up); else { mark(); rail.choose(current()); } };
  el.start = () => show(asked || findItem(current())?.kind || 'film');
  el.ask = id => { asked = id; if (id) show(id); };
  el.choose = () => { mark(); rail.choose(current()); };
  presets.onChange(() => { if (!edit()) return; if (el.isConnected && tab === 'own') show(); else mark(); }); // the editor has nothing loaded before its first visit
  return el;
}
