// Words on the picture: the sixth tab of the light table, and the fingers on the words themselves. What sets them is film/words.js, the ready-made layouts are in film/sheets.js.
import { h, ico, segment, clamp, toast } from './dom.js';
import { dial } from './dial.js';
import { lettering } from './stage.js';
import { app } from '../app.js';
import { part } from '../part.js';
import { here, said } from '../store.js';
import { PHONE, framed } from '../env.js';

const TABS = [['set', '版型'], ['text', '改字'], ['face', '字體'], ['ink', '顏色'], ['size', '大小'], ['way', '位置']];
const INKS = [['', '自動'], ['#fffdf8', '白'], ['#15130f', '黑'], ['#f3ead7', '米白'], ['#d8321f', '紅'], ['#ff6a1a', '橘'], ['#ffe11a', '黃'], ['#f4a7b9', '粉紅'], ['#1f4fd8', '藍'], ['#0f7a4a', '綠']];
const NAMES = { box: '色塊', bar: '白條', circle: '圓標', strip: '紙邊', band: '紙帶', line: '紅線', edge: '細框', wave: '底線' }, PATCH = /rect|circle/;
const short = t => { const s = [...t.trim().replace(/\s*\n\s*/g, ' ')]; return s.length > 11 ? s.slice(0, 10).join('') + '…' : s.join(''); }, added = b => b.id.startsWith('own');

/** change(f, { draft }), say(title, text): from the light table. screen: its element, panel: where the tab lies */
export async function wordsTab({ screen, panel, change, say }) {
  const { stage } = app, [set, sheets] = await Promise.all([lettering(), part('film/sheets')]); let tab = 'set', cur = null, picked = false, work = null, on = false, made = null;
  const words = () => app.edit.words, find = (id, w = words()) => w?.list.find(b => b.id === id), texts = () => words()?.list.filter(b => !b.k) || [], seen = () => texts().filter(b => !set.now(b, stage.geo).off), ready = (w = words()) => (w && sheets.make(w.set, { ...w, date: made })?.list) || [], design = id => ready().find(b => b.id === id);
  /** Words on a band or a strip of paper keep their own colours when all others change. Where there are no others, they are the ones that are meant. */
  const keeps = (w = words()) => { const on = x => x.lies && find(x.lies, w) && !find(x.lies, w).off; return w.list.every(x => x.k || x.off || on(x)) ? () => false : on; };
  /** How much the words count: the title before the small print. */
  const weigh = () => new Map(set.spots(words(), stage.geo).filter(q => !q.b.k).map(q => [q.b.id, q.size * [...q.b.t].length ** .5]));
  /** The first of them: what a colour or a size is for as long as nobody has pointed at another line. */
  const chief = () => [...weigh()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? texts()[0]?.id ?? null, chosen = () => { const b = find(cur); return b && !b.k ? b : find(cur = words() ? chief() : null); };
  const alter = (f, o) => { change(e => { const b = e.words?.list.find(x => x.id === cur); if (b) f(b, e.words); }, o); };
  /** The words of the last picture: a card of its own. */ let last = null;

  /* ---------- the panel ---------- */
  const body = h('div.sheetbox'), heads = TABS.map(([id, text]) => h('button', { type: 'button', role: 'tab', 'data-tab': id, onclick: () => go(id) }, text)), el = h('div.words', h('div.tabs', { role: 'tablist', 'aria-label': '文字' }, heads), body);
  /** Somebody taps a tab. Without any words yet there is nothing to change, but one can begin to write. */
  function go(id) { if (!words() && id === 'text') return use({ id: 'own', name: '自己寫' }); if (!words() && id !== 'set') { say('先選一個版型', '再改字、換顏色', true); id = 'set'; } show(id); }
  function show(id = tab) {
    if (!words()) id = 'set'; tab = id; for (const b of heads) { b.setAttribute('aria-selected', b.dataset.tab === id); b.classList.toggle('faint', !words() && !/set|text/.test(b.dataset.tab)); }
    if (id !== 'set' && id !== 'text') chosen(); body.dataset.tab = id; const held = body.contains(document.activeElement) && document.activeElement, call = b => (b.getAttribute('aria-label') || b.textContent).replace(/^拿掉/, '放回'), stops = () => [...body.querySelectorAll('button:not(:disabled),input,[tabindex]')], nth = held && stops().indexOf(held); body.replaceChildren(...[{ set: cards, text: lines, face: faces, ink: inks, size: sizes, way: ways }[id]()].flat().filter(Boolean)); place(); if (held) { const l = stops(); (l.find(b => call(b) === call(held)) || l[Math.min(nth, l.length - 1)])?.focus({ preventScroll: true }); /* whoever goes from key to key stays where they were */ }
  }

  /* ---------- layouts ---------- */
  let drawn = 0, bare = null; // bare: the picture as it was on the cards last, without words
  function cards() {
    const list = [{ id: '', name: '不放字' }, ...(last?.list && !words()?.list.some(b => b.own) ? [{ id: 'last', name: '上次的' }] : []), ...sheets.LAYOUTS], rail = h('div.cards', { role: 'listbox', 'aria-label': '版型', 'aria-orientation': 'horizontal' });
    rail.append(...list.map(l => h('button.card', { type: 'button', role: 'option', 'aria-selected': (words()?.set || '') === l.id, 'aria-label': l.name + (l.note ? '，' + l.note : ''), 'data-id': l.id, onclick: () => use(l) }, h('canvas', { 'aria-hidden': 'true' }), h('span', l.name))));
    draw(rail); requestAnimationFrame(() => { const b = rail.querySelector('[aria-selected=true]'); if (b) rail.scrollLeft = b.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2; }); return rail;
  }
  /** Each card is the person's own picture with the layout really set on it. */
  async function draw(rail) {
    const turn = ++drawn, dpr = Math.min(3, devicePixelRatio || 1), a = stage.geo ? stage.geo.width / stage.geo.height : .75, tall = Math.min(80, 118 / a), w = Math.max(24, Math.round(tall * a)); for (const c of rail.querySelectorAll('canvas')) { c.style.width = w + 'px'; c.style.height = Math.round(tall) + 'px'; }
    const plain = s => { for (const c of rail.querySelectorAll('canvas')) set.card(c, s.canvas, s.geo, null, s.see, s.depth); }; if (bare?.id === work.id) plain(bare); const small = await stage.small(Math.round(w * dpr)).catch(() => null); if (!small || turn !== drawn) return; if (bare?.id !== work.id) plain(small); bare = { ...small, id: work.id }; await set.type.starters().catch(() => { /* a face of the phone does for a card */ });
    for (const [i, b] of [...rail.children].entries()) { if (turn !== drawn) return; const { id } = b.dataset, w = id === 'last' ? fresh(last) : id && taken(sheets.make(id, about(id))); set.card(b.firstChild, small.canvas, small.geo, w || null, small.see, small.depth); if (i % 3 === 2) await new Promise(r => setTimeout(r)); }
  }
  const about = id => { const w = words(); return { date: made, tongue: w?.tongue || here.get('tongue', 'zh'), say: w?.set === id ? w.say : 0 }; };
  /** Words from another picture: the ready-made lines among them get the date of this one. */
  const fresh = w => { const c = structuredClone(w), d = ready(c); delete c.of; for (const b of c.list) if (!b.own && !b.k) b.t = d.find(x => x.id === b.id)?.t ?? b.t; return c; };
  /** A layout with what the person has already written or taken away. What finds no place in it is kept for the next one. */
  let kept = null; // the words before 不放字: whoever takes another layout after that finds in it what they have written
  function taken(w) {
    const now = words() || kept; if (!now) return w; const mine = w.mine = { ...now.mine }; for (const b of now.list) if (!b.k && !added(b)) { const none = b.off === 1 || (b.own && !b.t.trim()); if (b.own && b.t.trim()) mine[b.id] = b.off ? [b.t] : b.t; else if (none && now.set !== 'own') mine[b.id] = null; else delete mine[b.id]; } // [words]: written, and taken away again; null: a ready-made line that was taken away
    for (const b of w.list) { const t = mine[b.id]; if (b.k || t === undefined) continue; if (t === null || Array.isArray(t)) b.off = 1; if (t !== null) Object.assign(b, { t: [t].flat()[0], own: 1 }); } for (const b of w.list) if (b.says && !b.own && w.list.some(x => x.id === b.says && x.own)) b.off = 2; w.list.push(...now.list.filter(added).map(b => structuredClone(b))); return w;
  }
  function use(l) {
    if (l.id && l.id === words()?.set) return shuffle(); if (!l.id && !words()) return; /* there are none */ const w = l.id === 'last' ? fresh(last) : l.id ? taken(sheets.make(l.id, about(l.id))) : null; cur = null; picked = false; if (!l.id && words()) kept = words(); change(e => { e.words = w; }); if (l.id === 'last') show(); /* every card has other words now */
    else for (const b of body.querySelectorAll('.card')) b.setAttribute('aria-selected', b.dataset.id === l.id); for (const b of heads) b.classList.toggle('faint', !w && !/set|text/.test(b.dataset.tab)); if (!w) return void hands.replaceChildren();
    wait(); if (l.id === 'own' && !find('main').own) return type('main'); flash();
  }
  let slow = 0; /** The first time a typeface has to come from the net: said for as long as it takes. */
  const late = () => !!words() && (!!stage.wanted || !stage.press?.type.ready(words())); /* letters are on the way, and nothing else */
  const wait = () => { clearTimeout(slow); const tell = () => { if (!on || !late()) return; say('字體下載中', '第一次用要等幾秒', true); slow = setTimeout(tell, 2400); }; slow = setTimeout(tell, 700); stage.calm().finally(() => { if (!late()) clearTimeout(slow); }); };
  /** Other ready-made words for the lines that nobody has touched. */
  function shuffle() { const next = others()[0]; if (next === undefined) return say('點照片上的字，就能改', '', true); retell({ say: next }); }
  /** Would these ready-made words look any different? What somebody has written, and what is left out, stays as it is. */
  const differs = o => { const d = ready({ ...words(), ...o }); return seen().some(b => !b.own && (d.find(x => x.id === b.id)?.t ?? b.t) !== b.t); };
  /** The sets of ready-made words that do, from the next one on. */
  const others = () => { const w = words(), n = sheets.says(w.set, w.tongue); return Array.from({ length: n }, (_, i) => ((w.say || 0) + 1 + i) % n).filter(k => differs({ say: k })); };
  function retell(o) { change(e => { const w = Object.assign(e.words, o), d = ready(w); for (const b of w.list) if (!b.own && !b.k) b.t = d.find(x => x.id === b.id)?.t ?? b.t; }); wait(); if (tab === 'set') draw(body.firstChild); else show(); }

  /* ---------- the words themselves ---------- */
  function lines() {
    const w = words(), out = b => !!set.now(b, stage.geo).off, chip = b => h('div.bit' + (out(b) ? '.off' : '') + (b.id === cur && picked ? '.on' : ''), { translate: b.k ? null : 'no' }, h('button', { type: 'button', disabled: !!b.k || out(b), onclick: () => type(b.id) }, b.k ? NAMES[b.id] : short(b.t) || '（空的）'), h('button', { type: 'button', 'aria-label': (out(b) ? '放回：' : '拿掉：') + (b.k ? NAMES[b.id] : short(b.t)), onclick: () => { change(e => { const x = find(b.id, e.words); if (added(x)) e.words.list = e.words.list.filter(y => y !== x); else set.put(x, 'off', out(b) ? undefined : 1); }); show(); } }, ico(out(b) ? 'plus' : 'x')));
    const more = others().length > 0, tongues = differs({ tongue: w.tongue === 'en' ? 'zh' : 'en', say: 0 }), much = weigh(), of = b => out(b) ? -2 : much.get(b.id) ?? -1; return [h('div.bits', h('button.btn.small', { type: 'button', onclick: add }, ico('plus'), '加一行'), w.list.filter(b => !b.k).sort((a, b) => of(b) - of(a)).map(chip), w.list.filter(b => b.k).map(chip)),
      h('div.row', !more && !tongues ? h('p', '點一行就能改。') : [tongues && segment([['zh', '中文'], ['en', 'English']], w.tongue || 'zh', v => { here.set('tongue', v); retell({ tongue: v, say: 0 }); }, '現成句子的語言'), more && h('button.btn.small', { type: 'button', onclick: shuffle }, ico('shuffle'), '換一句')])];
  }
  function add() { let n = 1; while (find('own' + n)) n++; const like = design('deck') || find(chief()); cur = 'own' + n; change(e => { e.words.list.push({ id: cur, own: 1, free: 1, t: '', f: like?.f || 'ming', s: .06, at: [.5, .5], x: 0, y: 0, al: .5, w: .86, n: 4 }); }, { draft: true }); type(cur); }

  // Typing: the field is at the top, for there no phone pushes the page about when the keyboard comes. Under it the picture, as large as the keyboard leaves room, and every word stands on it at once.
  const view = globalThis.visualViewport, root = document.getElementById('app'), field = h('textarea.field', { rows: 1, 'aria-label': '文字內容', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', writingsuggestions: 'false', spellcheck: 'false', maxlength: 200, placeholder: '寫點什麼' }); let writing = null, shut = 0, soon = 0; const anew = new Set(); /* ready-made lines that somebody has just written anew */
  const btn = (text, onclick, cls = '') => h('button.btn.small' + cls, { type: 'button', onclick }, text), next = btn('下一行', () => onward()), bar = h('div.typing', { onpointerdown: e => { if (e.target !== field) e.preventDefault(); /* the keyboard stays */ } }, h('div.row', btn('不要這行', () => { field.value = ''; const b = find(writing); if (b && !added(b)) { change(e => { const x = find(writing, e.words); if (x.own) x.t = ''; x.off = 1; }, { draft: true }); } finish(); }), h('span.grow'), next, btn('完成', e => finish(!e.detail), '.main')), field);
  // How much room the keyboard leaves the phone only says when it is up. Until then as much as it left the last time: else the picture would first grow into the room of the panel, be covered, and then shrink.
  const left = new Map(); let whole = 0, wide = 0, coming = 0; /* by the width of the page: upright and lying down are not the same */
  /** The first time, as measured on the iPhones of tests/touch: the keyboard with its two bars takes .455 of the glass. A page in a frame (in Claude) is never told, so this has to do there. */
  const guess = () => wide > whole ? .3 : framed ? .48 : globalThis.screen.height < 700 ? .62 : .53;
  const fit = () => { if (writing == null || !view) return; let h = view.height; if (wide === innerWidth) { if (h < whole * .85) left.set(wide, h / whole); else if (coming || framed) h = whole * (left.get(wide) ?? guess()); } root.style.height = Math.round(h) + 'px'; if (scrollY || view.offsetTop > 1) scrollTo(0, 0); stage.resize(); /* at once: a picture later it would stand there cut off */ };
  const expect = () => { if (!view || !matchMedia('(pointer: coarse)').matches) return; whole = Math.max(view.height, root.clientHeight); /* the one of the line before may still be on its way down */ wide = innerWidth; cancelAnimationFrame(coming); const t = performance.now(); let n = 0; /* pictures, not only time: a phone that fetches its keyboard for the first time may show nothing for seconds */
    const wait_ = () => { if (++n < 60 || performance.now() - t < 2000) return void (coming = requestAnimationFrame(wait_)); coming = 0; if (view.height > whole * .85 && !framed) left.set(wide, 1); /* none on the glass: there is a real one */ fit(); }; coming = requestAnimationFrame(wait_); };
  const grow = () => { field.style.height = '0'; field.style.height = Math.min(96, field.scrollHeight + 2) + 'px'; };
  function type(id) {
    const b = find(id); if (!b || b.k) return; set.type.fetchAll(set.now(b, stage.geo).f)?.catch(() => { /* a face of the phone stands in, letter() says so */ }); cur = id; picked = true; if (writing == null) expect(); writing = id; clearTimeout(shut); screen.classList.add('writing'); if (!bar.isConnected) screen.prepend(bar); next.hidden = seen().length < 2; stage.hold(true);
    field.value = b.t; field.setAttribute('enterkeyhint', b.fit ? 'done' : 'enter'); grow(); field.focus({ preventScroll: true }); try { field.setSelectionRange(b.own ? b.t.length : 0, b.t.length); } catch { /* old */ } fit(); place();
  }
  const put = () => { cancelAnimationFrame(soon); soon = 0; if (writing == null) return; const t = field.value; change(e => { const b = find(writing, e.words); if (b && !b.off && b.t !== t) { if (!b.own) anew.add(b.id); if (b.even) { set.put(b, 'sp', design(b.id)?.sp); delete b.even; } /* that spacing was for the name before: with it a longer one would get tiny */ b.t = t; b.own = 1; } }, { draft: true }); };
  field.addEventListener('input', () => { grow(); soon ||= requestAnimationFrame(put); }); // also in the middle of a composition, and only before the next picture: Safari takes the letters away for a moment when they are confirmed
  field.addEventListener('keydown', e => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Escape' || (e.key === 'Enter' && (find(writing)?.fit || e.metaKey || e.ctrlKey))) { e.preventDefault(); finish(true); } }); // the big title is one line
  field.addEventListener('blur', () => { clearTimeout(shut); shut = setTimeout(() => { if (document.activeElement !== field) finish(); }, 180); });
  function onward() { put(); const l = seen(), i = l.findIndex(b => b.id === writing), to = l[(i + 1) % l.length].id; type(to); sweep(); }
  /** A line that was added and left empty goes again. */
  const sweep = () => { const gone = b => added(b) && !b.t.trim() && b.id !== writing; if (words()?.list.some(gone)) change(e => { e.words.list = e.words.list.filter(b => !gone(b)); }, { draft: true }); };
  function finish(key) { if (writing == null) return; clearTimeout(shut); put(); writing = null; sweep(); if (anew.size) change(e => { for (const x of e.words?.list || []) if (anew.has(x.says) && !x.own && !x.off) x.off = 2; }, { draft: true }); /* the line beside it said the same in the other language, or went on with it, and does no longer: so it goes, if nobody has rewritten it, too */ anew.clear(); if (words()?.set === 'own' && !words().list.some(b => b.own && !b.off && b.t.trim())) change(e => { e.words = null; }); /* nothing written: no words */ if (!find(cur)) { cur = null; picked = false; } screen.classList.remove('writing'); bar.remove(); field.blur(); cancelAnimationFrame(coming); coming = wide = 0; root.style.height = ''; scrollTo(0, 0); setTimeout(() => { if (writing == null && (scrollY || view?.offsetTop > 1)) scrollTo(0, 0); }, 400); stage.hold(false); change(() => {}); wait(); if (on) show(); if (key === true) (hands.querySelector(`[data-id="${cur}"]`) || heads.find(b => b.dataset.tab === tab)).focus({ preventScroll: true }); }

  /* ---------- face, colour, size, how it lies ---------- */
  function faces() {
    const b = chosen(), f = set.now(b, stage.geo).f, text = b.t.replace(/\s/g, ''), list = set.type.choices(f, text), han = list === set.type.LIST && text.match(/\p{Script=Han}/u)?.[0], own = han ? han + 'Aa' /* where they differ */ : [...text].slice(0, 3).join(''), row = h('div.faces', { role: 'radiogroup', 'aria-label': '字體' }, list.map(([id, name]) => h('button', { type: 'button', role: 'radio', 'aria-checked': f === id, 'data-v': id, onclick: e => {
      for (const c of e.currentTarget.parentNode.children) c.setAttribute('aria-checked', c === e.currentTarget); alter(x => { set.put(x, 'f', id); }); wait(); } }, h('b', { translate: 'no', style: { 'font-family': set.type.faceOf(id).css(9).replace(/^.*?px\s/, '') } }, own && set.type.shows(id, own) ? own : '永Aa'), h('span', name))));
    requestAnimationFrame(() => { const c = row.querySelector('[aria-checked=true]'); if (c) row.scrollLeft = c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2; }); return row;
  }
  let whom = 'all'; // which words a colour is for: all, one, or the coloured patches
  const patch = () => words().list.find(b => PATCH.test(b.k) && !b.off && b.id !== 'bar'), tint = b => { const n = set.now(b, stage.geo), c = n.bg || n.c; return c && c[0] === '#' ? c : words().ink || ''; };
  function inks() {
    const mate = patch(), was = mate && set.now(mate, stage.geo).c, b = chosen(); if (whom === 'patch' && !mate) whom = 'all'; const now = () => whom === 'all' ? words().ink || '' : whom === 'patch' ? was === design(mate.id)?.c ? '' : set.now(find(mate.id), stage.geo).c : tint(chosen());
    const row = h('div.inks', { role: 'radiogroup', 'aria-label': '顏色' }), mark = () => { for (const c of row.children) c.setAttribute('aria-checked', c.dataset.v === now()); }, own = h('input', { type: 'color', 'aria-label': '自己選顏色', value: '#c8442e', oninput: () => give(own.value, true), onchange: () => give(own.value) });
    const give = (c, draft) => { change(e => {
      const w = e.words, d = ready(w), back = (x, ...keys) => { const o = d.find(y => y.id === x.id) || {}; for (const k of keys) { x[k] = o[k]; if (x[k] === undefined) delete x[k]; } };
      if (whom === 'patch') { for (const x of w.list) { const o = set.now(x, stage.geo); if (x.k && o.c === was) c ? set.put(x, 'c', c) : back(x, 'c'); else if (!x.k && o.bg === was) c ? (set.put(x, 'bg', c), set.put(x, 'c', 'back')) : back(x, 'bg', 'c'); } for (const x of w.list) if (x.lies) { const on = w.list.find(y => y.id === x.lies), l = x.c === 'back' ? d.find(y => y.id === x.id)?.c : x.c, k = !l || l === 'ink' ? w.ink : l; if (!c) back(x, 'c'); else if (on && k?.[0] === '#' && set.apart(k, set.now(on, stage.geo).c) < 3) set.put(x, 'c', 'back'); } return; }
      const dye = x => { if (!c) return back(x, 'c', ...(x.bg && d.find(y => y.id === x.id)?.bg ? ['bg'] : [])); if (set.now(x, stage.geo).bg) { set.put(x, 'bg', c); set.put(x, 'c', 'back'); } else set.put(x, 'c', c); };
      if (whom === 'one') return dye(w.list.find(x => x.id === cur)); w.ink = c || null; const own = keeps(w); for (const x of w.list) { const o = set.now(x, stage.geo); if (PATCH.test(x.k) || o.bg || own(x)) continue; const on = x.lies && w.list.find(y => y.id === x.lies && !y.off), g = on && set.now(on, stage.geo).c; if (c) set.put(x, 'c', g?.[0] === '#' && set.apart(c, g) < 1.3 ? 'back' /* the colour of the paper it lies on: nobody would see it */ : 'ink'); else back(x, 'c'); }
    }, { draft }); if (draft) return; mark(); if (whom === 'patch') show(); };
    row.append(...INKS.map(([v, name]) => h('button', { type: 'button', role: 'radio', 'data-v': v, 'aria-label': name, title: name, onclick: () => give(v), style: v ? { '--c': v } : {} }, v ? null : '自動')), h('label', { 'data-v': '#', title: '自己選' }, own)); mark();
    return [row, h('div.row', segment([['all', '全部字'], ['one', '這一行'], ...(mate ? [['patch', '色塊']] : [])], whom, v => { whom = v; show(); }, '改哪裡的顏色'), whom !== 'patch' && h('button.btn.small.patch', { type: 'button', 'aria-pressed': !!set.now(b, stage.geo).bg, onclick: () => { whom = 'one'; alter(x => { const o = set.now(x, stage.geo); if (o.bg) { set.put(x, 'c', o.bg); set.put(x, 'bg', undefined); set.put(x, 'pad', undefined); } else { set.put(x, 'bg', o.c && o.c !== 'back' ? o.c : 'ink'); set.put(x, 'c', 'back'); set.put(x, 'pad', [.34, .26]); } }); show(); } }, '底色'))];
  }
  let what = 'z';
  function sizes() {
    const b = chosen(), geo = stage.geo, n = set.now(b, geo), d = design(b.id) ? set.now({ ...design(b.id), t: b.t }, geo) : {}, q = set.spots(words(), geo).find(q => q.b.id === b.id), kinds = [['z', '大小'], [...b.t.replace(/\s/g, '')].length > 1 && ['sp', '字距'], q?.n > 1 && ['lh', '行距']].filter(Boolean); if (!kinds.some(([k]) => k === what)) what = 'z'; const sp = q?.sp ?? (n.sp || 0), spread = b.even || (sp !== (n.sp || 0) ? sp : 0) /* a short name goes over the whole width by itself: from there on it is set by hand */;
    const z = b.z || 1, most = q ? n.fit ? z * 1.12 / (n.v ? q.h : q.w) : .62 / q.size * z : 4, o = what === 'z' ? { min: -2, max: Math.max(.25, Math.round(Math.log2(clamp(most, 1.1, 5)) * 20) / 20), step: .05, value: Math.log2(z), base: 0, format: v => Math.round(2 ** v * 100) + '%' } : what === 'sp' ? { min: -.12, max: Math.max(1, spread), step: spread > 1 ? .03 : .01, value: sp, base: spread || d.sp || 0, format: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100)) } : { min: .8, max: 2.6, step: .05, value: q.lh, base: b.lead ? Math.max(set.pitch(d.f ? d : { ...n, lh: 0 }), q.n > (d.n || 3) ? 1.3 : 0) : q.lh /* a long text has more air by itself */, format: v => v.toFixed(2) };
    const put = v => x => { if (what === 'z') { x.z = 2 ** v; if (!v) delete x.z; } else { set.put(x, what, v); if (what === 'sp' && n.fit) x.even = spread || d.sp || .001; /* or from some point on it would jump to the whole width */ if (what === 'lh') x.lead = 1; /* set by hand */ } }, label = kinds.find(([k]) => k === what)[1]; return [kinds.length > 1 && h('div.row', segment(kinds, what, v => { what = v; show(); }, '調什麼')), dial({ ...o, label, oninput: v => { alter(put(v), { draft: true }); place(); }, onchange: v => alter(put(v)) })];
  }
  function ways() {
    const b = chosen(), geo = stage.geo, n = set.now(b, geo), q = set.spots(words(), geo).find(x => x.b.id === b.id), P = geo.pic, u = Math.min(P.w, P.h), left = q ? q.x * geo.width - P.x : 0, wide = q ? q.w * geo.width : 0, off = [left - .055 * u, left + wide / 2 - P.w / 2, P.w - .055 * u - left - wide].map(Math.abs), least = Math.min(...off), side = q && least < .03 * u ? ['0', '.5', '1'][off.indexOf(least)] : '' /* where it lies now: at the left margin, in the middle, at the right one or none of these */, full = q?.n === 1 && !n.v && wide > P.w - .15 * u /* there is no room to go anywhere */, move = f => { alter((x, w) => { set.loosen(w, geo, x.id); f(x); }); show(); };
    const turn = segment([['', '橫排'], ['1', '直排']], n.v ? '1' : '', v => move(x => { set.put(x, 'at', [.5, .5]); if (q) { set.put(x, 'x', ((q.x + q.w / 2) * geo.width - P.x - P.w / 2) / u); set.put(x, 'y', ((q.y + q.h / 2) * geo.height - P.y - P.h / 2) / u); } set.put(x, 'v', v ? 1 : undefined); set.put(x, 'st', undefined); set.put(x, 'r', undefined); set.put(x, 'fit', undefined); if (n.fit) set.put(x, 's', q ? q.size / (b.z || 1) : n.s); set.put(x, 'w', v ? .9 * P.h / u : .88); set.put(x, 'h', undefined); }), '方向');
    const to = segment([['0', ico('left')], ['.5', ico('centre')], ['1', ico('right')]], side, v => move(x => { set.put(x, 'at', [+v, x.at?.[1] ?? 0]); set.put(x, 'x', v === '0' ? .055 : v === '1' ? -.055 : 0); set.put(x, 'al', +v); }), '靠哪邊'); for (const [i, t] of ['靠左', '置中', '靠右'].entries()) to.children[i].setAttribute('aria-label', t);
    const i = words().list.indexOf(b), depth = work.kind === 'single' && !n.lies && segment([['', '在前面'], ['1', '在後面']], stage.inked?.back?.who.includes(i) ? '1' : '', async v => {
      if (v) { await stage.calm(); if (!on || find(b.id) !== words().list[i]) return; const w = structuredClone(words()); set.put(w.list[i], 'deep', 2); if (!stage.hides(w, i)) { show(); return say('字留在前面', '這裡擋不到字，或會整個蓋住。換個位置再試', true); } }
      change(e => { set.put(find(b.id, e.words), 'deep', v ? 2 : undefined); }); show(); }, '在主角的前面還是後面');
    const plan = design(b.id), keys = ['at', 'by', 'on', 'x', 'y', 'v', 'st', 'r', 'al', 'w', 'h', 'fit', 's', 'clear', 'deep', 'z', 'tall', 'square', 'wide', 'paper'], moved = plan && b.free !== 2 && (b.free || b.z || keys.some(k => JSON.stringify(k === 'la' ? 0 : plan[k]) !== JSON.stringify(b[k]) && !/tall|square|wide|paper/.test(k)));
    const home = (x, p) => { for (const k of [...keys, 'free', 'zone', 'la']) if (p[k] === undefined) delete x[k]; else x[k] = structuredClone(p[k]); };
    return [h('div.row', turn, !full && to), h('div.row', depth, moved ? btn('放回原位', () => { alter((x, w) => { home(x, plan); for (const y of w.list) if (y.free === 2 && design(y.id)?.by === x.id) home(y, design(y.id)); /* what had hung from it, hangs from it again */ }); show(); }) : !depth && h('p', '用手指直接拖，兩指可以縮放、轉向。'))];
  }

  /* ---------- fingers on the picture ---------- */
  const hands = h('div.hands', { translate: 'no' }), guide = [h('i.guide.x', { hidden: true }), h('i.guide.y', { hidden: true })]; let act = null, tapped = null, two = null, spare = null;
  /** Words on a circle or a small patch take it along. */
  const lead = b => { const o = b.lies && find(b.lies); if (!o || o.off || !PATCH.test(o.k)) return b.id; const n = set.now(o, stage.geo); return n.w && n.h !== 0 ? o.id : b.id; };
  /** The frames lie where the words lie. */
  function place() {
    if (!on) return; const { canvas, geo } = stage; if (!geo || !words()) return void hands.replaceChildren(); hands.style.width = canvas.style.width; hands.style.height = canvas.style.height; const list = set.spots(words(), geo).filter(q => !q.b.k), now = picked || (tab !== 'set' && tab !== 'text') ? cur : null, every = tab === 'ink' && whom === 'all' && !writing, own = keeps();
    const old = new Map([...hands.querySelectorAll('.hand')].map(b => [b.dataset.id, b])); for (const q of list) { const b = old.get(q.b.id) || h('button.hand', { type: 'button', 'data-id': q.b.id }); old.delete(q.b.id); b.setAttribute('aria-label', '改字：' + short(q.b.t)); b.classList.toggle('on', every ? !own(q.b) && !set.now(q.b, geo).bg : q.b.id === now && !(tab === 'ink' && whom === 'patch')); Object.assign(b.style, { left: q.x * 100 + '%', top: q.y * 100 + '%', width: q.w * 100 + '%', height: q.h * 100 + '%' }); if (!b.isConnected) hands.append(b); }
    for (const b of old.values()) b.remove(); if (!guide[0].isConnected) hands.append(...guide);
  }
  /** Shows for a moment what can be touched. The first time it is said, too. */
  const flash = () => stage.calm().then(() => { if (!on) return; if (!here.get('seen.words')) { here.set('seen.words', 1); say('點照片上的字', '就能改成你的', true); } place(); hands.classList.add('show'); setTimeout(() => hands.classList.remove('show'), 1500); }).catch(() => {});
  /** Which words does the finger mean? Those under it, of several the smallest, or the nearest ones close by. */
  function under(e) { const b = stage.canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null; for (const q of set.spots(words(), stage.geo)) { if (q.b.k) continue; const dx = Math.max(q.x * b.width - x, 0, x - (q.x + q.w) * b.width), dy = Math.max(q.y * b.height - y, 0, y - (q.y + q.h) * b.height), d = Math.hypot(dx, dy), area = q.w * q.h; if (d > 18) continue; if (!best || d < best.d - .5 || (Math.abs(d - best.d) <= .5 && area < best.area)) best = { q, d, area }; } return best?.q || null; }
  /** The finger stays ours also where it leaves the picture. */
  const take = e => { try { stage.el.setPointerCapture(e.pointerId); } catch { /* lifted already */ } };
  const span = () => [Math.hypot(two.x - act.x, two.y - act.y), Math.atan2(two.y - act.y, two.x - act.x) * 180 / Math.PI];
  const down = e => {
    if (!on || e.button || !words()) return; if (writing != null) e.preventDefault(); /* the keyboard stays */ if (act && !two && e.pointerId !== act.id) { e.stopPropagation(); if (writing != null) return; two = { id: e.pointerId, x: e.clientX, y: e.clientY }; cur = act.q.b.id; picked = true; const b = find(cur); [two.from, two.dir] = span(); two.z = b.z || 1; two.r = set.now(b, stage.geo).r || 0; act.moved = true; take(e); return; }
    if (act) return void e.stopPropagation(); const q = under(e); tapped = null; if (!q) { if (writing != null) e.stopPropagation(); return; } e.stopPropagation(); take(e); act = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, q, moved: false };
  };
  const move = e => {
    if (two && e.pointerId === two.id) { two.x = e.clientX; two.y = e.clientY; } if (!act || (e.pointerId !== act.id && e.pointerId !== two?.id)) return; e.stopPropagation(); if (e.pointerId === act.id) { act.x = e.clientX; act.y = e.clientY; } if (!act.moved && Math.hypot(act.x - act.x0, act.y - act.y0) < 8) return;
    if (writing != null) return; if (!act.moved) { act.moved = true; cur = act.q.b.id; picked = true; } spare ||= requestAnimationFrame(shift);
  };
  function shift() {
    spare = null; if (!act) return; const box = stage.canvas.getBoundingClientRect(), { geo } = stage, P = geo.pic, u = Math.min(P.w, P.h); if (!act.free) { act.free = lead(find(cur)); change(e => set.loosen(e.words, geo, act.free), { draft: true }); const b = find(act.free); act.bx = b.x; act.by = b.y; act.now = set.spots(words(), geo).find(q => q.b.id === act.free); }
    if (two) { const [far, dir] = span(), turned = ((dir - two.dir + 540) % 360) - 180, r = two.turns || Math.abs(turned) > 14 ? (two.turns = true, ((two.r + turned + 540) % 360) - 180) : two.r, k = clamp(two.z * far / Math.max(24, two.from), .25, 5); alter(b => { b.z = k; set.put(b, 'r', Math.abs(r) < 4 ? undefined : r); }, { draft: true }); return place(); }
    const q = act.now; if (!q) return; let dx = (act.x - act.x0) / box.width * geo.width, dy = (act.y - act.y0) / box.height * geo.height; const near = 7 / box.width * geo.width, W = q.w * geo.width, H = q.h * geo.height, X = q.x * geo.width + dx, Y = q.y * geo.height + dy, m = .055 * u; let gx = null, gy = null; // it holds a little at the middle and at the margins
    for (const [at, to] of [[X + W / 2, P.x + P.w / 2], [X, P.x + m], [X + W, P.x + P.w - m]]) if (Math.abs(at - to) < near) { dx += to - at; gx = to; break; } for (const [at, to] of [[Y + H / 2, P.y + P.h / 2], [Y, P.y + m], [Y + H, P.y + P.h - m]]) if (Math.abs(at - to) < near) { dy += to - at; gy = to; break; }
    guide[0].hidden = gx == null; guide[1].hidden = gy == null; if (gx != null) guide[0].style.left = gx / geo.width * 100 + '%'; if (gy != null) guide[1].style.top = gy / geo.height * 100 + '%'; change(e => { const b = find(act.free, e.words); b.x = act.bx + dx / u; b.y = act.by + dy / u; }, { draft: true }); place();
  }
  const up = e => {
    if (two && e.pointerId === two.id) { if (spare) { cancelAnimationFrame(spare); shift(); } /* the last bit of it, too */ two = null; e.stopPropagation(); if (act) { act.x0 = act.x; act.y0 = act.y; act.free = null; } return; } if (!act || e.pointerId !== act.id) return; e.stopPropagation(); if (spare) { cancelAnimationFrame(spare); shift(); } const a = act; act = null; two = null; guide.forEach(g => { g.hidden = true; });
    if (a.moved) { change(() => {}); if (tab === 'set') place(); else show(); return; } if (e.type === 'pointerup') tapped = a.q.b.id;
  };
  /** A tap: the keyboard comes only in the click itself. */
  const click = e => {
    const id = tapped ?? (e.detail ? null : e.target.closest?.('.hand')?.dataset.id); tapped = null; if (id == null) { if (writing != null) { e.stopPropagation(); finish(); } return; } e.stopPropagation(); const b = find(id); if (!b) return;
    if (writing != null) { if (id !== writing) { put(); type(id); sweep(); } else field.focus(); return; } if (tab === 'set' || tab === 'text' || (cur === id && picked && (tab !== 'ink' || whom === 'one'))) return type(id); cur = id; picked = true; if (tab === 'ink') whom = 'one'; show();
  };
  const ears = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['click', click]];
  return {
    el, /** The tab is opened, or the picture under it is another one. pick: these words */
    enter(w, pick) { if (work?.id !== w.id) { kept = last = null; /* the work that had them may be deleted by now */ body.replaceChildren(); /* the cards of the photo before */ } work = w; screen.classList.add('wording'); made = new Date(w.created || Date.now()); if (!on) { on = true; stage.el.append(hands); for (const [t, f] of ears) stage.el.addEventListener(t, f, true); view?.addEventListener('resize', fit); view?.addEventListener('scroll', fit); stage.onwords = place; stage.onlack = () => toast((navigator.onLine === false ? '沒有網路' : '字體沒有下載成功') + `，先用${PHONE}裡的字體。`, 4000); } if (pick) { cur = pick; picked = true; whom = 'one'; if (tab === 'set') tab = 'text'; } else if (!find(cur)) { cur = null; picked = false; } if (words()?.list.some(b => b.own)) show(tab); else { let shown = false; const go = (l = last) => { if (!on || work !== w || writing != null) return; const other = !!l !== !!last; last = l; if (!shown || (other && tab === 'set' && !words())) show(words() ? tab : 'set'); shown = true; }; said().then(l => go(l || null)); setTimeout(() => { if (!shown) go(); }, 250); /* a phone that is slow to look it up does not hold the panel up */ } },
    leave() { finish(); if (!on) return; on = false; screen.classList.remove('wording'); act = two = null; picked = false; drawn++; bare = null; stage.onwords = null; hands.remove(); for (const [t, f] of ears) stage.el.removeEventListener(t, f, true); view?.removeEventListener('resize', fit); view?.removeEventListener('scroll', fit); },
    /** A tap beside all words: nothing is chosen any more. -> was there something? */
    clear() { if (writing != null) { finish(); return true; } const was = picked; picked = false; if (was) { if (tab === 'ink') whom = 'all'; show(); } return was; }
  };
}
