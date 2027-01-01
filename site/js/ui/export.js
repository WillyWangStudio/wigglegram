// Into the phone. The clip is made ahead in the background as soon as the picture stands, so that one tap on the red button is enough: iOS
// shows its share sheet only inside a tap, and only for a finished file. The sheet has the rest: GIF, size, length, a strip, a still.
import { h, ico, segment, toast, later } from './dom.js';
import { sheet } from './sheet.js';
import { app, say } from '../app.js';
import { quiet } from './stage.js';
import { settings } from '../store.js';
import { deliver, share } from '../media/save.js';
import { part } from '../part.js';
import { pace } from '../pace.js';
import { refused } from './help.js';
import { ios, inClaude, appView, stuck, canShare, facts, PHONE } from '../env.js';
const FORMATS = [['mp4', '影片'], ['gif', 'GIF'], ['strip', '底片條'], ['still', '照片']], SIZES = { mp4: [[720, '720'], [1080, '1080'], [1440, '1440']], gif: [[480, '480'], [720, '720'], [1080, '1080']], still: [[1080, '1080'], [1440, '1440']], strip: [[720, '720'], [1080, '1080']] };
const FIRST = { format: 'mp4', clip: 'mp4', seconds: 6, mp4: 1080, gif: 720, still: 1440, strip: 720 }; // clip: what the red button gives, the last of 影片 and GIF
const NAME = { mp4: '影片', gif: 'GIF', strip: '照片', still: '照片' }, WHAT = { mp4: '限動、Reels、相簿都能用', gif: '聊天室和網頁會自己動', strip: '每個鏡頭排成一條底片', still: '停在現在看到的這一格' };
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' KB' : (n / 1e6).toFixed(1) + ' MB', given = e => e?.name === 'AbortError' || e?.code === 'changed';
const options = () => ({ ...FIRST, ...settings.get('export', {}) }), orderOf = (o, format, view = 0) => ({ format, short: o[format], seconds: o.seconds, view }), clip = () => { const o = options(); return orderOf(o, o.clip); };
/** iOS shows its share sheet in the Claude app and on an ordinary address. On claude.ai in Safari a file goes to 檔案 instead. */
const SHEET = ios && !stuck && (appView || !inClaude), pickOf = f => f === 'mp4' ? '儲存影片' : '儲存影像', hintOf = f => stuck ? '這個 App 裡存不了檔案，要在瀏覽器裡重做' : SHEET ? `按下後選「${pickOf(f)}」，就會進相簿` : ios ? (f === 'mp4' ? '會先存到「檔案」的「下載項目」' : '會存到「檔案」。也可以長按上面的圖，存進照片') : WHAT[f];

const SHARE = !SHEET && canShare(new File(['x'], 'a.mp4', { type: 'video/mp4' })); // where saving is a download, there is a button for the phone's own share sheet beside it

/* ---------- making files, one at a time ---------- */
const nameOf = o => [o.format, o.short, o.format === 'mp4' ? o.seconds : '', o.format === 'still' ? o.view : ''].join(), files = new Map(); // of the picture as it stands: name -> what makeFile gives
let edition = 0, now = null, last = Promise.resolve(), shown = null; // shown: the open sheet
const lying = o => edition === app.stage.edition && files.get(nameOf(o)) || null;
/** Who asks for the file that is just being made joins in; for any other one the job is given up. -> { p, done, tell } */
function make(o) {
  const name = nameOf(o), { stage } = app; if (now && now.name === name && now.edition === stage.edition && !now.c.signal.aborted) return now; now?.c.abort();
  const c = new AbortController(), before = last, job = now = { name, edition: stage.edition, c, p: 0, tell: null };
  job.done = (async () => {
    await before; if (c.signal.aborted) throw new DOMException('Aborted', 'AbortError'); const { makeFile } = await part('export'), t = performance.now(), r = await makeFile(stage, o, { signal: c.signal, onProgress: p => { job.p = p; job.tell?.(p); } });
    r.ms = Math.round(performance.now() - t); r.file.arrayBuffer().then(b => { r.bytes = b; }, () => {}); facts['最近的輸出'] = `${o.format} ${r.width}×${r.height} ${mb(r.file.size)}，${r.ms} ms${r.info ? `，${r.info.path} ${r.info.codec || ''}${r.info.tried?.length ? '，試過 ' + r.info.tried.join('; ').slice(0, 120) : ''}` : ''}`;
    if (edition !== r.edition) { files.clear(); edition = r.edition; } if (files.size > 1) files.delete(files.keys().next().value); files.set(name, r); return r;
  })(); last = job.done.catch(() => {}).then(() => { if (now === job) now = null; }); return job;
}

/* ---------- handing over ---------- */
/** WebKit keeps the bytes of a File in its network process. iOS may end that one while the page lives on: a new File from the bytes in the page. */
const fresh = ({ file, bytes }) => bytes ? new File([bytes], file.name, { type: file.type }) : file;
/** Straight from a tap. here(): is that picture still in front of the person? An answer can take minutes. False when this place cannot save the file, and the person has not been told what to do about it. */
async function give(r0, here) {
  const file = fresh(r0), video = /mp4$/.test(file.name);
  try {
    const r = await deliver(file); pace.end(r); const there = ios && !SHEET, text = video ? '存到「檔案」的「下載項目」了。在那裡點開它，按分享，選「儲存影片」就進相簿。' : '存到「檔案」的「下載項目」了。也可以長按上面的圖，直接存進照片。';
    toast({ saved: there ? text : '好了', shared: '好了', downloaded: ios ? text : `下載好了，在「下載」資料夾裡。`, declined: '' }[r], there || r === 'downloaded' && ios ? 7000 : undefined); return true;
  } catch (e) {
    console.warn(e); pace.end('✕ ' + (e.code || e.name)); if (e.code === 'outside') { refused(); return true; } toast(e.code === 'busy' ? '儲存視窗還開著，或剛才按了太多次。先處理開著的視窗，或等一分鐘再按。' : e.code === 'again' ? '剛才那一下沒算到，再按一次。' : e.code === 'size' ? '檔案太大了，換小一點的尺寸再存。' : !here() ? `剛才那張可能沒存進${PHONE}。到相簿看一下，沒有的話再存一次。` : video ? '這裡不能直接存檔。改選 GIF，長按上面的圖就能存。' : '這裡不能直接存檔。長按上面的圖就能存進照片。', 6500); return /busy|again/.test(e.code);
  }
}
const active = t => inClaude || (navigator.userActivation ? navigator.userActivation.isActive : performance.now() - t < 900); // does the tap still count? Claude's own way to save does not ask for one

/**
 * The red button: 存影片. work(): what is on the table.
 * -> the element, with start() and stop() for coming and going
 */
export function saveButton({ work }) {
  const { stage } = app, fill = h('span.fill'), text = h('span'), go = h('button.btn.main.small', { type: 'button', onclick: tap }, fill, ico('save'), text), more = h('button.btn.main.small.more', { type: 'button', 'aria-label': '選格式、尺寸、長度', title: '選格式、尺寸、長度', onclick: () => exportSheet(work(), { onclose: () => { paint(); soon(50); } }) }, ico('down'));
  const el = h('div.save', go, more); let on = false, wanted = false, timer = 0, bad = -1, turn = null;
  const paint = (p = 0) => { const name = '存' + (clip().format === 'gif' ? ' GIF' : '影片'); text.textContent = wanted ? Math.round(p * 100) + '%' : name; go.setAttribute('aria-label', wanted ? name + '，製作中' : name); fill.style.transform = `scaleX(${wanted ? 1 - p : 0})`; };
  /** Make it ahead when the picture has been left alone for a moment. A smooth swing of a sweep is too much to do without being asked. */
  const soon = (ms = 450) => { clearTimeout(timer); if (on) timer = setTimeout(ahead, ms); };
  async function ahead() {
    await stage.calm(); const w = work(), n = stage.plan?.views.length || 0; if (stuck || !on || shown || !w || w.sample || stage.work?.id !== w.id || document.hidden || n < 2 || (n > 8 && w.kind === 'video') || bad === stage.edition || lying(clip())) return;
    make(clip()).done.catch(e => { if (!given(e)) { bad = stage.edition; console.warn(e); } });
  }
  async function tap() {
    if (stuck) return void refused(); if (wanted) return; const t = performance.now(), was = JSON.stringify(stage.edit); pace.tap(work()); let r = lying(clip()); if (r) { pace.file(r); return hand(r); } wanted = true; paint();
    try { while (!r) { const job = make(clip()); job.tell = paint; paint(job.p); r = await job.done.catch(e => { if (!given(e) || !on || shown || JSON.stringify(stage.edit) !== was) throw e; }); } } // another plan for the same edit came in: once more. But not while the sheet is open and wants another file: the two would call off each other's for ever
    catch (e) { if (given(e)) shown || toast(on ? '畫面改了，再按一次就存。' : '剛才那張還沒存好。打開它，再按一次就存。', 5000); else { console.warn(e); pace.bad('出片', e); toast(say(e), 6000); } return; } finally { wanted = false; paint(); } // nobody may believe that it is in the phone
    pace.file(r); if (active(t)) return hand(r); toast(`做好了，再按一次就存進${PHONE}。`, 5000);
  }
  async function hand(r) {
    if (go.disabled) return; go.disabled = true; const w = work(), mine = turn = {}, here = () => on && mine === turn && work() === w, free = setTimeout(() => { go.disabled = false; }, 8000); /* some answers never come */ if (SHEET && (settings.get('seen.save') || 0) < 3) { settings.set('seen.save', (settings.get('seen.save') || 0) + 1); toast(`選「${pickOf(clip().format)}」，就會進相簿。`, 8000); } // at the top: beside claude.ai's own question and the share sheet. The answer takes its place
    const ok = await give(r, here); clearTimeout(free); go.disabled = false; if (!ok && !shown && here()) exportSheet(w, { onclose: () => { paint(); soon(); } }); // there the picture can be held to save it
  }
  stage.onedition = () => { now?.c.abort(); if (shown) shown.again(); else soon(); }; document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); }); settings.onChange(keys => { if (keys.includes('export')) { paint(); soon(); } }); paint();
  el.start = () => { on = true; go.disabled = false; paint(); soon(120); }; el.stop = () => { on = false; clearTimeout(timer); now?.c.abort(); files.clear(); }; el.open = () => more.click(); return el;
}

/* ---------- the sheet ---------- */
export function exportSheet(work, { onclose } = {}) {
  const opt = options(), view = Math.max(0, app.stage.player.now); let r = null, url = '', shut = false, mine = null; // r: the file that lies ready
  const wait = h('img.wait', { alt: '' }), /* no canvas: WebKit shows one that was taken out and put back as an empty box */ show = h('div.preview', wait), info = h('p.dim', { role: 'status' }), fill = h('span.fill'), text = h('span', '顯影中'), go = h('button.btn.main.wide', { type: 'button', disabled: true, onclick: save }, fill, text), sizes = h('div.line'), secs = h('div.line'), hint = h('p.dim'), pass = !SHARE ? {} : h('button.btn.wide', { type: 'button', disabled: true, onclick: () => { if (r) share(fresh(r)).catch(e => toast(e.code === 'busy' ? '分享視窗還開著。' : '這裡不能直接分享。先下載，再從相簿分享。', 5000)); } }, ico('share'), '分享');
  const done = later(() => { settings.set('export', opt); if (!r) bring(); }, 180);
  /** Something else is wanted: from now on the button does not give the file from before. One that lies ready is there at once, any other is begun when the choosing has come to rest. */
  const picked = () => { if (opt.format === 'mp4' || opt.format === 'gif') opt.clip = opt.format; r = null; if (lying(orderOf(opt, opt.format, view))) bring(); else making(opt.format); done(); };
  const making = f => { mine = {}; go.disabled = pass.disabled = true; part(0); info.textContent = NAME[f] + '製作中'; };
  const lines = () => {
    sizes.replaceChildren(h('span', '尺寸'), segment(SIZES[opt.format], opt[opt.format], v => { opt[opt.format] = +v; picked(); }, '短邊像素')); secs.style.visibility = opt.format === 'mp4' ? '' : 'hidden'; /* it keeps its place, so that nothing jumps under the finger */
    if (!secs.childElementCount) secs.append(h('span', '長度'), segment([[3, '3 秒'], [6, '6 秒'], [10, '10 秒'], [15, '15 秒']], opt.seconds, v => { opt.seconds = +v; picked(); }, '長度')); hint.textContent = hintOf(opt.format);
  };
  const part = p => { fill.style.transform = `scaleX(${1 - p})`; text.textContent = p ? `顯影中 ${Math.round(p * 100)}%` : '顯影中'; };
  async function bring() {
    if (shut) return; const o = orderOf(opt, opt.format, view); let got = lying(o); r = null; if (!got) making(o.format); const turn = mine = {};
    if (!got) try { const job = make(o); job.tell = p => { if (turn === mine) part(p); }; got = await job.done; } catch (e) { if (turn !== mine || shut) return; if (given(e)) return void setTimeout(() => { if (turn === mine && !shut) bring(); }, 60); /* somebody else has called it off: it is still wanted here */ console.warn(e); pace.bad('出片', e); info.textContent = say(e); text.textContent = '再試一次'; go.disabled = false; fill.style.transform = 'scaleX(0)'; return; }
    if (turn !== mine || shut) return; r = got; drop(); url = URL.createObjectURL(fresh(r)); if (o.format === 'mp4') watch(url); else show.replaceChildren(h('img', { src: url, alt: '成品' }));
    info.textContent = [`${r.width} × ${r.height}`, o.format === 'mp4' && `${r.seconds.toFixed(1)} 秒`, mb(r.file.size), r.instead && `${r.instead} 做不出來`].filter(Boolean).join('・'); text.textContent = ios || inClaude ? `存到${PHONE}` : '下載'; go.disabled = pass.disabled = false; fill.style.transform = 'scaleX(0)';
  }
  /** The finished video, behind the still picture until it plays. In Low Power Mode iOS plays nothing without a tap, and with 減少動態效果 nothing should: then there is a button. */
  function watch(src) {
    const v = h('video', { src, autoplay: !quiet, loop: true, muted: true, playsInline: true, 'aria-label': '成品' }), b = h('button.tool.play', { type: 'button', 'aria-label': '播放', hidden: true, onclick: () => v.play().catch(() => {}) }, ico('play'));
    v.addEventListener('playing', () => { wait.remove(); b.hidden = true; }); wait.classList.add('done'); show.replaceChildren(v, wait, b); if (quiet) b.hidden = false; else v.play().catch(e => { if (e?.name === 'NotAllowedError') b.hidden = false; });
  }
  const drop = () => { if (url) URL.revokeObjectURL(url); url = ''; };
  async function save() { if (!r) return bring(); const f = r, was = text.textContent; go.disabled = true; text.textContent = `正在交給${PHONE}`; pace.tap(work); pace.file(f); await give(f, () => !shut); if (r === f) { go.disabled = false; text.textContent = was; } }
  try { const c = app.stage.still(), k = h('canvas', { width: c.width, height: c.height }); k.getContext('2d', { alpha: false }).drawImage(c, 0, 0); wait.src = k.toDataURL('image/jpeg', .85); } catch { /* an empty frame then */ }
  const self = shown = { again: bring }; sheet(`存到${PHONE}`, () => { lines(); bring(); return [show, segment(FORMATS, opt.format, v => { opt.format = v; lines(); picked(); }, '格式'), sizes, secs, hint, info, h('div.foot', SHARE && pass, go)]; }, { onclose: () => { shut = true; if (shown === self) shown = null; /* it goes a fifth of a second after it was closed, and another one may have come */ done.now(); if (!shown && now && now.name !== nameOf(clip())) now.c.abort(); drop(); onclose?.(); } });
}
