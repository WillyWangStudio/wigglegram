// The live finder and the sweep in WebKit, with WebKit's own pretend camera. node tests/webkit-live.mjs <out>
import { serve } from './lib.mjs'; import { webkit, wait } from './wk.mjs'; import fs from 'node:fs';
const [,, out] = process.argv; fs.mkdirSync(out, { recursive: true }); const s = await serve(), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
const w = await webkit({ args: ['--enable-mock-capture-devices=true', '--enable-media-stream=true', '--enable-webrtc=true'] });
const state = () => w.js(`const v = document.querySelector('.finder video'), t = v?.srcObject?.getVideoTracks()[0]; return JSON.stringify({ busy: document.querySelector('.busy strong')?.innerText, note: document.querySelector('.note')?.innerText, video: v && [v.videoWidth, v.videoHeight, v.readyState, v.paused, v.currentTime], track: t && [t.label, t.readyState, t.muted, t.getSettings()] })`);
try {
  await w.go(s.url + '/site/index.html'); await w.prepare([]); log('ready', await w.until(`return !!document.querySelector('.shutter')`, 20000));
  log('devices', JSON.stringify(await w.later(`return (await navigator.mediaDevices.enumerateDevices()).map(x => x.kind + ':' + x.label)`)));
  await w.js(`[...document.querySelectorAll('.modes button')].find(b => b.innerText === '掃拍')?.click(); document.querySelector('.shutter').click();`);
  for (let i = 0; i < 8; i++) { await wait(1500); const t = await state(); log(t); if (!JSON.parse(t).busy) break; }
  await w.shot(out + '/live.png'); if (!JSON.parse(await state()).note) {
    await w.js(`document.querySelector('.film:nth-child(6)').click()`); await wait(700); await w.shot(out + '/film.png'); await w.js(`document.querySelector('.shutter').click()`); await wait(1100); await w.shot(out + '/sweep.png'); log('sweeping', await state());
    const over = () => w.until(`return document.querySelector('.edit') ? 'edit' : document.querySelector('.note')?.innerText`, 45000); let how = await over(); log('then', how);
    if (/沒有錄到畫面/.test(how)) { await w.js(`document.querySelector('.note button').click(); document.querySelector('.shutter').click()`); await wait(1200); log('again', await state()); how = await over(); log('then', how); } // without a recorder: stills from the finder
    await wait(1200); await w.shot(out + '/after.png'); log('work', await w.later(`const { app } = await import('/site/js/app.js'), k = app.work; return k ? JSON.stringify({ n: k.frames.length, w: k.w, h: k.h, ok: k.analysis?.ok, parallax: k.analysis?.parallax, t: k.frames.map(f => +f.t?.toFixed(2)) }) : 'none'`)); }
  log('errors', JSON.stringify(await w.errors()));
} finally { await w.quit(); s.close(); }
process.exit(0);
