// The finished work as a file: MP4, GIF, a strip of film or one still.
import { loopOf, runs, clipLength, turnOf, SMOOTH } from './motion.js';
import { fileName } from './media/save.js';
import { canvasOf } from './develop.js';
import { stripSize, paintStrip } from './film/frame.js';
import { part } from './part.js';
import { ios } from './env.js';
let gifWorker = null;
/** The worker for GIFs as soon as its scripts are there; null when they do not come within some seconds: then the page does the work itself. */
const helper = () => gifWorker ||= new Promise(yes => {
  let w = null; const end = ok => { clearTimeout(dog); if (w) w.onmessage = w.onerror = null; if (!ok) { w?.terminate(); gifWorker = null; } yes(ok ? w : null); }, dog = setTimeout(end, 6000); try { w = new Worker(new URL('./media/gif.worker.js', import.meta.url), { type: 'module' }); w.onmessage = () => end(true); w.onerror = e => { e.preventDefault?.(); end(); }; } catch { end(); }
});
const SMALL = 14e6; // bytes of the clip that the red button gives. claude.ai saves up to 16 MB without a second question where it can, and the phone gets it sooner; the eye does not miss the rest
/** RGBA from the renderer -> a canvas, right way up. */
function canvasFrom({ rgba, width, height, flipY }) {
  const c = canvasOf(width, height), g = c.getContext('2d', { alpha: false }), d = g.createImageData(width, height), row = width * 4; if (flipY) for (let y = 0; y < height; y++) d.data.set(rgba.subarray((height - 1 - y) * row, (height - y) * row), y * row); else d.data.set(rgba); g.putImageData(d, 0, 0); return c;
}
/** Let the page draw and listen before the next piece of work. */
const breath = () => new Promise(r => setTimeout(r));
const jpeg = async c => c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: .93 }) : new Promise(r => c.toBlob(r, 'image/jpeg', .93));

const did = new Set(); let most = Infinity; // the shorter sides of films that this phone has written, and the largest one it is asked for since a larger one was too much for it
/**
 * opt: { format: 'mp4' | 'gif' | 'strip' | 'still', short: px of the shorter side, seconds (mp4) }
 * -> { file, width, height, seconds?, info?, edition, instead }   edition: of the picture that it shows, instead: the size that was asked for when the phone could only do a smaller one
 * The encoder of some Android phones takes no film of this size, or none that stands upright: then the next smaller one is made. Every iPhone writes them all, and when it fails there, it was put to sleep: no smaller film for that.
 */
export async function makeFile(stage, opt, how) {
  if (opt.format !== 'mp4') return develop(stage, opt, how);
  for (let short = Math.min(opt.short, most); ;) try {
    const r = await develop(stage, { ...opt, short }, how); did.add(short); if (short < opt.short) { r.instead = opt.short; if (!did.has(opt.short)) most = short; } return r;
  } catch (e) { const less = [1080, 720].find(s => s < short); if (e?.code !== 'encode' || ios || !less) throw e; console.warn(e); short = less; }
}
async function develop(stage, opt, { signal, onProgress = () => {} } = {}) {
  const room = await stage.darkroom(opt.short, { bare: opt.format === 'strip' }), { motion, edition } = room, loop = loopOf(room.count, motion), stop = () => { if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError'); };
  try {
    const { width, height, count } = room; stop();
    if (opt.format === 'mp4') {
      const { encodeMp4, suggestBitrate } = await part('media/mp4'), n = clipLength(loop, opt.seconds), best = suggestBitrate(width, height), bitrate = opt.short <= 1080 && n <= 200 ? Math.min(best, SMALL * 240 / n) : best, at = i => loop[i % loop.length], all = new Set(loop).size, seen = new Set(); let info = null, coded = 0; const tell = () => onProgress(.5 * seen.size / all + .5 * coded);
      const blob = await encodeMp4({ width, height, fps: 30, frameCount: n, frames: async i => { const v = await room.view(at(i)); seen.add(at(i)); tell(); await breath(); return v; }, keyOf: at, turn: turnOf(loop), bitrate, signal, onProgress: p => { coded = p; tell(); }, onInfo: i => { info = i; } }).catch(e => { throw e?.name === 'AbortError' || typeof e?.code === 'string' ? e : Object.assign(new Error(String(e?.message || e), { cause: e }), { code: 'encode' }); }); // what a recorder throws takes no code: its own one is a number that nobody can write over
      return { file: new File([blob], fileName('mp4'), { type: 'video/mp4' }), width, height, seconds: n / 30, info, edition };
    }
    if (opt.format === 'gif') {
      const help = helper(), { encodeGif } = await part('media/gif'), step = motion.count >= SMOOTH ? 2 : 1, r = runs(loop.filter((_, i) => i % step === 0)), used = [...new Set(r.map(x => x[0]))], views = []; // a smooth swing at 15 pictures a second, or the file gets huge
      for (const [i, v] of used.entries()) { views.push(await room.view(v)); stop(); onProgress(.3 * (i + 1) / used.length); await breath(); }
      const worker = await help; stop();
      const blob = await encodeGif({ width, height, views, sequence: r.map(x => used.indexOf(x[0])), delay: r.map(x => x[1] * step * 1000 / 30), signal, worker: worker || undefined, onProgress: p => onProgress(.3 + .7 * p) }).catch(e => { if (e?.name !== 'AbortError') { worker?.terminate(); gifWorker = null; } throw e; }); // one that broke never answers again
      return { file: new File([blob], fileName('gif'), { type: 'image/gif' }), width, height, seconds: loop.length / 30, edition };
    }
    if (opt.format === 'strip') {
      const n = count <= 6 ? count : 4, ks = Array.from({ length: n }, (_, i) => n < 2 ? 0 : Math.round(i * (count - 1) / (n - 1))), pics = []; for (const [i, k] of ks.entries()) { pics.push(canvasFrom(await room.view(k))); stop(); onProgress(.8 * (i + 1) / n); }
      let size = stripSize(n, width / height, Math.round(Math.min(width, height) === width ? height * 1.4 : height * 1.4)); if (size.width > 4096) size = stripSize(n, width / height, Math.floor(size.height * 4090 / size.width)); const c = canvasOf(size.width, size.height); paintStrip(c.getContext('2d', { alpha: false }), size, pics, { look: room.look }); /* the date is in the pictures */
      return { file: new File([await jpeg(c)], fileName('jpg'), { type: 'image/jpeg' }), width: size.width, height: size.height, edition };
    }
    const c = canvasFrom(await room.view(Math.min(count - 1, opt.view ?? 0))); onProgress(.9); return { file: new File([await jpeg(c)], fileName('jpg'), { type: 'image/jpeg' }), width, height, edition };
  } finally { room.close(); }
}
