// The live finder and the sweep: open the rear camera, film a good second and a half while a dot shows the pace.
import { h } from '../ui/dom.js';
import { part } from '../part.js';
import { canvasOf } from '../develop.js';
import { here } from '../store.js';
const START = 250, SWEEP = 1600, TAIL = 260;             // ms: calm after the tap, the movement, what a recorder still holds back
const TYPE = ['video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1', 'video/mp4'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
const wait = ms => new Promise(r => setTimeout(r, ms));
/** A browser may say that it writes MP4, and with the first picture find out that it cannot: Chromium on Android has nothing but the chip of the phone for that, and many end at 1920x1088. From then on the pictures come straight from the finder (collect), for the rest of the visit. */
let shy = false;

/** Throws what getUserMedia throws. host: element that is on screen (Safari only plays videos that are in the page). */
export async function openLive(host) {
  const { openRear } = await part('media/rear'), cam = await openRear({ width: 1920, height: 1440, fps: 60, known: here.get('lens', null) }), off = new AbortController(), video = h('video', { muted: true, playsInline: true, autoplay: true, 'aria-hidden': 'true' }); video.setAttribute('playsinline', ''); video.srcObject = cam.stream; host.append(video); if (cam.id) here.set('lens', cam.id);
  const live = { video, cam, recording: null, onlost: null, stop() { off.abort(); live.onlost = null; live.recording?.cancel(); cam.stop(); video.srcObject = null; video.remove(); } };
  try { await video.play(); for (let i = 0; i < 100 && !video.videoWidth; i++) await wait(40); if (!video.videoWidth) throw new Error('no picture'); } catch (e) { live.stop(); throw e; }
  const lost = () => live.onlost?.(); for (const t of ['ended', 'mute']) cam.track.addEventListener(t, lost, { signal: off.signal }); document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); }, { signal: off.signal }); // a call or another app takes the camera away
  /** The picture of this moment as a canvas. */
  live.still = () => { const k = Math.min(1, 1440 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), vh = Math.round(video.videoHeight * k), c = canvasOf(w, vh); c.getContext('2d', { alpha: false }).drawImage(video, 0, 0, w, vh); return c; };
  /** One sweep. onpace(0..1) moves the dot. -> { file, lie } or, where no MP4 can be recorded, { shots }, the promise of the pictures, which are still being packed. lie(clip): by how much the pictures of the file have to be turned */
  live.sweep = async onpace => {
    await cam.lockWhiteBalance(true); let over; const early = new Promise(r => { over = r; }); live.recording = { finish: () => over(), cancel: () => over('cancel') };
    let t0 = performance.now(), on = true; const pace = () => { if (!on) return; onpace?.((performance.now() - t0 - START) / SWEEP); requestAnimationFrame(pace); }; onpace?.(0); pace(); let take = TYPE && !shy && !live.shy ? record(cam.stream, video) : collect(video);
    try {
      let how = await Promise.race([early, wait(START + SWEEP), take.bad].filter(Boolean)); if (how === 'bad') { shy = true; take = collect(video); t0 = performance.now(); /* the dot has not moved yet */ how = await Promise.race([early, wait(START + SWEEP)]); } on = false; if (how === 'cancel') { await take.stop(true).catch(() => {}); throw new DOMException('Aborted', 'AbortError'); } await wait(TAIL);
      try { return await take.stop(); } catch (e) { if (take.bad) { shy = true; e.empty = true; } throw e; } // the next one goes the other way
    }
    finally { on = false; live.recording = null; cam.lockWhiteBalance(false); }
  };
  return live;
}
/** Since iOS 26.6 the recorder no longer writes down how the phone was held (WebKit bug 323550), Chrome on Android is said to do the same, and the film of a phone held upright lies on its side. The finder shows it right. So a few looks at the finder are
 *  kept, and the film is turned until it agrees with them: no flag and no number of the track has to be trusted. tests/lie.mjs */
const N = 16, eye = (image, w, h) => { const c = canvasOf(4 * N, 4 * N), g = c.getContext('2d', { alpha: false, willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, 4 * N, 4 * N); const d = g.getImageData(0, 0, 4 * N, 4 * N).data, v = new Float64Array(N * N); for (let i = 0; i < 16 * N * N; i++) v[((i / (4 * N) | 0) >> 2) * N + (i % (4 * N) >> 2)] += .3 * d[4 * i] + .6 * d[4 * i + 1] + .1 * d[4 * i + 2]; c.width = c.height = 1; return { v, tall: h > w }; };
const turnedBy = { 0: (x, y) => y * N + x, 90: (x, y) => (N - 1 - x) * N + y, 180: (x, y) => (N - 1 - y) * N + N - 1 - x, 270: (x, y) => x * N + N - 1 - y }; // where the spot x, y of the turned picture was before
const alike = (a, b, at) => { let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = a[y * N + x], q = b[at(x, y)]; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; } const n = N * N; return (ab - sa * sb / n) / (Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n)) + 1e-6); };
/** looks: [{ t, v, tall }] of the finder. -> 0, 90, 180 or 270, clockwise. Before a white wall only the shape can tell, and then it is a phone held upright. */
export async function lieOf(clip, looks) {
  const sum = { 0: 0, 90: 0, 180: 0, 270: 0 }, last = clip.frameTimes.length - 1, tall = clip.height > clip.width; let n = 0;
  for (const l of looks) {
    let i = clip.frameTimes.findIndex(t => t >= l.t); if (i < 0) i = last; const f = await clip.frameAt(i, { maxSize: 320 }), now = eye(f.image, f.width, f.height); f.close(); n++;
    for (const r of [0, 90, 180, 270]) { const c = alike(l.v, now.v, turnedBy[r]); sum[r] += (c > .3 ? c : 0 /* noise */) + ((r % 180 ? !tall : tall) === l.tall ? .4 : 0); } if (sum[0] > Math.max(sum[90], sum[180], sum[270]) + .35 * n) return 0; // it stands as it should, and that is plain from one look
  }
  sum[90] += .02 * n; const best = [0, 90, 180, 270].reduce((a, b) => sum[b] > sum[a] ? b : a); return sum[best] > sum[0] + .15 * n ? best : 0;
}
function record(stream, video) {
  const t0 = performance.now(), looks = [], see = () => { if (video.videoWidth) looks.push({ t: (performance.now() - t0) / 1000, ...eye(video, video.videoWidth, video.videoHeight) }); }, first = setTimeout(see, 200), r = new MediaRecorder(stream, { mimeType: TYPE, videoBitsPerSecond: 32e6 }), parts = [], end = new Promise((yes, no) => { r.ondataavailable = e => e.data.size && parts.push(e.data); r.onstop = yes; r.onerror = e => no(e.error || new Error('recorder')); }); let bad; try { r.start(); bad = end.then(() => new Promise(() => {}), e => { console.warn(e); return 'bad'; }); } catch (e) { console.warn(e); bad = Promise.resolve('bad'); } bad.then(() => clearTimeout(first));
  return { bad, stop: async () => { clearTimeout(first); try { see(); } catch (e) { console.warn(e); } if (r.state !== 'inactive') r.stop(); await Promise.race([end, wait(4000)]); if (parts.reduce((n, p) => n + p.size, 0) < 60000) throw Object.assign(new Error('empty recording'), { code: 'few', empty: true }); return { file: new File(parts, 'sweep.mp4', { type: 'video/mp4' }), lie: clip => lieOf(clip, looks) }; } };
}
/** Without an MP4 recorder: pictures straight from the finder, about 16 a second. To take one costs little, to pack it as a JPEG much more, and a cheap phone needs a third of a second for that. So the packing runs behind, two at a time, and the more there are
 *  that wait for it (8 MB each), the longer the next one is put off: whatever the phone, ten of them lie evenly over the sweep. The sweep ends with the last one taken, not with the last one packed: nobody has to hold the phone up for that. */
function collect(video) {
  const shots = [], open = [], k = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), H = Math.round(video.videoHeight * k), t0 = performance.now(); let on = true, busy = 0, ring = [];
  const bell = () => { for (const r of ring.splice(0)) r(); }, jpeg = c => c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: .9 }) : new Promise(r => c.toBlob(r, 'image/jpeg', .9));
  const taking = (async () => { while (on && shots.length < 48) { const c = canvasOf(w, H), t = performance.now(), s = { w, h: H, t: (t - t0) / 1000 }; c.getContext('2d', { alpha: false }).drawImage(video, 0, 0, w, H); shots.push(s); open.push([s, c]); bell(); await wait(Math.max(0, 60 + 25 * Math.max(0, open.length + busy - 2) - (performance.now() - t))); } })();
  const lane = async () => { for (;;) { const next = open.shift(); if (next) { busy++; try { next[0].blob = await jpeg(next[1]); } finally { busy--; next[1].width = next[1].height = 1; } } else if (on) await new Promise(r => ring.push(r)); else return; } }, packing = Promise.all([lane(), lane()]); packing.catch(() => {});
  return { stop: async drop => { on = false; if (drop) open.length = 0; bell(); await taking; bell(); const all = packing.then(() => shots.filter(s => s.blob)); all.catch(() => {}); return { shots: all }; } };
}
