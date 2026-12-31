// The live finder and the sweep: open the rear camera, film a good second and a half while a dot shows the pace.
import { h } from '../ui/dom.js';
import { part } from '../part.js';
import { canvasOf } from '../develop.js';
import { here } from '../store.js';
const START = 250, SWEEP = 1600, TAIL = 260;             // ms: calm after the tap, the movement, what a recorder still holds back
const TYPE = ['video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1', 'video/mp4'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Throws what getUserMedia throws. host: element that is on screen (Safari only plays videos that are in the page). */
export async function openLive(host) {
  const { openRear } = await part('media/rear'), cam = await openRear({ width: 1920, height: 1440, fps: 60, known: here.get('lens', null) }), off = new AbortController(), video = h('video', { muted: true, playsInline: true, autoplay: true, 'aria-hidden': 'true' }); video.setAttribute('playsinline', ''); video.srcObject = cam.stream; host.append(video); if (cam.id) here.set('lens', cam.id);
  const live = { video, cam, recording: null, onlost: null, stop() { off.abort(); live.onlost = null; live.recording?.cancel(); cam.stop(); video.srcObject = null; video.remove(); } };
  try { await video.play(); for (let i = 0; i < 100 && !video.videoWidth; i++) await wait(40); if (!video.videoWidth) throw new Error('no picture'); } catch (e) { live.stop(); throw e; }
  const lost = () => live.onlost?.(); for (const t of ['ended', 'mute']) cam.track.addEventListener(t, lost, { signal: off.signal }); document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); }, { signal: off.signal }); // a call or another app takes the camera away
  /** The picture of this moment as a canvas. */
  live.still = () => { const k = Math.min(1, 1440 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), vh = Math.round(video.videoHeight * k), c = canvasOf(w, vh); c.getContext('2d', { alpha: false }).drawImage(video, 0, 0, w, vh); return c; };
  /** One sweep. onpace(0..1) moves the dot. -> { file } or, where no MP4 can be recorded, { shots } */
  live.sweep = async onpace => {
    await cam.lockWhiteBalance(true); let over; const early = new Promise(r => { over = r; }); live.recording = { finish: () => over(), cancel: () => over('cancel') };
    const t0 = performance.now(); let on = true; const pace = () => { if (!on) return; onpace?.((performance.now() - t0 - START) / SWEEP); requestAnimationFrame(pace); }; onpace?.(0); pace(); const take = TYPE && !live.shy ? record(cam.stream) : collect(video);
    try { const how = await Promise.race([early, wait(START + SWEEP)]); on = false; if (how === 'cancel') { await take.stop().catch(() => {}); throw new DOMException('Aborted', 'AbortError'); } await wait(TAIL); return await take.stop(); }
    finally { on = false; live.recording = null; cam.lockWhiteBalance(false); }
  };
  return live;
}
function record(stream) {
  const r = new MediaRecorder(stream, { mimeType: TYPE, videoBitsPerSecond: 32e6 }), parts = [], end = new Promise((yes, no) => { r.ondataavailable = e => e.data.size && parts.push(e.data); r.onstop = yes; r.onerror = e => no(e.error || new Error('recorder')); }); r.start();
  return { stop: async () => { if (r.state !== 'inactive') r.stop(); await Promise.race([end, wait(4000)]); if (parts.reduce((n, p) => n + p.size, 0) < 60000) throw Object.assign(new Error('empty recording'), { code: 'few', empty: true }); return { file: new File(parts, 'sweep.mp4', { type: 'video/mp4' }) }; } };
}
/** Without an MP4 recorder: JPEGs straight from the finder, about 16 a second. */
function collect(video) {
  const shots = [], k = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), H = Math.round(video.videoHeight * k), t0 = performance.now(); let on = true;
  const loop = (async () => { while (on && shots.length < 48) { const c = canvasOf(w, H), t = performance.now(); c.getContext('2d', { alpha: false }).drawImage(video, 0, 0, w, H); const blob = c.convertToBlob ? await c.convertToBlob({ type: 'image/jpeg', quality: .9 }) : await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); shots.push({ blob, w, h: H, t: (t - t0) / 1000 }); await wait(Math.max(0, 60 - (performance.now() - t))); } })();
  return { stop: async () => { on = false; await loop; return { shots }; } };
}
