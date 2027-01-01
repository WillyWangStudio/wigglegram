// clip.js - reads a sweep video (iPhone MOV/MP4, MediaRecorder MP4) and hands out upright frames.
//
//   const clip = await openClip(file, { signal, turn });                     turn: 90, 180 or 270, clockwise, for a file that does not say how its pictures lie (media/live.js)
//   clip.width, clip.height      display size (rotation, turn and pixel aspect already applied)
//   clip.duration                seconds
//   clip.frameTimes              presentation time of every visible frame, ascending, seconds
//   clip.codec, clip.hdr, clip.rotation, clip.kind ('webcodecs' | 'video')
//   for await (const f of clip.frames(0, clip.frameTimes.length, { maxSize: 320 })) { use(f.image); f.close(); }
//   for await (const f of clip.framesAt([4, 11, 18, 25], { maxSize: 1920 })) { ... f.close(); }
//   const f = await clip.frameAt(12, { maxSize: 1920 });
//   clip.close();
//
// f = { index, position, time, exact, width, height, image, close() }; image is an ImageBitmap (default) or, with as:'canvas',
// one canvas that is reused for every frame (cheapest: read or upload it before asking for the next frame). position: place in the list that
// was asked for (frames always come in time order). exact is false only when a <video> element could not be brought to show this frame.
import { part } from '../part.js';
let Input, BlobSource, BufferSource, MP4, QTFF, EncodedPacketSink, VideoSampleSink, hdrToSdr;
const tools = async () => { if (!hdrToSdr) { const [b, h] = await Promise.all([part('media/mediabunny-lite.min'), part('media/hdr')]); ({ Input, BlobSource, BufferSource, MP4, QTFF, EncodedPacketSink, VideoSampleSink } = b); ({ hdrToSdr } = h); } };

export class ClipError extends Error {
  /** code: 'read' (not a film, or one whose pictures lie elsewhere) | 'not-video' | 'no-track' | 'codec' | 'decode' | 'timeout' */
  constructor(code, message, cause) { super(message, { cause }); this.name = 'ClipError'; this.code = code; }
}

const IN_MEMORY = 160e6;          // files up to this size are copied into memory: an iOS File can become unreadable later
const abortError = () => new DOMException('Aborted', 'AbortError');
const throwIfAborted = s => { if (s?.aborted) throw s.reason ?? abortError(); };
const delay = ms => new Promise(r => setTimeout(r, ms));

/** Only what is a film by its first bytes. A playlist under the name of one is a list of addresses, and a browser that is given it asks them. */
async function film(blob) {
  const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer()), box = String.fromCharCode(...head.subarray(4, 8)), webm = [0x1a, 0x45, 0xdf, 0xa3].every((v, i) => head[i] === v);
  if (!webm && !/^(ftyp|moov|mdat|wide|free|skip|pnot|uuid)$/.test(box)) throw new ClipError('read', 'Not a film');
}

export async function openClip(blob, { signal, turn = 0, prefer = 'webcodecs', inMemoryLimit = IN_MEMORY } = {}) {
  throwIfAborted(signal); await film(blob); await tools();
  let info = null, why = null;
  try { info = await demux(blob, inMemoryLimit); } catch (e) { if (e.code === 'read') throw e; why = e; }
  throwIfAborted(signal);
  if (info && prefer !== 'video' && typeof VideoDecoder !== 'undefined') {
    try {
      const clip = await openWebCodecs(info, turn, signal);
      if (clip) return clip;
      why = new ClipError('codec', `VideoDecoder does not support ${info.codec}`);
    } catch (e) { if (e.name === 'AbortError') throw e; why = e; }
  }
  if (typeof document === 'undefined') { info?.input.dispose(); throw why ?? new ClipError('codec', 'No VideoDecoder and no <video> element here'); }
  try { return await openVideoElement(blob, info, turn, signal); } catch (e) {
    info?.input.dispose();
    if (e.name === 'AbortError') throw e;
    throw new ClipError(info ? 'codec' : 'not-video', info ? `Cannot decode ${info.codec} in this browser` : 'Not a readable video', why ?? e);
  }
}

// ------------------------------------------------------------------------------------------------ container
async function demux(blob, limit) {
  const { source, windows } = await withoutEditLists(blob, limit);
  const input = new Input({ source, formats: [MP4, QTFF] });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new ClipError('no-track', 'The file has no video track');
    const [width, height, codedWidth, codedHeight, rotation, flip, config, codec, hdr] = await Promise.all([
      track.getDisplayWidth(), track.getDisplayHeight(), track.getCodedWidth(), track.getCodedHeight(),
      track.getRotation(), track.getFlip(), track.getDecoderConfig(), track.getInternalCodecId(), track.hasHighDynamicRange()]);
    // frame index: metadata only, no media data is touched
    let list = [];
    for await (const p of new EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })) list.push([p.timestamp, p.duration]);
    if (!list.length) throw new ClipError('no-track', 'The video track is empty');
    list.sort((a, b) => a[0] - b[0]);
    // the edit list decides what a player shows: a trimmed clip still carries the frames the person cut away
    const [from, to] = windows[track.number - 1] ?? [0, Infinity];
    const shown = list.filter(([t, d]) => t > from - Math.max(d, 1e-3) / 2 && t < to - 1e-4);
    if (shown.length) list = shown;
    const mediaTimes = Float64Array.from(list, p => p[0]), typical = median(diffs(mediaTimes)) || 1 / 30, last = list.at(-1);
    return {
      input, track, width, height, codedWidth, codedHeight, rotation, flip, hdr, config, mediaTimes, typical,
      frameTimes: mediaTimes.map(t => Math.max(0, t - from)),
      colorSpace: config?.colorSpace ?? null, codec: config?.codec ?? String(codec),
      duration: Math.min(to, last[0] + Math.max(last[1], typical / 2)) - from,
    };
  } catch (e) { input.dispose(); throw e; }
}
const diffs = a => Array.from(a.subarray(1), (v, i) => v - a[i]);
const median = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0;

/**
 * Reads the moov box, takes the edit list of every video track out of it (the box is renamed to 'free') and returns the
 * visible window [from, to) of each video track in media time. Two reasons: mediabunny applies only the start of an edit
 * list, and it does so with negative timestamps, which make WebKitGTK's VideoDecoder return the wrong pictures.
 */
async function withoutEditLists(blob, limit) {
  const small = blob.size <= limit, whole = small ? await blob.arrayBuffer() : null;
  const read = async (a, n) => small ? new DataView(whole, a, Math.min(n, whole.byteLength - a)) : new DataView(await blob.slice(a, a + n).arrayBuffer());
  const windows = []; let moov = null, at = 0, elsewhere = false, seen = false, head = 8; // seen: every address in the index has been looked at
  try {
    for (let pos = 0; pos + 8 <= blob.size;) {
      const h = await read(pos, 16); let size = h.getUint32(0); const type = h.getUint32(4);
      if (size === 1 && h.byteLength >= 16) size = Number(h.getBigUint64(8)); else if (size === 0) size = blob.size - pos;
      if (size < 8) { elsewhere = true; break; } // no camera writes that, and the browser would read on behind it
      if (type === 0x6d6f6f76) { if (moov) { elsewhere = true; break; } at = pos; head = h.getUint32(0) === 1 ? 16 : 8; moov = await read(pos, size); }     // moov. No camera writes a second one
      pos += size;
    }
    if (!moov && (await read(0, 4)).getUint32(0) !== 0x1a45dfa3) elsewhere = true; // no index that can be found from here, so nobody can say what is in it. (WebM has none)
    if (moov) {
      const boxes = function* (from, to) { for (let p = from; p + 8 <= to;) { const s = moov.getUint32(p); if (s < 8 || p + s > to) { if (moov.getUint32(p) || moov.getUint32(p + 4)) elsewhere = true; /* a length that no camera writes in here: what comes after it cannot be read. Only zeros: the end */ return; } yield [moov.getUint32(p + 4), p + 8, p + s]; p += s; } };
      const find = (type, box) => { if (box) for (const b of boxes(box[1], box[2])) if (b[0] === type) return b; return null; };
      const root = [0, head, moov.byteLength], timescaleOf = box => moov.getUint32(box[1] + (moov.getUint8(box[1]) === 1 ? 20 : 12));
      // An index may also say that the pictures lie elsewhere, at an address on the net. No camera writes that, and a browser would go there.
      const sources = trak => { const d = [0x6d646961, 0x6d696e66, 0x64696e66, 0x64726566].reduce((b, t) => find(t, b), trak); return d ? [...boxes(d[1] + 8, d[2])] : []; };  // mdia/minf/dinf/dref
      if (find(0x726d7261, root) || find(0x636d6f76, root)) elsewhere = true;                                      // rmra; cmov: an index that is packed away
      for (const trak of boxes(head, moov.byteLength)) if (trak[0] === 0x7472616b && sources(trak).some(([t, a, b]) => b - a < 4 || !(moov.getUint8(a + 3) & 1) && !(t === 0x75726c20 && b - a <= 5))) elsewhere = true; // each entry has to say "this file"; an 'url ' that says nothing at all means the same
      if (elsewhere) throw new Error('elsewhere'); seen = true;
      const movieScale = timescaleOf(find(0x6d766864, root));                                                      // mvhd
      for (const trak of boxes(head, moov.byteLength)) {
        if (trak[0] !== 0x7472616b) continue;                                                                      // trak
        const mdia = find(0x6d646961, trak), hdlr = find(0x68646c72, mdia), mdhd = find(0x6d646864, mdia);
        if (!hdlr || !mdhd || moov.getUint32(hdlr[1] + 8) !== 0x76696465) continue;                                // vide
        const elst = find(0x656c7374, find(0x65647473, trak)); let win = [0, Infinity];                            // edts/elst
        if (elst) {
          const v1 = moov.getUint8(elst[1]) === 1, count = moov.getUint32(elst[1] + 4);
          for (let i = 0, p = elst[1] + 8; i < count; i++, p += v1 ? 20 : 12) {
            const length = v1 ? Number(moov.getBigUint64(p)) : moov.getUint32(p), media = v1 ? Number(moov.getBigInt64(p + 8)) : moov.getInt32(p + 4);
            if (media === -1) continue;                                                                            // leading gap
            const from = media / timescaleOf(mdhd); win = [from, length ? from + length / movieScale : Infinity]; break; // 0 = open end (fragmented)
          }
          moov.setUint32(elst[1] - 4, 0x66726565);                                                                 // -> free
        }
        windows.push(win);
      }
    }
  } catch { if (!seen) elsewhere = true; /* an odd edit list: let the demuxer decide */ }
  if (elsewhere) throw new ClipError('read', 'The pictures are not in this file');
  const source = small ? new BufferSource(whole)
    : new BlobSource(moov ? new Blob([blob.slice(0, at), moov.buffer, blob.slice(at + moov.byteLength)]) : blob);
  return { source, windows };
}

// ------------------------------------------------------------------------------------------------ WebCodecs
async function openWebCodecs(info, turn, signal) {
  const { track, config, frameTimes, mediaTimes } = info;
  if (!config) return null;
  if (!(await track.canDecode())) return null;
  const sink = new VideoSampleSink(track);
  const N = frameTimes.length;
  // ask for a point inside the frame, not its exact start, so rounding can never pick the neighbour
  const probe = i => mediaTimes[i] + 0.25 * ((mediaTimes[i + 1] ?? mediaTimes[i] + info.typical) - mediaTimes[i]);
  const painter = makePainter(info, turn); let fix;                                            // HDR correction, chosen by the label of the first decoded frame

  async function* framesAt(indices, { maxSize, as = 'bitmap', signal: s = signal } = {}) {
    const order = indices.map((v, k) => [v, k]).sort((a, b) => a[0] - b[0]);
    for (const [v] of order) if (!(v >= 0 && v < N)) throw new RangeError(`frame ${v} of ${N}`);
    const it = sink.samplesAtTimestamps(order.map(o => probe(o[0])));
    try {
      for (const [index, position] of order) {
        throwIfAborted(s);
        const { value: sample, done } = await it.next();
        if (done || !sample) { sample?.close(); throw new ClipError('decode', `Frame ${index} could not be decoded`); }
        if (fix === undefined) fix = info.hdr ? hdrToSdr(info.colorSpace, sample.colorSpace) : null;
        let out; try { out = await painter((g, w, h) => sample.draw(g, 0, 0, w, h), maxSize, as, fix); } finally { sample.close(); }
        yield Object.assign(out, { index, position, time: frameTimes[index], exact: true });
      }
    } catch (e) { throw e.name === 'AbortError' || e instanceof ClipError || e instanceof RangeError ? e : new ClipError('decode', 'Decoding failed: ' + e.message, e); }
    finally { await it.return?.(); }
  }
  const clip = publicClip(info, 'webcodecs', framesAt, () => info.input.dispose());
  // Prove it: isConfigSupported can say yes and the decoder still fail (10-bit, lockdown mode, exotic profiles).
  const first = await withTimeout(clip.frameAt(0, { maxSize: 64 }), 8000, 'first frame'); first.close();
  return clip;
}

// ------------------------------------------------------------------------------------------------ <video> fallback
async function openVideoElement(blob, info, turn, signal) {
  // A File from iOS can come without a type, so label the copy by its own header and try the other label if the first is refused
  const brand = String.fromCharCode(...new Uint8Array(await blob.slice(8, 12).arrayBuffer()));
  const types = brand === 'qt  ' ? ['video/quicktime', 'video/mp4'] : ['video/mp4', 'video/quicktime'];
  let v = null, url = null, type = types[0], shown = -1, wake = () => {};                       // shown: media time of the picture in the element
  const drop = () => { if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); v = null; } URL.revokeObjectURL(url); };
  const close = () => { drop(); info?.input.dispose(); };
  const event = (name, ms, start) => withTimeout(new Promise((ok, no) => { v[`on${name}`] = ok; v.onerror = () => no(new ClipError('codec', v.error?.message || 'MEDIA_ERR ' + v.error?.code)); start(); }), ms, name);
  const load = async () => {
    drop(); shown = -1; const el = v = document.createElement('video');
    Object.assign(v, { muted: true, defaultMuted: true, playsInline: true, preload: 'auto', disableRemotePlayback: true });
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    // iOS only decodes for elements that are in the page; 2 px and nearly transparent is enough
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; document.body.append(v);
    // Tells which picture is really there. It can come before or after 'seeked', and late for an earlier seek.
    const watch = (_, m) => { if (el !== v) return; shown = m.mediaTime; wake(); el.requestVideoFrameCallback(watch); }; v.requestVideoFrameCallback?.(watch);
    // Only the metadata is certain: iOS loads no picture before play() or a seek, and refuses play() without a tap in Low Power Mode.
    await event('loadedmetadata', 12000, () => { url = URL.createObjectURL(new Blob([blob], { type })); v.src = url; v.load(); });
    await Promise.race([v.play().catch(() => {}), delay(1500)]); v.pause();
  };
  try {
    try { await load(); } catch { type = types[1]; await load(); }
    if (!v.videoWidth) throw new ClipError('codec', 'The video has no picture');
    throwIfAborted(signal);
    const duration = Number.isFinite(v.duration) ? v.duration : info?.duration ?? 0;
    const meta = info ?? { rotation: 0, flip: false, hdr: false, colorSpace: null, codec: 'unknown', typical: 1 / 30, approximate: true,
      frameTimes: Float64Array.from({ length: Math.max(1, Math.floor(duration * 30 + 1e-3)) }, (_, i) => i / 30) };
    Object.assign(meta, { width: v.videoWidth, height: v.videoHeight, duration: info?.duration ?? duration });
    const { frameTimes } = meta, painter = makePainter(meta, turn), end = Math.max(0, duration - 1e-3);
    /** Brings the picture that covers [from, to) into the element. false: it may be another one, `shown` says which if the browser told. */
    const show = async (from, to) => {
      const right = () => shown >= from - 2e-3 && shown < to - 2e-3;
      if (right()) return true;                                                                  // already there: nothing new would be announced
      for (let k = 0; k < 4; k++) try {
        if (k === 2) await load();                                                               // some iPhones stop announcing pictures for good: new element
        shown = -1; await event('seeked', 6000, () => { v.currentTime = Math.min(from + (k % 2 ? 0.7 : 0.5) * (to - from), end); });
        for (const t0 = performance.now(); !right() && performance.now() - t0 < 600;) await Promise.race([new Promise(ok => { wake = ok; }), delay(50)]);
        if (right()) return true;
        if (!v.requestVideoFrameCallback) return true;                                           // old browser: 'seeked' has to do
      } catch (e) { if (k === 3) throw e; }
      return false;
    };
    async function* framesAt(indices, { maxSize, as = 'bitmap', signal: s = signal } = {}) {
      const order = indices.map((x, k) => [x, k]).sort((a, b) => a[0] - b[0]);
      for (const [index] of order) if (!(index >= 0 && index < frameTimes.length)) throw new RangeError(`frame ${index} of ${frameTimes.length}`);
      for (const [index, position] of order) {
        throwIfAborted(s);
        const t = frameTimes[index], exact = await show(t, frameTimes[index + 1] ?? t + meta.typical);
        const out = await painter((g, w, h) => g.drawImage(v, 0, 0, w, h), maxSize, as);
        yield Object.assign(out, { index, position, time: shown >= 0 ? shown : t, exact });       // what was really on screen
      }
    }
    const clip = publicClip(meta, 'video', framesAt, close); (await clip.frameAt(0, { maxSize: 64 })).close();
    return clip;
  } catch (e) { close(); throw e; }
}

// ------------------------------------------------------------------------------------------------ shared
function publicClip(info, kind, framesAt, close) {
  const { width, height, duration, frameTimes, codec, hdr, rotation, flip, colorSpace } = info;
  return {
    kind, width, height, duration, frameTimes, codec, hdr, rotation, flip, colorSpace, approximateTimes: !!info.approximate, close, framesAt,
    frames: (start = 0, count = frameTimes.length - start, o) => framesAt(Array.from({ length: Math.max(0, Math.min(count, frameTimes.length - start)) }, (_, i) => start + i), o),
    async frameAt(index, o) { const it = framesAt([index], o); try { return (await it.next()).value; } finally { await it.return(); } },
  };
}

/** of: { width, height } as the file says it; turned on its side the other way round from here on. draw(g, w, h): into a box of that size that lies as the file says. after(g, w, h): on the finished picture. */
function makePainter(of, turn) {
  const side = turn % 180 !== 0, [W, H] = side ? [of.height, of.width] : [of.width, of.height]; Object.assign(of, { width: W, height: H }); let canvas = null, g = null;
  return async (draw, maxSize, as, after) => {
    const k = maxSize ? Math.min(1, maxSize / Math.max(W, H)) : 1, w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    if (!canvas || canvas.width !== w || canvas.height !== h) {
      canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      g = canvas.getContext('2d', { alpha: false });
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (turn) { const [a, b] = side ? [h, w] : [w, h]; g.save(); g.translate(w / 2, h / 2); g.rotate(turn * Math.PI / 180); g.translate(-a / 2, -b / 2); draw(g, a, b); g.restore(); } else draw(g, w, h);
    after?.(g, w, h);
    if (as === 'canvas') return { image: canvas, width: w, height: h, close() {} };
    const image = canvas.transferToImageBitmap ? canvas.transferToImageBitmap() : await createImageBitmap(canvas);
    return { image, width: w, height: h, close: () => image.close() };
  };
}

async function withTimeout(p, ms, what) {
  let t; const late = new Promise((_, no) => { t = setTimeout(() => no(new ClipError('timeout', `Timed out waiting for ${what}`)), ms); });
  try { return await Promise.race([p, late]); } finally { clearTimeout(t); }
}
