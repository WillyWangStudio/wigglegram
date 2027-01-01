// The camera: finder, films, shutter. In the Claude app the phone's own camera takes the pictures, in Safari there is a live sweep.
import { h, ico, tool, toast, segment, clamp, flip } from './dom.js';
import { geometry } from '../film/frame.js';
import { app, load, loadNext, loaded, say, films } from '../app.js';
import { filmBox } from './films.js';
import { keepSheet } from './keep.js';
import { busy, note } from './busy.js';
import { confirm } from './sheet.js';
import { helpSheet, safariLink, outside } from './help.js';
import { settings, works, trace, tray as shelved } from '../store.js';
import { canLive, cameraState, ios, appView, facts, inClaude, insideOf, DEVICE, PHONE, HAND, HELD, MAKE } from '../env.js';
import { privacySheet } from './privacy.js';
import { pick, isVideo, keepBytes, letGo } from '../media/pick.js';
import { developClip, developSingle, developShots, PhotoSet, seen as front, verdict } from '../develop.js';
import { planOptions } from './stage.js';
import { warm, cool } from '../depth/single.js';
import { part } from '../part.js';
import { pace } from '../pace.js';
import * as install from '../install.js';
const HINT = { // one line above the modes until each has been used once
  sweep: '按快門打開相機', rest: '放著沒用，相機先關了。按快門再打開', live: `按快門，${HAND}跟著光點往旁邊平移`, one: '拍一張，自動算出前後景再晃動', many: `拍 2～4 張，${HAND}每次往旁邊移一點，第二張就會動`, clip: '選一段邊拍邊往旁邊平移的影片'
};
const SET = { '': '會動了。再拍一張更立體，或直接沖洗', last: '會動了。再拍一張就自動沖洗', odd: '紅框的對不起來，先跳過。可以拿掉重拍', flat: '這幾張對不起來，拿掉一張再拍', still: '幾乎沒有左右移動，再往旁邊移一點拍', turned: `${HAND}只有轉動，${HELD}往旁邊移再拍` }; // what the finder says about the photos in the tray
const GLYPH = { sweep: '', one: '', many: 'plus', clip: 'video' }, MOST = 12, LENSES = 4; // so many photos are a set, as in the cameras with four lenses: it is developed without being asked

/** open(work): to the light table. come(): the finder is wanted again, a photo is on its way to it. */
export function shootScreen({ open, roll, come }) {
  let modes = [canLive() && ['sweep', '掃拍'], ['one', '單張'], ['many', '多張'], ['clip', '影片']].filter(Boolean); // the first one is where a new person starts: the fewest taps
  let mode = settings.get('mode', null), live = null, shots = [], work = null, last = null, proof = null, stop = null, trial = null, taps = [], seen = null, aimed = false; /* what is being developed was aimed at in this finder */ if (!modes.some(m => m[0] === mode)) mode = modes[0][0];
  const stage = app.stage, chip = h('button.chip', { type: 'button', onclick: () => look() }), cover = h('div'), tray = h('div.tray', { hidden: true }), guide = h('div.sweep', { hidden: true }, h('i', ico('next')));
  const choose = v => { setMode(v); if (v === 'sweep') startLive(); }; let seg = segment(modes, mode, choose, '拍攝方式'); const hint = h('p'), vow = !inClaude && ![...modes, ['help']].some(m => settings.get('seen.' + m[0])) && h('button.vow', { type: 'button', onclick: () => privacySheet() }, `照片只在${DEVICE}裡處理，不會上傳`, ico('next')), modeBar = h('div.modes', vow, hint, seg); // vow: until the first shot has been made
  cameraState().then(s => { if (s !== 'unavailable' || live) return; modes = modes.filter(m => m[0] !== 'sweep'); if (mode === 'sweep') setMode(modes[0][0], false); const n = segment(modes, mode, choose, '拍攝方式'); seg.replaceWith(n); seg = n; });
  const finder = h('div.finder', { onclick: e => { if (!e.target.closest('button,.note,.busy')) look(); } }, chip, tray, guide, modeBar, cover);
  const box = filmBox({ edit: () => app.next, onpick: take, onkeep: () => keepSheet(app.next, { onsaved: it => it && take(it) }), onown: it => keepSheet(app.next, { own: it, onsaved: n => { const on = n && trial; take(n || films()[1]); if (!on) { trial = null; label(); if (!live && work) stage.update(viewEdit()); } } }) }); // the shot in the finder keeps its look when its film is renamed or thrown away
  const glyph = h('b'), shutter = h('button.shutter', { type: 'button', onclick: press }, glyph), pile = h('span.pic', { 'aria-hidden': 'true' });
  const get = h('button.get', { type: 'button', onclick: () => { cover.querySelector('.note.app')?.remove(); /* it asks the same */ install.go(); } }, ico('phone'), h('span')), give = tool('code', '傳給朋友', () => install.pass()), offer = () => { const k = install.how(); get.hidden = !k; get.classList.toggle('calm', !!settings.get('seen.install')); get.ariaLabel = get.lastChild.textContent = k === 'phone' ? '裝到手機' : '裝成 App'; give.hidden = !install.there(); if (!k) cover.querySelector('.note.app')?.remove(); }; offer(); install.watch(offer); // who has it can hand it on
  const el = h('section.screen.shoot', { 'aria-label': '拍攝' }, h('header.bar', h('h1.mark', '晃片'), h('span.lens', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), get, give, tool('help', '怎麼拍、怎麼存', () => helpSheet())), finder, box,
    h('footer.deck', h('button.side', { type: 'button', onclick: album }, ico('images'), '相簿'), shutter, h('button.side', { type: 'button', onclick: roll }, pile, '底片匣')));

  /** On top of what is set, which another open page may have changed meanwhile. taps: before the account has answered they are put on top once more, see reload. */
  function take(item) { trial = item; taps.push(item); app.keepNext(loadNext(settings.get('next', app.next), item)); dress(); }
  const dress = () => { box.follow(); label(); live ? stage.liveLook(app.next) : seen ? stage.proof(null, app.startEdit(seen, aimed)) : work && !stage.asleep && stage.update(viewEdit()); };
  /** A tap on the picture: the shot in the finder goes to the light table. */
  const look = () => { if (live || stop || !work) return; work === proof ? wash() : open(work, { film: trial }); };
  /** How the shot in the finder looks: as it was left, or with the film that was tapped here. The example wears what is loaded. */
  const viewEdit = () => work.sample || !work.edit ? app.startEdit(work) : trial ? load(work.edit, trial, { shot: work }) : work.edit;
  const label = () => { const it = loaded(live || !work ? app.next : viewEdit()); chip.disabled = !!live || !work; chip.replaceChildren(live || !work ? it.name : `${work.sample ? '範例' : work === proof ? `這 ${work.frames.length} 張` : '上一張'}・${it.name}`, ...(chip.disabled ? [] : [ico('next')])); };
  /** What the shutter does in this mode, with the live finder off. */
  const idle = () => { shutter.setAttribute('aria-label', { sweep: '掃拍', one: '拍一張', many: '拍下一張', clip: '選影片' }[mode]); hint.textContent = settings.get('seen.' + mode) ? '' : HINT[mode]; };
  function setMode(v, chosen = true) { mode = v; if (chosen) settings.set('mode', v); glyph.replaceChildren(...(GLYPH[v] ? [ico(GLYPH[v])] : [])); if (v !== 'sweep') { callOff(); endLive(); } showTray(); idle(); lay(); if (up) getReady(); }

  /** 單張 needs a network of 25 MB: whoever has used it before finds it ready, everybody else gets it while the camera is open. */
  let soon = 0; const getReady = (ms = 700) => { clearTimeout(soon); if (mode === 'one' && settings.get('seen.one')) soon = setTimeout(() => { if (mode === 'one' && el.isConnected && !document.hidden) warm(); }, ms); };

  /* ---------- pressing the shutter ---------- */
  /** The shutter lies on the light table too. The finder comes back with the photo; whoever returns without one stays there. */
  let moving = false; /** straight: what has come is developed at once, so nothing else is painted before. */
  const home = async (straight = false) => { if (el.isConnected) return; moving = true; try { await come(true, straight); } finally { moving = false; } };
  el.again = () => mode === 'sweep' ? void come(false).then(() => { if (!live && !coming) startLive(); }) : press();
  function press() { // everything that opens the camera or the library has to start inside this tap
    if (stop || moving) return void (el.isConnected || toast('上一張還在沖洗，好了再拍。')); if (mode === 'sweep') return live ? sweep() : startLive();
    if (mode === 'many' && shots.length >= MOST) return toast(`一組最多 ${MOST} 張。先沖洗，或拿掉幾張再拍。`, 5000);
    stage.rest(); // the camera needs the memory
    if (mode === 'one') { app.engine.rest(); phone({ accept: 'image/*', capture: true }, async f => { const p = await keepBytes(f[0]); shots.push(p); shelved.keep(shots); await home(true); one(p, [p]); }); return void warm(); }
    if (mode === 'many') return phone({ accept: 'image/*', capture: true }, async f => { settings.set('seen.many', 1); await add(f); goOn(); });
    library({ accept: 'video/*' });
  }
  function album() { if (stop || moving) return; callOff(); endLive(); if (mode === 'one') warm(); library({ accept: 'image/*,video/*', multiple: true }); }
  /** The phone's own camera or library. got(files); when the person goes back without any, all goes on as before. */
  function phone(what, got) { more++; pace.press(); pick(what).then(async f => { more--; if (f.length) { pace.came(); if (await got(f) !== false) letGo(); return; } if (more) return; /* two taps: the other one is still open */ lay(due); el.back(); goOn(); }).catch(async e => { if (say(e)) await home(); /* the word about it stands in the finder */ fail(e); }); }
  /** The camera has closed: the picture goes on, or what has come for the finder meanwhile is shown. */
  const goOn = () => !stop && el.isConnected && work ? show() : stage.again();
  /** iOS copies or converts the video before it gives it to us, and shows nothing meanwhile. */
  function library(what) { phone(what, async f => { idle(); await home(!(mode === 'many' && shots.length)); return any(f); }); if (ios) hint.textContent = `選好影片後 ${MAKE} 會先轉檔，等幾秒，別重按`; }
  function any(files) { const clips = files.filter(isVideo), pics = files.filter(f => !isVideo(f)); settings.set('seen.clip', 1); if (clips.length && files.length > 1) toast('一次做一支影片，先做第一支。', 5000); if (clips.length) return clip(clips[0]); if (mode === 'many' && shots.length) return add(pics).catch(fail); if (pics.length > MOST) toast(`一組最多 ${MOST} 張，先用前 ${MOST} 張。`, 5000); if (pics.length > 1) return develop(photos(pics.slice(0, MOST))); return one(pics[0]); }
  /** lie: for a film of the finder, which may not say how the phone was held */
  const clip = (f, lie) => develop(async o => { const { openClip } = await part('media/clip'); let turn = lie ? null : 0; return developClip(async () => { let c; const t = performance.now(), open = turn => openClip(f, { signal: o.signal, turn }); try { c = await open(turn || 0); if (turn === null) { for (let k = 0; turn === null; k++) try { turn = await lie(c); } catch (e) { console.warn(e); /* a call or the lock may have stopped the decoder: once more, with the film opened anew */ await front(); const n = !k && !o.signal.aborted && await open(0).catch(() => null); if (n) { c.close(); c = n; } else turn = 0; } if (turn) { c.close(); c = await open(turn); } } facts['最近的影片'] = `${c.codec} ${c.width}×${c.height} ${(c.frameTimes.length / Math.max(.1, c.duration)).toFixed(0)} fps ${c.duration.toFixed(1)} 秒 ${(f.size / 1e6).toFixed(1)} MB${c.hdr ? ' HDR' : ''}${turn ? `，轉了 ${turn} 度` : ''}，${c.kind}，打開 ${Math.round(performance.now() - t)} ms`; } catch (e) { throw e.name === 'AbortError' || e.code === 'read' ? e : Object.assign(e, { code: 'codec' }); } return c; }, app.engine, { ...o, first: firstOf }); });
  /** The frames that the first picture of a clip needs: the plan with what is loaded in the camera. */
  const firstOf = async w => { const p = await app.engine.plan(w.id, planOptions(w, app.startEdit(w, aimed)), w.analysis); return p ? p.views.map(v => v.frame) : w.frames.map((_, i) => i); };
  const set = new PhotoSet(app.engine), photos = files => o => new PhotoSet(app.engine).work(files, o), wash = auto => { if (auto !== true) pace.came(); /* a tap: the person waits from here, not from the last photo */ const all = [...shots]; return develop(o => set.work(all, o), all); };
  /** The photos in the tray are read and matched while the next one is being taken. As soon as two of them fit, they move in the finder. */
  let laid = 0, more = 0, due = false, odds = []; // odds: the photos that do not fit the others. more: the camera is open for one more, or the question whether one of them goes: the set is not finished yet. due: it would be developed otherwise
  /** full: the last photo of a set has just come in. If they do not fit, all stay in the tray, and the finder says why. */
  async function lay(full = false) {
    due = false; const turn = ++laid, files = mode === 'many' ? [...shots] : [], w = await set.lay(files); if (turn !== laid || stop || live) return; const bad = w ? verdict(w) : null;
    const p = w && !['flat', 'still'].includes(bad) ? w : null, odd = p && bad !== 'turned' ? files.length - p.analysis.cams.filter(Boolean).length : 0;
    odds = odd ? files.filter((_, i) => !p.analysis.cams[i]) : []; tray.querySelectorAll('.shot').forEach((b, i) => mark(b, files[i], i));
    if (w) hint.textContent = SET[bad && SET[bad] ? bad : odd ? 'odd' : files.length === LENSES - 1 ? 'last' : '']; else idle(); if (full && p && !odd && bad !== 'turned') { if (!more) return wash(true); due = true; } if (p === proof) return; proof = p; work = proof || last; if (el.isConnected) show();
  }
  const one = (f, used = []) => { app.engine.rest(); settings.set('seen.one', 1); return develop(o => developSingle(f, { ...o, fine: pace.fine() }), used, [f]); };

  const mark = (b, f, i) => { const bad = odds.includes(f); b.classList.toggle('odd', bad); b.setAttribute('aria-label', `第 ${i + 1} 張${bad ? '對不起來' : ''}，拿掉`); return b; };
  /** The page has the only copy of these photos: they wait here until they are developed. 單張 shows the one that was taken last. */
  function showTray() {
    const all = mode === 'many' ? shots : mode === 'one' ? shots.slice(-1) : []; tray.hidden = !all.length;
    tray.replaceChildren(...all.map((f, i) => { f.url ||= URL.createObjectURL(f); return mark(h('button.shot', { type: 'button', style: { 'background-image': `url(${f.url})` }, onclick: () => drop(f) }), f, i); }), ...(!all.length ? [] : all.length < 2 ? [h('button.btn.small.quiet', { type: 'button', onclick: () => { pace.came(); one(all[0], [all[0]]); } }, '只用這張'), h('button.btn.small', { type: 'button', onclick: press }, '再拍一張')] : [h('button.btn.small', { type: 'button', onclick: wash }, `沖洗 ${shots.length} 張`)]));
  }

  /** Photos for the set that is being collected, from the camera or the library. */
  async function add(files) { const room = Math.max(0, MOST - shots.length); if (files.length > room) toast(room ? `一組最多 ${MOST} 張，多的 ${files.length - room} 張沒有放進來。` : `一組最多 ${MOST} 張。先沖洗，或拿掉幾張再加。`, 5000); let lost = null; more++; /* one is still on its way: the set is not developed without it */ for (const f of files.slice(0, room)) try { const p = await keepBytes(f); shots.push(p); /* not in one: while it is read, shots may have become another list */ } catch (e) { lost = e; } more--; shelved.keep(shots); await home(); showTray(); lay(shots.length >= LENSES); if (lost) fail(lost); /* the others are there */ }
  /** The page holds the only copy of these photos, so it asks first, and shows which one it is. */
  async function drop(f) { more++; const yes = await confirm('拿掉這張？', '剛拍的照片沒有存進相簿，拿掉就找不回來了。', '拿掉', true, h('img.look', { src: f.url, alt: '' })); more--; if (!yes || !shots.includes(f)) return void lay(due); shots.splice(shots.indexOf(f), 1); URL.revokeObjectURL(f.url); shelved.keep(shots); showTray(); lay(); }

  /* ---------- developing ---------- */
  const washing = new Set(), STEPS = { read: ['讀取畫面', 0, .3], align: ['對位', .3, .5], print: ['沖洗', .8, .2], model: ['下載判斷遠近的資料', 0, .6], depth: ['判斷遠近', .6, .4] };
  /** used: the photos in the tray that it is made from. They go when it has worked; one that was taken meanwhile stays. from: what it is made from, wherever that lay: a photo of 不留底 makes a work of 不留底. -> did it work? */
  async function develop(run, used = [], from = used) {
    if (used.some(f => washing.has(f))) return; const fleeting = trace.none() || from.some(trace.holds), over = works.making(); pace.start(); for (const f of used) washing.add(f); // once is enough, also when its button is tapped in the moment before it begins by itself
    const c = new AbortController(), b = busy(() => { c.abort(); app.engine.reset(); }); callOff(); stop = c; aimed = !!live; const held = live?.still(); endLive(!!held); modeBar.hidden = tray.hidden = true; cover.replaceChildren(b.el); b.step('準備中', 0); let t = 0; const see = () => { b.el.classList.add('see'); chip.hidden = true; }; if (held) { seen = { w: held.width, h: held.height, created: Date.now() }; stage.proof(held, app.startEdit(seen, aimed)); } if (held || used.length > 1 && proof) { see(); pace.seen(); } // the sweep ends on its last picture, not on the shot before it
    let w = null; try {
      w = await run({ signal: c.signal, onSight: (image, w, h) => { if (c.signal.aborted || proof || held || !el.isConnected) return; seen = { w, h, created: Date.now() }; stage.proof(image, app.startEdit(seen, aimed)); see(); pace.seen(); }, onStep: (s, p, small) => { const [text, a, k] = STEPS[s] || [s, 0, 1]; t = Math.max(t, a + k * p); b.step(text, t, small); } }); if (c.signal.aborted) return void (w = null);
      for (const f of used) if (f.url) URL.revokeObjectURL(f.url); shots = shots.filter(f => !used.includes(f)); if (used.length > 1) { set.clear(); proof = null; } w.edit = app.startEdit(w, aimed); works.save(w, fleeting).then(ok => { if (ok) shelved.keep(shots); else toast(say({ code: 'storage' })); if (ok && works.brief && !warned) { warned = true; toast(`這個視窗一關，拍的就不見了。喜歡的先存到${PHONE}。`, 7000); } }); // iOS may end the page at any moment: the photos stay on their shelf until the work is written
    } catch (e) { w = null; if (!c.signal.aborted) { pace.bad('沖洗', e); fail(e, () => develop(run, used, from)); } } finally { over(); stop = null; for (const f of used) washing.delete(f); if (!w) cool(); b.el.remove(); modeBar.hidden = false; chip.hidden = false; showTray(); }
    const here = el.isConnected; seen = null; if (w) here ? (await open(w, { fresh: true }), stage.work === w && stage.plan && pace.moves(w, stage.plan.views.length)) : (toast('剛拍的那張沖好了，在底片匣裡。', 5000), works.known().then(() => works.upload(w)).catch(e => toast(say(e), 6000))); else if (here) show(); // meanwhile another work may lie on the light table: it stays there
    return !!w;
  }
  /** again: the same once more, offered where that can help (a download, memory). */
  function fail(e, again) { const text = say(e); if (!text) return; console.warn(e); cover.replaceChildren(note('沒有拍成', text, [again && !/^(few|still|match|read|codec|nothing)$/.test(e?.code) && ['再試一次', again], ['知道了', null, !!again]].filter(Boolean))); }

  /* ---------- live camera ---------- */
  const REST = 3 * 60e3; let touched = 0; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { touched = Date.now(); }, { capture: true, passive: true });
  let coming = null, lit = 0, site = false, up = false, looked = false; // coming: the camera is being opened. up: the screen has been set. looked: we know whether photos still wait. lit: when the camera went off last in this visit. site: this browser lets the page use it without a question
  if (!inClaude) try { navigator.permissions.query({ name: 'camera' }).then(s => { site = s.state === 'granted'; wake(); }, () => {}); } catch { /* then the shutter opens it */ }
  /** The finder opens by itself where that brings no question. Safari forgets an "allow" a minute after the camera went off, unless the person has settled it for this site. */
  const wake = () => { if (up && looked && mode === 'sweep' && !live && !coming && !stop && !more && el.isConnected && !document.hidden && !document.querySelector('dialog[open]') && (site || lit && Date.now() - lit < 55e3)) startLive(true); };
  /** The camera is not wanted any more before it has come. */
  const callOff = () => { const c = coming; if (!c) return; coming = null; if (stop === c) stop = null; for (const b of cover.querySelectorAll('.busy')) b.remove(); if (!live) idle(); };
  /** calm: nobody has asked for it just now. Then everything else goes on meanwhile, and nothing is said when it does not work. The shutter makes it a wish. */
  async function startLive(calm = false) {
    if (live || stop || calm && coming) return; const c = coming || { calm }, asked = () => { stop = c; c.calm = false; const b = busy(callOff); cover.replaceChildren(b.el); b.step('打開相機', .3, `${ios ? MAKE + ' ' : '瀏覽器'}會問要不要讓網頁用相機，請按「允許」。`); };
    if (calm) hint.textContent = '打開相機…'; else asked(); if (coming) return; coming = c;
    try { const { openLive } = await part('media/live').catch(e => { throw Object.assign(new Error(e?.message), { code: 'part' }); }), l = await openLive(finder); if (coming !== c || mode !== 'sweep' || !el.isConnected || document.hidden) { lit = Date.now(); return l.stop(); } live = l; touched = Date.now(); live.onlost = () => endLive(); stage.live(live.video, app.next); tick(); label(); shutter.setAttribute('aria-label', '開始掃拍'); cover.replaceChildren(); hint.textContent = HINT.live; }
    catch (e) { if (coming !== c) return; endLive(); if (c.calm) { site = false; lit = 0; return console.warn(e); } if (e?.code === 'part') return void cover.replaceChildren(note('相機沒有打開', say(e), [['再試一次', () => startLive()], ['知道了', null, true]])); cover.replaceChildren(note('相機沒有打開', e?.name === 'NotAllowedError' ? (inClaude ? '剛才按了「允許」的話，頁面會自己重新整理，回來後再按一次快門就好。按了不允許，可以改用「單張」或「多張」。' : `這裡不能直接用相機，或剛才按了不允許。可以改用「單張」或「多張」，${PHONE === '電腦' ? '選已經拍好的照片' : `用${ios ? ` ${MAKE} ` : '手機'}內建相機拍`}。`) : '找不到可以用的後鏡頭。可以改用「單張」或「影片」。', [['改用單張', () => { seg.set('one'); setMode('one'); }], ['知道了', null, true]])); }
    finally { if (coming === c) callOff(); }
  }
  const tick = (n = 0) => { if (!live) return; if (Date.now() - touched > REST && !live.since) { endLive(); lit = 0; hint.textContent = HINT.rest; return; } if (n % (live.recording ? 4 : 2) === 0) stage.liveFrame(live.video); live.id = requestAnimationFrame(() => tick(n + 1)); }; // 30 pictures a second are enough, fewer while the recorder needs the phone
  /** quiet: something else comes into the finder. */
  function endLive(quiet = false) { if (!live) return; cancelAnimationFrame(live.id); const l = live; live = null; lit = Date.now(); l.stop(); guide.hidden = true; shutter.classList.remove('rec'); idle(); if (!quiet) show(); }
  async function sweep() {
    const l = live, dot = guide.firstChild; if (l.since) return void (performance.now() - l.since > 600 && l.recording?.finish()); l.since = performance.now(); /* a second tap ends it, a double tap does not */ guide.hidden = false; modeBar.hidden = true; shutter.classList.add('rec'); shutter.setAttribute('aria-label', '提早結束');
    try {
      const got = await l.sweep(p => { dot.style.left = clamp(p, 0, 1) * 100 + '%'; }).finally(() => { l.since = 0; }); pace.came(); guide.hidden = true; shutter.classList.remove('rec'); modeBar.hidden = false; settings.set('seen.sweep', 1);
      if (got.file) await clip(got.file, got.lie); else await develop(o => developShots(got.shots, app.engine, o));
    } catch (e) { guide.hidden = true; shutter.classList.remove('rec'); modeBar.hidden = false; if (e?.empty) { l.shy = true; return void cover.replaceChildren(note('沒有錄到畫面', '再按一次快門，我換一種方式拍。', [['好']])); } fail(e); }
  }

  /* ---------- coming and going ---------- */
  const seat = () => { finder.prepend(stage.el); stage.player.bare = false; label(); };
  async function show() { // the last work, or the sample, in the film that is loaded
    seat(); if (!work) return; if (stage.work?.id !== work.id) await stage.open(work, viewEdit()).catch(() => {}); else { await stage.update(viewEdit()); if (stage.plan) stage.play(); /* else it is just being opened */ }
  }
  let begun, warned = false, told = false, guest = insideOf !== null; /* a link that was opened inside another app: said once */ /** kept: the film that was tapped or asked for by a link stays on the shot. dark: the camera does not open by itself. straight: something is developed in a moment. */
  el.enter = async (w, { kept = false, dark = false, straight = false } = {}) => {
    if (!kept) trial = null; last = w; work = proof || last; if (stop && !finder.contains(stage.el)) return show(); if (live || stop) return; /* the camera stays on, the shot is there when it goes off */ box.start(); setMode(mode, false); if (straight) tray.hidden = true; begun ||= shelved.load(MOST).then(found, () => {}); const p = straight || stage.asleep ? seat() : show(); /* the camera is open: its memory first, goOn() shows what has come */ up = true; if (guest) { guest = false; cover.replaceChildren(outside()); } Promise.race([begun, new Promise(r => setTimeout(r, 600))]).then(() => { looked = true; if (!dark) wake(); invite(); }); await p; // first the photos that still wait, then the camera
  };
  /** Photos of an earlier visit that have not been developed. What has been taken meanwhile comes after them: storing that alone would throw them away. */
  function found(f) {
    if (!f.length) return; const calm = !shots.length && !stop && !live; shots = [...f, ...shots]; if (calm && !told && (f.length > 1 || mode !== 'one')) el.mode('many'); if (!stop) showTray(); if (calm) lay(); shelved.keep(shots);
    toast(mode === 'many' || mode === 'one' && calm ? '上次拍的照片還在，可以接著拍或直接沖洗。' : '上次拍的照片還在，在「多張」裡。', 5000);
  }
  /** Another tab has developed or dropped these: they do not wait here either. What is just being developed here goes on. */
  shelved.ongone = names => { const out = shots.filter(f => names.includes(shelved.name(f)) && !washing.has(f)); if (!out.length) return; for (const f of out) if (f.url) URL.revokeObjectURL(f.url); shots = shots.filter(f => !out.includes(f)); shelved.keep(shots); if (!stop) { showTray(); lay(); } };
  /** Said once, before anything has been touched: the page can be an app. What is taken in Safari does not go along to the Home Screen, so there this comes before the first photo. */
  const invite = () => {
    const k = install.how(); if (!/ask|way/.test(k) || settings.get('seen.install') || touched || !up || !looked || live || coming || stop || more || !el.isConnected || cover.childElementCount || shots.length || !work?.sample || document.hidden || document.querySelector('dialog[open]')) return;
    settings.set('seen.install', 1); offer(); const n = note('裝成 App 更好用', `主畫面點一下就開，全螢幕，沒網路也能拍。照片不會上傳。${ios ? '先裝再拍，作品才會都在裡面。' : ''}`, [['安裝', () => install.go()], ['先用用看', null, true]]); n.classList.add('app'); n.style.pointerEvents = 'none'; setTimeout(() => { n.style.pointerEvents = ''; }, 600); /* it lies down where the modes are: a finger that is on its way to one of them still gets there */ n.prepend(h('img', { src: install.ICON, alt: '', width: 56, height: 56 })); cover.replaceChildren(n);
  };
  install.watch(invite);
  /** Something else needs the memory. */
  el.leave = () => { callOff(); endLive(); clearTimeout(soon); cool(); box.ask(null); };
  el.film = item => { box.ask(null); take(item); };
  el.sets = () => box.ask('set');
  el.single = blob => { const f = new File([blob], 'photo.jpg', { type: 'image/jpeg' }); if (trace.holds(blob)) trace.hold(f); one(f); };
  /** app.next is now what the account knows: the film that was asked for before it had answered comes on top. */
  el.reload = later => { if (!later && taps.length) app.keepNext(taps.reduce(loadNext, app.next)); taps = []; if (!el.isConnected) return; if (document.querySelector('dialog[open]')) { box.follow(); label(); } else dress(); };
  /** The settings of an earlier visit have come in. */
  el.refresh = () => { if (!live) { const m = settings.get('mode'), v = !told && !shots.length && modes.some(x => x[0] === m) ? m : mode; seg.set(v); setMode(v, false); } box.start(); label(); if (live) stage.liveLook(app.next); else if (work) stage.update(viewEdit()); };
  let old = ''; el.pile = w => { const pic = w?.thumb, u = pic instanceof Blob ? URL.createObjectURL(pic) : pic || '', g = u && geometry(w.edit.layout, w.w / w.h, 1080); pile.replaceChildren(...(u ? [flip(u, g.width / g.height, 1, true)] : [])); if (old.startsWith('blob:')) URL.revokeObjectURL(old); old = u; };
  el.mode = v => { told = true; if (modes.some(m => m[0] === v)) { seg.set(v); setMode(v); } };
  /** The widget's key for the live finder: an app's own web view has no camera for pages, so say where it works. */
  el.finder = () => { if (canLive()) return el.mode('sweep'); cover.replaceChildren(note('即時取景要用 Safari', appView ? `App 裡的網頁不能直接用相機。在 Safari 開啟就有掃拍取景${inClaude ? '，第一次要登入 Claude' : ''}。留在這裡也能用 ${MAKE} 內建相機拍。` : '這個瀏覽器不給網頁用相機。可以改用「單張」、「多張」或「影片」。', [appView && ['在 Safari 開啟', safariLink()], ['留在這裡', null, appView]].filter(Boolean))); };
  el.album = album; el.stopLive = () => { callOff(); endLive(); }; el.now = () => mode; el.ready = getReady;
  /** The page has gone out of sight, or come back. */
  el.away = () => { callOff(); endLive(); }; el.back = () => { if (!inClaude) wake(); };
  if (!inClaude) document.addEventListener('sheet', () => document.querySelector('dialog[open]') ? el.away() : setTimeout(el.back)); /* inside Claude the camera would not come back by itself */ return el;
}
