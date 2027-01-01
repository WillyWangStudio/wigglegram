// How long this phone really takes, which no other computer can tell: from the photo to the picture that moves, from the tap on 存影片 to the file.
// Inside Claude the newest shots are kept beside the settings, so that they can also be read where the phone is not at hand: times, sizes and the kind of phone, nothing of a picture. The public page keeps three numbers (deep).
import { ios, appView, inClaude, framed, facts, times } from './env.js';
import { diary, here, trace } from './store.js';
const now = () => Math.round(performance.now()), ua = navigator.userAgent, OUT = 5;
const on = [ios ? (/iPhone/.test(ua) ? 'iPhone' : 'iPad') : navigator.platform || '?', appView ? 'App' : inClaude ? 'claude.ai' : framed ? 'frame' : 'web', `${screen.width}×${screen.height}@${devicePixelRatio}`, ua.replace(/^Mozilla\/5.0 /, '').replace(/AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) /, '')].join('・').slice(0, 200);
let up = 0, gone = 0, shot = null; // up: the finder stood, gone: the phone's camera was opened. shot: { t: from when on the person waits, cam, see, id, row: what is kept of it, out: the file that is wanted now }
const row = (w, more = {}) => ({ at: Date.now(), on, up, kind: w?.kind || '?', n: w?.frames.length || 0, ...more }), keep = () => diary.put(shot.row);
export const pace = {
  /** The finder stands for the first time. */
  up() { up ||= now(); },
  /** The phone's camera or library opens. */
  press() { gone = now(); },
  /** The photos are in the page, or 沖洗 was tapped. */
  came() { shot = { t: now(), cam: gone ? now() - gone : 0 }; gone = 0; },
  /** Something is developed, however it got here. */
  start() { if (!shot || shot.row) shot = { t: now(), cam: 0 }; },
  /** The shot stands on the screen, in its film. */
  seen() { if (shot && !shot.row) shot.see ??= now() - shot.t; },
  /** views: so many of it take turns now. */
  moves(w, views) { if (!shot || shot.row) return; const move = now() - shot.t; shot.id = w.id; shot.row = row(w, { cam: shot.cam, see: shot.see ?? move, move, views, ...(w.kind === 'single' ? { deep: times.depth, net: facts['最近的單張'] || '', model: facts['深度模型'] || '' } : w.kind === 'video' ? { clip: facts['最近的影片'] || '' } : {}) }); keep(); if (!framed && shot.row.deep?.ms > 0 && !trace.none()) here.set('deep', [...here.get('deep', []), full(shot.row.deep)].slice(-3)); },
  /** A file is wanted, perhaps of a work of another day. */
  tap(w) { if (!shot?.row || shot.id !== w.id) shot = { t: now(), id: w.id, row: row(w, { old: true }) }; shot.out = { after: now() - shot.t }; shot.tap = now(); },
  /** It is there. r: what makeFile gave */
  file(r) { if (!shot?.out) return; Object.assign(shot.out, { wait: now() - shot.tap, make: r.ms || 0, file: r.file.name.split('.').pop(), px: `${r.width}×${r.height}`, mb: +(r.file.size / 1e6).toFixed(1), by: [r.info?.path, r.info?.codec].filter(Boolean).join(' ') }); shot.row.out = [...(shot.row.out || []), shot.out].slice(-OUT); keep(); },
  /** saved, shared, downloaded, declined, or why not. The person has been through the phone's own sheet meanwhile. */
  end(how) { const o = shot?.out; if (!o || o.how) return; o.how = how; o.done = now() - shot.tap; keep(); },
  /** Something did not work. */
  bad(what, e) { if (!shot) shot = { t: now(), cam: 0 }; shot.row ||= row(null, { cam: shot.cam }); shot.row.bad = [...(shot.row.bad || []), `${what} ${e?.code || e?.name || ''} ${String(e?.cause?.message || e?.message || e)}`.slice(0, 160)].slice(-3); keep(); },
  /** How closely one photo is looked at here (the side in points, see depth/single.js): 392, or 336 where that takes more than two seconds, so that an older iPhone does not take much longer than a new one.
   *  The middle one of the last three counts: one slow shot, the first of a visit or on a hot phone, is soon forgotten. At 336 only thin strings suffer (research/single-photo-depth.md). */
  fine() { const l = (framed ? diary.list().filter(r => r.on === on && r.deep?.ms > 0).slice(-3).map(r => full(r.deep)) : [...here.get('deep', [])]).sort((a, b) => a - b); return l[l.length - 1 >> 1] > 2000 ? 336 : 392; },
  /** The newest shots in words, the last one first. */
  lines: () => diary.list().reverse().map(r => [`${new Date(r.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} ${WAY[r.kind] || '沒有做成'}`, r.old ? '以前拍的' : r.move != null && `${sec(r.see)}看到、${sec(r.move)}開始晃`, ...(r.out || []).map(o => `${o.file} ${o.px} ${o.mb} MB 做了 ${sec(o.make)}，${o.wait < 150 ? '按下後馬上就好' : `按下後等 ${sec(o.wait)}`}，${HOW[o.how] || o.how || '沒有回音'}`), ...(r.bad || []).map(b => '✕ ' + b)].filter(Boolean).join('；')),
  /** The last one of this phone, in one sentence. */
  last() { const r = diary.list().findLast(r => r.on === on && r.move != null), o = r?.out?.[0]; return r ? `最近一次（${WAY[r.kind]}）：拍完 ${sec(r.move)}開始晃${o ? `，按下存檔後 ${o.wait < 150 ? '馬上就好' : sec(o.wait) + '做好'}` : ''}。` : ''; }
};
const full = d => Math.round(d.ms * (392 / d.fine) ** 2.4); // ms, had it looked closely
const WAY = { single: '單張', photos: '多張', video: '影片' }, HOW = { saved: '存了', shared: '存了', downloaded: '下載了', declined: '沒有存' }, sec = ms => (ms / 1000).toFixed(1) + ' 秒';
