// The light table: everything about a finished shot can still be changed here.
import { h, ico, tool, toast, segment, later, enter } from './dom.js';
import { dial } from './dial.js';
import { app, load, turnTo, VERDICTS, say as sorry } from '../app.js';
import { filmBox } from './films.js';
import { keepSheet } from './keep.js';
import { note } from './busy.js';
import { quiet } from './stage.js';
import { saveButton } from './export.js';
import { ADJ, dialFor, lookById, resolve } from '../film/looks.js';
import { ASPECTS, shapeOf, dateText, cleanDate, oddDate } from '../film/frame.js';
import { settings, works } from '../store.js';
import { SMOOTH } from '../motion.js';
import { verdict } from '../develop.js';
import { pace } from '../pace.js';
import { part } from '../part.js';
import { droid } from '../env.js';

const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * 100)), share = v => String(Math.round(v * 100)), words = (less, more = '') => v => sign(v) + (v < 0 ? less && `　${less}` : v > 0 ? more && `　${more}` : ''); // what a side does, where its name does not say it
const TONE = [['ev', 'sun', '曝光', v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace(/\.?0+$/, '')], ['contrast', 'contrast', '對比'], ['highlights', 'bright', '亮部'], ['shadows', 'dark', '暗部'], ['fade', 'fade', '褪色', words('黑色更深')], ['temp', 'temp', '色溫', words('偏冷', '偏暖')], ['tint', 'tint', '色調', words('偏綠', '偏洋紅')], ['sat', 'sat', '飽和'], ['strength', 'strength', '濃度', share]];
const FEEL = [['grain', 'grain', '顆粒', share], ['grainSize', 'grainSize', '粗細', words('更細', '更粗')], ['halation', 'halation', '紅暈', share], ['bloom', 'bloom', '柔光', words('更通透')], ['vignette', 'vignette', '暗角', words('四角變亮')], ['soft', 'soft', '柔焦', words('更銳利')], ['leak', 'leak', '漏光', share], ['dust', 'dust', '灰塵', share], ['lens', 'lens', '各鏡差異', share], ['chroma', 'chroma', '色散', share]];
const LEAKS = [1, 2, 24, 13, 6, 4, 60, 9, 11, 21, 26, 16]; // right, left, below, above in turn, orange and pink
const COUNTS = [[2, '2'], [3, '3'], [4, '4'], [6, '6'], [8, '8'], [SMOOTH, '滑順']];
const SHAPES = [['shot', '原比例'], ['3:4', '3:4'], ['4:5', '4:5'], ['1:1', '1:1'], ['9:16', '9:16'], ['4:3', '4:3'], ['3:2', '3:2'], ['16:9', '16:9'], ['5:4', '5:4'], ['2:3', '2:3']];
const TURNS = [[0, '不轉'], [90, '右轉'], [180, '倒過來'], [270, '左轉']];
const FRAMES = [['none', '無'], ['white', '白邊'], ['black', '黑邊'], ['instant', '相紙'], ['rebate', '齒孔']];

export function editScreen({ back, again }) {
  const { stage } = app; let work = null, past = [], future = [], base = null, ahead = false /* what lies in the browser is a draft */, tab = 'film', chosen = { motion: 'strength', tone: 'ev', feel: 'grain', frame: 'aspect' }, plan = null, moving = false, room = 0;
  const undo = tool('undo', '復原', () => step(past, future)), redo = tool('redo', '重做', () => step(future, past)), cap = h('div.cap', { 'aria-hidden': 'true' }, h('div')), heard = h('p.heard', { role: 'status' }) /* the same for VoiceOver, where no button says it already */, ring = h('div.spot'), play = tool('pause', '暫停', () => toggle(), '.play'), more = tool('camera', '再拍一張', () => { again(); store.now(); picture.now(); /* now, while the camera is open: the next photo does not wait for it */ }, '.again'), cover = h('div'), saving = h('div.saving', { role: 'status', hidden: true }, '存檔中');
  const save = saveButton({ work: () => work }), finder = h('div.finder', cap, heard, ring, play, more, saving, cover), panel = h('div.panel'), dock = h('nav.dock', { role: 'tablist', 'aria-label': '調整項目' });
  const el = h('section.screen.edit', { 'aria-label': '編輯' }, h('header.bar', tool('back', '回到相機', () => back()), undo, redo, h('span.grow'), save), finder, panel, dock);
  const box = filmBox({ edit: () => app.edit, onpick: pickFilm, onkeep: () => keepSheet(app.edit, { onsaved: it => { if (it) { change(e => { e.preset = it.id; e.look = it.look; }); box.follow(); } } }), onown: it => keepSheet(app.edit, { own: it, onsaved: n => { if (!n) change(e => { e.preset = null; }); box.follow(); if (n) say(n.name, n.note); } }) }); // a new name or canister leaves the corrections on this shot alone
  for (const [id, icon, text] of [['film', 'roll', '底片'], ['motion', 'wiggle', '晃動'], ['tone', 'tune', '調色'], ['feel', 'texture', '質感'], ['frame', 'layout', '版面'], ['text', 'text', '文字']]) dock.append(h('button', { type: 'button', role: 'tab', 'data-tab': id, onclick: () => show(id) }, ico(icon), text));

  /* ---------- changing the edit ---------- */
  const store = later(() => { const id = work?.id; if (!id || work.sample) return; works.update(id, { edit: structuredClone(app.edit) }); }, 400), snap = async still => { const { id } = work, t = await stage.thumb().catch(() => null); if (t) { works.update(id, { thumb: t, still }); el.onthumb?.(t); } };
  /** The small pictures for the roll, when things are quiet. Not while the finder tries another film on the shot. */
  const picture = later(async () => { if (!work || work.sample || stage.work?.id !== work.id) return; if (moving || stage.pending || !stage.wait.hidden || document.hidden) return void picture(); if (JSON.stringify(stage.edit) === JSON.stringify(work.edit)) await snap(!(stage.plan?.views.length > 1)); }, 1100); // its views may not be there yet
  /** The picture could not follow, most of the time for want of the net: nobody may believe that it did. */
  const sad = e => { if (e?.name === 'AbortError' || !el.isConnected) return; console.warn(e); toast(navigator.onLine === false ? '網路斷了，這個調整還畫不出來。連上後再動一次。' : '這個調整沒有畫出來，再動一次試試。', 5000); };
  /** f changes a copy. draft: a slider is moving, nothing is remembered yet. */
  function change(f, { draft = false } = {}) {
    const e = structuredClone(app.edit); f(e); app.edit = e; if (work) work.edit = e; stage.update(e, { draft }).catch(x => draft || sad(x)); if (draft) return;
    if (JSON.stringify(e) === JSON.stringify(base)) { if (ahead) { ahead = false; store(); } return; } past.push(base); if (past.length > 60) past.shift(); future = []; base = structuredClone(e); marks(); store(); picture();
  }
  function step(from, to) { if (!from.length) return; to.push(base); base = from.pop(); app.edit = structuredClone(base); work.edit = app.edit; stage.update(app.edit).catch(sad); marks(); store(); picture(); show(tab); if (tab === 'film') box.follow(); }
  const marks = () => { undo.disabled = !past.length; redo.disabled = !future.length; finder.classList.toggle('dated', app.edit.layout.date.on); };
  function pickFilm(item) { change(e => Object.assign(e, load(e, item, { shot: work }))); box.choose(); say(item.name, item.note); }
  /** mid: in the middle of the picture, where it hides no words, and a little longer */ let capOff; const say = (title, text = '', mid = false) => { cap.firstChild.replaceChildren(h('b', title), h('span', text)); cap.classList.toggle('mid', mid); if (mid) heard.textContent = [title, text].filter(Boolean).join('，'); cap.classList.add('on'); clearTimeout(capOff); capOff = setTimeout(() => { cap.classList.remove('on'); heard.textContent = ''; }, mid ? 2600 : 1700); };

  /* ---------- panels ---------- */
  function show(id, pick) { if (id !== 'text') pen?.leave(); tab = id; for (const b of dock.children) b.setAttribute('aria-selected', b.dataset.tab === id); if (id === 'text') return void lettering(pick); if (id === 'film') { panel.replaceChildren(box); box.start(); } else panel.replaceChildren(...{ motion: motionPanel, tone: () => { const f = lookById(app.edit.look).film; return sliders(TONE.filter(([k]) => !(k === 'strength' && f.neutral) && !(k === 'sat' && f.bw)), 'tone'); }, feel: () => { const f = lookById(app.edit.look).film; return sliders(FEEL.filter(([k]) => !(k === 'grainSize' && !grainy()) && !(k === 'chroma' && f.bw)), 'feel'); }, frame: framePanel }[id]()); }
  /** 文字: its code comes when somebody asks for it. pick: the words that were pointed at */
  let pen = null, pens = null; async function lettering(pick) {
    if (!pen) { panel.replaceChildren(h('p.empty.lone', '準備中…')); try { pen = await (pens ||= part('ui/words').then(m => m.wordsTab({ screen: el, panel, change, say }))); /* one, however often it is tapped */ } catch (e) { pens = null; console.warn(e); if (tab === 'text') panel.replaceChildren(h('div.lone', h('p', navigator.onLine === false ? '第一次用文字要連上網路。' : '文字沒有載入。'), h('button.btn.small', { type: 'button', onclick: () => show('text') }, '再試一次'))); return; } }
    if (stage.work?.id !== work?.id || !stage.plan) { panel.replaceChildren(h('p.empty.lone', '準備中…')); await null; await stage.calm(); } // another picture is just being opened: the cards and what the panels say are made from it
    if (tab !== 'text' || !el.isConnected || !work) return; if (!panel.contains(pen.el)) panel.replaceChildren(pen.el); pen.enter(work, pick);
  }
  /** items: { id, icon | text, label, moved(), control() } */
  function railOf(items, key) {
    const ctl = h('div.ctl'), rail = h('div.rail', { role: 'tablist' }); let cur = items.find(i => i.id === chosen[key]) || items[0];
    const go = it => { cur = it; chosen[key] = it.id; for (const b of rail.children) b.setAttribute('aria-selected', b.dataset.id === it.id); ctl.replaceChildren(it.control()); const on = ctl.querySelector('.seg [aria-checked=true]'); if (on) on.parentNode.scrollLeft = on.offsetLeft - (on.parentNode.clientWidth - on.offsetWidth) / 2; };
    const face = it => it.text ? h('span.o', it.text()) : h('span.o', ico(it.icon));
    rail.append(...items.map(it => h('button' + (it.moved?.() ? '.moved' : ''), { type: 'button', role: 'tab', 'data-id': it.id, onclick: e => { go(it); const b = e.currentTarget; rail.scrollTo({ left: b.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } }, face(it), it.label)));
    railOf.touch = () => { for (const b of rail.children) { const it = items.find(i => i.id === b.dataset.id); b.classList.toggle('moved', !!it.moved?.()); if (it.text) b.firstElementChild.textContent = it.text(); } };
    go(cur); requestAnimationFrame(() => { const b = rail.querySelector('[aria-selected=true]'); if (b) rail.scrollLeft = b.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2; }); return [rail, ctl];
  }
  const still = (on, loop) => { moving = on; stage.player.stay(on && !loop ? Math.max(0, stage.player.now) : null); }, grainy = () => resolve(app.edit.look, app.edit.adj).grain.amount > 0; // loop: what a slider does shows only from view to view
  const sliders = (list, key) => railOf(list.map(([k, icon, label, format = sign]) => ({ id: k, icon, label, moved: () => app.edit.adj[k] !== ADJ[k].base, control: () => {
    const { show: place, keep, ...o } = dialFor(k, app.edit.look, app.edit.adj), had = grainy(), ends = () => k === 'grainSize' && dialFor(k, app.edit.look, app.edit.adj).min !== o.min, d = dial({ ...o, value: place(app.edit.adj[k]), label, format, oninput: v => { still(true, k === 'lens'); change(e => { e.adj[k] = keep(v); }, { draft: true }); }, onchange: v => { still(false); change(e => { e.adj[k] = keep(v); if (!e.adj[k] || k === 'soft' && e.adj[k] > 0) delete e.adj[k + 'Then']; /* back at the film: from here on like any other edit */ }); if (key === 'feel' && (grainy() !== had || ends())) show('feel'); else railOf.touch(); } });
    if (k !== 'leak') return d; return h('div.duo', d, tool('shuffle', '換一種漏光', () => { change(e => { e.adj.leakSeed = LEAKS[(LEAKS.indexOf(e.adj.leakSeed) + 1) % LEAKS.length]; if (!e.adj.leak) e.adj.leak = .5; }); d.set(app.edit.adj.leak); railOf.touch(); }));
  } })), key);
  const leftOut = shots => `${shots} 張裡用了 ${plan.views.length} 張，其他離太遠或對不起來。下次每張只移動一點點。`;
  /** How much depth there is in this shot: the dial ends there, farther on nothing would change. */
  const deepest = () => Math.min(.12, Math.max(.02, plan?.available || .12));
  function motionPanel() {
    const video = work.kind === 'video', shots = work.kind === 'photos' ? work.frames.length : 0, most = room = deepest(), stiff = () => plan?.flat && !plan.single && h('p', '這次的畫面對不起來，照原樣播放，沒有立體感可以調。');
    return railOf([
      { id: 'count', label: '鏡頭數', text: () => shots || (app.edit.motion.count >= SMOOTH ? '∞' : String(app.edit.motion.count)), control: () => shots ? h('p', plan?.views.length < shots ? leftOut(shots) : `這是 ${shots} 張照片做的，每張算一個鏡頭。立體感看你拍的時候移動多遠。`) : segment(COUNTS, app.edit.motion.count, v => { change(e => { e.motion.count = +v; }); railOf.touch(); }, '鏡頭數') },
      !shots && { id: 'strength', icon: 'depth', label: '立體感', control: () => stiff() || dial({ min: .01, max: most, step: .0025, value: Math.min(most, app.edit.motion.strength), base: Math.min(.055, most), label: '立體感', format: v => (v * 100).toFixed(1).replace(/\.0$/, ''), oninput: v => { change(e => { e.motion.strength = v; }, { draft: true }); }, onchange: v => { change(e => { e.motion.strength = v; }); if (v === most && most < .12) toast(video ? '這次拍攝的左右位移就這麼多，已經是最大的立體感。' : '單張能算出的立體感就到這裡。想更立體，改用「多張」或「影片」拍。'); } }) },
      { id: 'hold', icon: 'speed', label: '速度', control: () => dial({ min: 2, max: 10, step: 1, value: 12 - app.edit.motion.hold, base: 9, label: '速度', format: v => app.edit.motion.count >= SMOOTH ? `${((12 - v) / 3).toFixed(1)} 秒來回` : `每秒 ${(30 / (12 - v)).toFixed(1).replace(/\.0$/, '')} 格`, oninput: v => change(e => { e.motion.hold = 12 - v; }, { draft: true }), onchange: v => change(e => { e.motion.hold = 12 - v; }) }) },
      { id: 'order', icon: 'order', label: '方向', control: () => (shots ? plan?.views.length : app.edit.motion.count) === 2 ? h('p', '只有兩格，怎麼排都是一左一右。鏡頭多一點，方向才有差別。') : segment([['pingpong', '來回'], ['loop', '循環'], ['reverse', '反向循環']], app.edit.motion.order, v => change(e => { e.motion.order = v; }), '方向') },
      { id: 'spot', icon: 'target', label: '主體', moved: () => !!app.edit.motion.spot, control: () => h('div.row', h('p', app.edit.motion.spot ? '定在你點的地方。再點別處就會換。' : '點一下畫面，選一個不動的主體。'), app.edit.motion.spot && h('button.btn.small', { type: 'button', onclick: () => { change(e => { e.motion.spot = null; }); show('motion'); } }, '自動')) },
      video && { id: 'at', icon: 'part', label: '視角', moved: () => app.edit.motion.at != null, control: () => { if (stiff()) return stiff(); if (plan?.available && plan.strength > plan.available * .97) return h('p', '整段位移都用上了，沒有別的視角可以選。把「立體感」調小，就能選其中一段。'); const own = app.edit.motion.at != null, auto = h('button.btn.small', { type: 'button', hidden: !own, onclick: () => { change(e => { e.motion.at = null; }); stage.calm().then(() => { if (tab === 'motion' && chosen.motion === 'at' && el.isConnected) show('motion'); }); } }, '自動'); return h('div.duo', dial({ min: 0, max: 1, step: .02, value: app.edit.motion.at ?? plan?.at ?? .5, base: own ? .5 : plan?.at ?? .5, label: '視角', format: v => v < .48 ? `偏起點 ${Math.round((.5 - v) * 200)}` : v > .52 ? `偏終點 ${Math.round((v - .5) * 200)}` : '正中', oninput: v => change(e => { e.motion.at = v; }, { draft: true }), onchange: v => { change(e => { e.motion.at = v; }); auto.hidden = false; railOf.touch(); } }), auto); } }
    ].filter(Boolean), 'motion');
  }
  function framePanel() {
    return railOf([
      { id: 'aspect', icon: 'aspect', label: '比例', control: () => { const same = SHAPES.find(([k]) => k !== 'shot' && Math.abs(ASPECTS[k] / shape() - 1) < .01)?.[0], { aspect } = app.edit.layout; return segment(same ? SHAPES.filter(([k]) => k !== same) : SHAPES, aspect === same ? 'shot' : aspect, v => { change(e => { e.layout.aspect = v; }); loose(); }, '比例'); } }, // the shape that the shot has anyway is not offered twice
      { id: 'border', icon: 'border', label: '邊框', moved: () => app.edit.layout.border !== 'none', control: () => segment(FRAMES, app.edit.layout.border, v => { change(e => { e.layout.border = v; }); railOf.touch(); }, '邊框') },
      { id: 'date', icon: 'date', label: '日期', moved: () => app.edit.layout.date.on, control: dateControl },
      { id: 'zoom', icon: 'zoom', label: '縮放', moved: () => app.edit.layout.zoom > 1, control: () => { const d = dial({ min: 1, max: 2.5, step: .05, value: app.edit.layout.zoom, base: 1, label: '縮放', format: v => v === 1 ? plan?.crop.loose ? '拖畫面可移動' : '不裁切' : `${v.toFixed(2).replace(/0$/, '')}×　拖畫面可移動`, oninput: v => change(e => { e.layout.zoom = v; }, { draft: true }), onchange: v => { change(e => { e.layout.zoom = v; }); railOf.touch(); said(); } }), said = () => stage.calm().then(d.again, () => {}); /* only the new plan knows whether there is room to move it */ said(); return d; } },
      { id: 'turn', icon: 'turn', label: '轉向', moved: () => !!app.edit.layout.turn, control: () => segment(TURNS, app.edit.layout.turn || 0, v => { change(e => turnTo(e, v)); railOf.touch(); }, '轉向') }
    ], 'frame');
  }
  function dateControl() {
    const d = () => app.edit.layout.date, text = h('input.field', { onkeydown: e => { if (enter(e)) text.blur(); }, type: 'text', inputmode: 'text', maxlength: 12, value: d().text || dateText(new Date(work.created)), 'aria-label': '日期文字', enterkeyhint: 'done', onchange: () => { const t = cleanDate(text.value), odd = oddDate(text.value); if (odd) toast(t.trim() ? '日期只能印數字，其他的字拿掉了。' : '日期只能印數字，先照原來的印。', 4000); if (odd && !t.trim()) return void (text.value = d().text || dateText(new Date(work.created))); text.value = t; change(e => { e.layout.date = { on: !!t.trim(), text: t }; }); seg.set(t.trim() ? 'on' : 'off'); railOf.touch(); } });
    const seg = segment([['off', '不印'], ['on', '印上']], d().on ? 'on' : 'off', v => { if (!text.value.trim()) text.value = dateText(new Date(work.created)); change(e => { e.layout.date = { on: v === 'on', text: text.value }; }); railOf.touch(); }, '日期'); return h('div.row', seg, text);
  }

  /* ---------- touching the picture ---------- */
  function toggle(on = stage.paused) { stage.paused = !on; on ? stage.player.play() : stage.player.pause(); play.replaceChildren(ico(on ? 'pause' : 'play')); play.setAttribute('aria-label', on ? '暫停' : '播放'); }
  const at = e => { const b = stage.canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  let down = null, hold = 0;
  const bare = on => { if (stage.player.bare === on) return; stage.player.bare = on; stage.player.redraw(); if (on) say('原片'); else cap.classList.remove('on'); };
  finder.addEventListener('pointerdown', e => { if (e.button || (down && !e.isPrimary) /* a second finger */ || !stage.el.contains(e.target) || !el.isConnected) return; clearTimeout(hold); stage.el.setPointerCapture?.(e.pointerId); down = { id: e.pointerId, x: e.clientX, y: e.clientY, c: stage.centre(), moved: false }; hold = setTimeout(() => { if (down && !down.moved) { down.long = true; bare(true); } }, 330); });
  finder.addEventListener('pointermove', e => {
    if (!down || down.long || e.pointerId !== down.id) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) < 9) return; down.moved = true; clearTimeout(hold); if (!(down.can ??= movable())) return; /* for the whole way, whatever each plan on it says */
    const b = stage.canvas.getBoundingClientRect(); change(q => { q.layout.centre = stage.drag(down.c, dx / b.width, dy / b.height); }, { draft: true });
  });
  /** The shape or the zoom leaves out a part of the picture: a finger brings it back. */
  const movable = () => !!plan && (app.edit.layout.zoom > 1 || plan.crop.loose), loose = () => stage.calm().then(() => { const a = ASPECTS[app.edit.layout.aspect]; if (el.isConnected && a && Math.abs(a / shape() - 1) > .05 && plan?.crop.loose) say('拖一下畫面', '選要留下的部分'); }).catch(() => { /* said elsewhere */ });
  const shape = () => shapeOf(app.edit.layout, work.w / work.h);
  for (const t of ['pointerup', 'pointercancel']) finder.addEventListener(t, e => {
    if (!down || e.pointerId !== down.id) return; clearTimeout(hold); const d = down; down = null; if (d.long) return bare(false); if (d.moved) { if (d.can) change(() => {}); return; } if (t === 'pointercancel') return;
    const [u, v] = at(e), choosing = tab === 'motion' && chosen.motion === 'spot'; if (tab === 'text') return void pen?.clear(); if (!choosing) { const id = stage.wordAt(u, v); if (id) return show('text', id); } const s = stage.spotAt(u, v); if (!s) return; const f = finder.getBoundingClientRect(); ring.style.left = e.clientX - f.left + 'px'; ring.style.top = e.clientY - f.top + 'px'; ring.classList.add('on'); setTimeout(() => ring.classList.remove('on'), 900);
    change(q => { q.motion.spot = s; }); say('主體定在這裡', '它不動，前後景繞著它晃'); if (tab === 'motion' && chosen.motion === 'spot') show('motion');
  });
  addEventListener('keydown', e => { if (!el.isConnected || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); step(...(e.shiftKey ? [future, past] : [past, future])); } else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); toggle(); } });

  /* ---------- coming and going ---------- */
  /** Android's "back" (the gesture or the key): out of the writing, then to the camera, and only from there out of the app. A sheet that is open comes first: it listens for itself, but this one is asked before it when the picture was done behind it. */
  let way = null; const listen = on => { way?.destroy(); way = null; if (!on || !droid || !globalThis.CloseWatcher) return; way = new CloseWatcher(); way.onclose = () => { way = null; if (!el.isConnected) return; const top = [...document.querySelectorAll('dialog[open]')].pop(); if (top) { top.shut?.(); return listen(true); } if (!el.classList.contains('writing')) return void back(); pen?.clear(); listen(true); }; };
  stage.ongone = w => { if (w === work && el.isConnected) el.enter(w); }; // says that the picture could not be painted
  works.watch(() => { saving.hidden = !work || !works.saving(work.id); });
  el.enter = async (w, { fresh = false, rescue, film = null } = {}) => {
    listen(true); work = w; app.work = w; app.edit = structuredClone(w.edit); base = structuredClone(app.edit); past = []; future = []; if (film) { app.edit = load(app.edit, film, { shot: w }); if (JSON.stringify(app.edit) !== JSON.stringify(base)) { past.push(base); w.edit = app.edit; base = structuredClone(app.edit); store(); picture(); } } marks(); finder.prepend(stage.el); stage.player.bare = false; cover.replaceChildren(); stage.onplan = p => { plan = p; if (tab === 'motion' && !moving && work.kind !== 'photos' && Math.abs(deepest() - room) > .001) show('motion'); }; show(tab === 'film' || fresh ? 'film' : tab); toggle(!quiet);
    try { if (stage.work?.id === w.id && (stage.pending || stage.plan?.views.length > 1)) await stage.update(app.edit); else await stage.open(w, app.edit); } catch (e) { if (work === w && e?.name !== 'AbortError') { console.warn(e); pace.bad('畫面', e); cover.replaceChildren(note('畫面沒有畫完', sorry(e), [['再試一次', () => { stage.work = null; el.enter(w); }], ['知道了', null, true]])); } return; } if (work !== w) return; plan = stage.plan; save.start(); saving.hidden = !works.saving(w.id); if (!w.thumb || w.still) picture();
    const bad = verdict(w); if (fresh && bad) { const [title, text] = VERDICTS[bad === 'small' && w.kind !== 'video' ? 'tiny' : bad]; cover.replaceChildren(note(title, text, [bad !== 'small' && w.kind !== 'single' && ['改用單張立體', () => rescue?.(w)], ['就這樣', null, true]].filter(Boolean))); } else {
      const first = !settings.get('seen.edit'), shots = w.kind === 'photos' ? w.frames.length : 0; if (first) { settings.set('seen.edit', 1); setTimeout(() => say('點畫面選主體', '長按看原片'), 700); }
      if (fresh) setTimeout(() => stage.calm().then(() => { if (work !== w) return; loose(); if (plan?.views.length > 1 && plan.views.length < shots) toast(leftOut(shots), 6000); }).catch(() => { /* said elsewhere */ }), first ? 2700 : 700);
    }
  };
  el.leave = async () => { listen(false); if (!work) return; pen?.leave(); save.stop(); work.edit = structuredClone(app.edit); moving = false; stage.player.stay(null); stage.player.bare = false; stage.paused = quiet; store.now(); if ((!work.thumb || stage.single && stage.plan?.views.length === 1 /* the flat photo in a new shape */) && !work.sample && stage.work?.id === work.id && !stage.wait.hidden) { await snap(true); picture(); } /* its views are still being painted: one still picture is better than none, or than one in the shape of before */ else { if (stage.pending) await Promise.race([stage.calm(), new Promise(r => setTimeout(r, 1200))]); /* letters on their way: the small picture is to have them, too */ await picture.now(); } stage.onplan = null; app.work = null; };
  /** A question about the work on the table: it goes when another one comes. False when something else is being said. */
  el.ask = q => { if (cover.childElementCount) return false; cover.append(q); return true; };
  /** The page goes out of sight: what was changed in the last moment is written now. */
  el.hurry = () => { if (!work) return; if (JSON.stringify(app.edit) !== JSON.stringify(base)) { ahead = true; store(); } /* somebody is just writing: when the phone throws the page away meanwhile, that is not lost */ store.now(); };
  /** The small pictures for the roll, now. */
  el.print = () => picture.now(); el.film = item => pickFilm(item); el.work = () => work; el.touched = () => past.length + future.length > 0; el.apply = change; return el;
}
