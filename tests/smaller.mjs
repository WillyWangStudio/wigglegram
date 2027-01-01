// A phone that cannot write a film as large as it is asked for: node tests/smaller.mjs <outdir> <photo,photo,…> [chip,refuse,none]
// chip: its encoder takes nothing above 1280 and its recorder no MP4 at all (as the simulated phone with Android 14 and Chrome 113). refuse: its recorder says that it writes MP4, and breaks off with the first picture (Chrome of today on such a chip).
// Both have to end in a film of 720, at once, and the sheet says so. none: nothing here writes a film. Then a sentence says what to do, and the GIF comes all the same.
import { serve } from './lib.mjs'; import { visit, checks, size } from './page.mjs'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [out, photos, which = 'chip,refuse,none'] = process.argv.slice(2), { check, fail, end } = checks(), s = await serve(), bufs = photos.split(',').map(f => [f.split('/').pop(), 'image/jpeg', fs.readFileSync(f)]);
const spoil = how => {
  const was = VideoEncoder.isConfigSupported.bind(VideoEncoder), Real = window.MediaRecorder, big = (w, h) => how === 'none' || Math.max(w, h) > 1280; window.__asked = []; window.__recorders = 0;
  VideoEncoder.isConfigSupported = async c => { const s = Math.min(c.width, c.height); if (__asked.at(-1) !== s) __asked.push(s); return big(c.width, c.height) ? { supported: false, config: c } : was(c); };
  const Fake = function (stream, o) { window.__recorders++; const r = new Real(stream, o), start = r.start.bind(r), stop = r.stop.bind(r); r.start = () => { start(); setTimeout(() => { stop(); r.onerror?.({ error: new DOMException('The given encoder configuration is not supported by the encoder.', 'EncodingError') }); }, 60); }; return r; };
  Fake.isTypeSupported = t => how === 'refuse' ? Real.isTypeSupported(t) : !/mp4/.test(t); window.MediaRecorder = Fake;
};
/** Chooses in the open sheet, waits until the file lies ready or the page has given up. -> what it says of it */
const choose = async (p, ...names) => { for (const n of names) await p.press(n, 'dialog[open]'); await new Promise(r => setTimeout(r, 400)); return p.until('the file', 'const e = document.querySelector("dialog[open] [role=status]"), b = document.querySelector("dialog[open] .foot .btn.main"); return b && !b.disabled && !/製作中/.test(e.textContent) && e.textContent', 60000); };
const shape = f => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height,nb_frames', '-of', 'csv=p=0', f]).toString().trim();
for (const how of which.split(',')) try {
  const p = await visit({ url: s.url + '/site/', out: `${out}/${how}`, quiet: true }); await p.page.addInitScript(spoil, how); await p.open(); await p.give(bufs); await p.press('多張', '.modes'); await p.press('相簿'); await p.ready(); await p.rest();
  await p.press('選格式、尺寸、長度', '.edit'); const t = Date.now(), said = await choose(p, '影片'), ms = Date.now() - t; console.log('    ', how, ms + ' ms', said); await p.shot('sheet');
  if (how === 'none') {
    check('none: says what to do', /換小一點的尺寸，或改存 GIF/.test(said), true); await p.press('關閉', 'dialog[open]'); const g = await p.save('GIF'); check('none: the GIF comes', /\.gif$/.test(g.name) && g.b.length > 1e5, true);
  } else {
    check(how + ': a film of 720, and the sheet says why', [/^720 × 960・/.test(said), /1080 做不出來$/.test(said)], [true, true]); check(how + ': without the time that the large one would have taken', ms < 25000, true);
    await p.press('關閉', 'dialog[open]'); const f = await p.save('影片'), file = `${out}/${how}/${f.name}`, got = shape(file); console.log('    ', f.name, size(f.b), got); check(how + ': that is what goes into the phone', got.startsWith('720,960,'), true);
    await p.run('__asked.length = 0'); await p.press('選格式、尺寸、長度', '.edit'); const again = await choose(p, '3 秒'); check(how + ': from now on it begins with 720', [/^720 × 960・/.test(again), await p.run('return __asked')], [true, [720]]);
    const large = await choose(p, '1440'); check(how + ': the same for 1440', /^720 × 960・.*1440 做不出來$/.test(large), true); const small = await choose(p, '720'); check(how + ': nothing to explain when 720 was wanted', /做不出來/.test(small), false);
  }
  const bad = (p.errors || []).filter(e => !/EncodeError|EncodingError|encoder configuration|cannot write/.test(e)); check(how + ': errors', bad, []); await p.quit();
} catch (e) { fail(e); }
s.close(); end();
