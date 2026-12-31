// "My film": name it, give it a canister, decide what belongs to it.
import { h, svg } from './dom.js';
import { sheet, confirm } from './sheet.js';
import { canister, WRAP_NAMES } from './canister.js';
import { app, findItem, loaded } from '../app.js';
import { presets } from '../store.js';
import { lookById } from '../film/looks.js';
import { toast } from './dom.js';
import { PHONE } from '../env.js';
const PAINTS = [['#d9822b', '橘'], ['#b8322a', '紅'], ['#e7b93c', '黃'], ['#2f6b52', '綠'], ['#24557a', '藍'], ['#5d4478', '紫'], ['#efe9dc', '米白'], ['#1f1d1b', '黑']];
/** Without the invisible signs that turn the direction of writing. */
const clean = s => s.replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
const dark = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 < 150; };
const WRAP_TEXT = { band: '橫帶', split: '斜切', stripes: '條紋', half: '半底', disc: '圓點', edge: '側邊', sun: '日出', halo: '光圈' };
const pick = ({ look, adj, motion, layout }, withMotion, withLayout) => structuredClone({ look, adj, ...(withMotion ? { motion: { count: motion.count, hold: motion.hold, order: motion.order, strength: motion.strength } } : {}), ...(withLayout ? { layout: { aspect: layout.aspect, border: layout.border, date: { on: !!layout.date?.on } } } : {}) });

/** A set may leave each shot its own shape. What the finder has made of this one then (3:4, as it shows it) is no wish for the next ones. */
const free = (edit, from) => from.layout?.aspect === 'shot' && /^(3:4|4:3)$/.test(edit.layout.aspect) ? { ...edit, layout: { ...edit.layout, aspect: 'shot' } } : edit;

/** A name that no other own film has: the same words with the next free number. */
const unused = name => { const all = new Set(presets.list().map(p => p.name)); if (!all.has(name)) return name; const stem = [...name.replace(/\s*\d+$/, '') || name]; for (let n = 2; ; n++) { const end = ' ' + n; while (stem.join('').length + end.length > 12) stem.pop(); const t = stem.join('') + end; if (!all.has(t)) return t; } };

/** own: an existing film to change. Without it a new one is made from `edit`. onsaved(item) */
export function keepSheet(edit, { own = null, onsaved } = {}) {
  const base = own ? findItem(own.id) || own : loaded(edit), can = { a: '#d9822b', b: '#ffffff', t: '#ffffff', w: 'band', ...(own ? own.can : {}), n: own?.can?.n ?? '1' };
  if (!own) { const n = presets.list().length + 1, p = PAINTS[(n - 1) % PAINTS.length][0]; Object.assign(can, colours(p, WRAP_NAMES[(n - 1) % WRAP_NAMES.length]), { n: String(n) }); }
  const flags = { motion: !!(own || base).motion, layout: !!(own || base).layout, now: false }; // made from a set, it is one too
  sheet(own ? '修改我的底片' : '存成我的底片', close => {
    const art = h('div'), draw = () => art.replaceChildren(svg(canister(can))); draw();
    const name = h('input.field', { onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) e.currentTarget.blur(); }, type: 'text', maxlength: 12, value: own ? own.name : unused(base.kind === 'own' ? base.name : '我的' + lookById(edit.look).short), 'aria-label': '底片名稱', enterkeyhint: 'done' });
    const mark = h('input.field', { onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) e.currentTarget.blur(); }, type: 'text', maxlength: 3, value: can.n, 'aria-label': '罐身上的字，最多三個字', oninput: () => { can.n = clean(mark.value); draw(); } });
    const paints = h('div.paints', { role: 'radiogroup', 'aria-label': '罐身顏色' }, PAINTS.map(([c, t]) => h('button', { type: 'button', role: 'radio', 'aria-label': t, 'aria-checked': c === can.a, style: { background: c }, onclick: e => { Object.assign(can, colours(c, can.w)); for (const b of paints.children) b.setAttribute('aria-checked', b === e.currentTarget); draw(); } })));
    const wrap = h('button.btn.small', { type: 'button', onclick: () => { Object.assign(can, colours(can.a, WRAP_NAMES[(WRAP_NAMES.indexOf(can.w) + 1) % WRAP_NAMES.length])); wrap.lastChild.textContent = '花紋：' + WRAP_TEXT[can.w]; draw(); } }, h('span', '花紋：' + (WRAP_TEXT[can.w] || '橫帶')));
    const check = (key, text) => { const b = h('button.check', { type: 'button', role: 'checkbox', 'aria-checked': flags[key], onclick: () => { flags[key] = !flags[key]; b.setAttribute('aria-checked', flags[key]); } }, text); return b; };
    const save = () => {
      const label = clean(name.value) || '我的底片'; let p;
      if (own) { const src = flags.now ? free(edit, base) : { look: own.look, adj: own.adj, motion: { ...app.next.motion, ...edit.motion, ...own.motion }, layout: { ...edit.layout, ...own.layout } }; p = { ...pick(src, flags.motion, flags.layout), id: own.id, made: own.made, name: label, can }; } else p = { ...pick(free(edit, base), flags.motion, flags.layout), name: label, can };
      const q = presets.save(p); close(); toast(!presets.lasting() ? `「${label}」先放在「我的」。${PHONE}空間不夠，關掉網頁就會不見。` : own ? `「${label}」改好了` : `「${label}」存好了，在底片列的「我的」`, presets.lasting() ? undefined : 6000); presets.landed().then(ok => ok || toast(`「${label}」還沒記進你的 Claude 帳號。網路好了會自動補上，先別關掉網頁。`, 6500)); onsaved?.(findItem(q.id));
    };
    return [h('div.design', art, h('div', h('label', h('p.dim', '名稱'), name), h('label', h('p.dim', '罐身上的字'), mark))), paints, wrap,
      h('div', own && check('now', '換成目前畫面的調整'), check('motion', '連晃動一起記（鏡頭數、速度、立體感）'), check('layout', '連版面一起記（比例、邊框、日期）')),
      h('button.btn.main.wide', { type: 'button', onclick: save }, own ? '儲存修改' : '存起來'),
      own && h('button.btn.danger', { type: 'button', onclick: async () => { if (await confirm('刪掉這捲底片？', `「${own.name}」會從「我的」拿掉。已經用它拍的作品不受影響。`, '刪掉', true)) { presets.remove(own.id); close(); toast('刪掉了'); onsaved?.(null); } } }, '刪掉這捲底片')];
  });
}
const against = c => dark(c) ? '#f3ede0' : '#1f1d1b', ON_B = ['band', 'split', 'disc', 'halo'];
const colours = (c, w) => ({ a: c, b: against(c), t: ON_B.includes(w) ? c : against(c), w });
