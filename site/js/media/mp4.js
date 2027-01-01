// mp4.js - writes an H.264 MP4 that iOS Photos and Instagram accept: avc1, yuv420p, constant frame rate, moov first, limited range (full range
// where the browser leaves no choice: iOS up to 26). Primaries and matrix are BT.709. The transfer tag is sRGB (1-13-1, like an iPhone's own
// screen recordings), because that is what canvas pixels are: Apple decodes the plain bt709 tag with gamma 1.96, which shows mid-tones up to
// 11 levels lighter than the preview. transfer:'bt709' restores 1-1-1 (only GStreamer players need it: WebKitGTK's <video> decodes 1-13-1
// with the BT.601 matrix).
//
//   const blob = await encodeMp4({ width: 1080, height: 1440, fps: 30, frameCount: 120,
//     frames: i => canvasForFrame(i),          // canvas | OffscreenCanvas | ImageBitmap | ImageData | VideoFrame |
//                                              // { rgba: Uint8Array, flipY?: boolean } (gl.readPixels) - or a promise of one
//     keyOf: i => viewOfFrame(i),              // optional: frames with the same key are rendered and converted only once
//     turn: 18,                                // optional: the pictures repeat after so many frames. Two turns are encoded, the second
//                                              // one is written again and again
//     bitrate, onProgress: p => {}, signal, onInfo: info => {} });
//
// frames may also be an async iterable. Runs in a window or in a worker (the MediaRecorder fallback needs a window).
import { part } from '../part.js';
let Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedPacket, Input, BufferSource, MP4, EncodedPacketSink, readPixels;
const tools = async () => { if (!readPixels) { const [b, p] = await Promise.all([part('media/mediabunny-lite.min'), part('media/pixels')]); ({ Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedPacket, Input, BufferSource, MP4, EncodedPacketSink } = b); ({ readPixels } = p); } };

export class EncodeError extends Error { constructor(message, cause) { super(message, { cause }); this.name = 'EncodeError'; } }
const abortError = () => new DOMException('Aborted', 'AbortError');
const throwIfAborted = s => { if (s?.aborted) throw s.reason ?? abortError(); };
const even = n => Math.max(2, Math.round(n / 2) * 2);

/**
 * About 0.43 bit per pixel at 30 fps: 20 Mbit/s for 1080x1440, 25 for 1080x1920, 9 for 720x960. Film grain is new in every view, so a
 * wiggle needs far more than ordinary video; measured on grainy 1080x1440 views: SSIM 0.86 at 10, 0.94 at 20, 0.98 at 40 Mbit/s.
 * Safari gets 20 % more: it starts with Constrained Baseline (see supportedConfigs), and older versions stay below the rate they are given.
 * Up to 1080x1920 never more than 25 Mbit/s, the limit reported for Instagram.
 */
export const suggestBitrate = (w, h, fps = 30) =>
  Math.round(Math.min(w * h > 1080 * 1920 ? 40e6 : 25e6, Math.max(3e6, w * h * Math.sqrt(fps / 30) * (isWebKit() ? 15.6 : 13))) / 1e5) * 1e5;

// ------------------------------------------------------------------------------------------------ public entry
export async function encodeMp4({ width, height, fps = 30, frameCount, frames, keyOf, bitrate, gopSeconds = 1, turn = 0, signal, onProgress, onInfo,
  stallMs = 4000, transfer = 'iec61966-2-1', codecs, allowRecorder = true }) {
  width = even(width); height = even(height); throwIfAborted(signal); await tools();
  bitrate ??= suggestBitrate(width, height, fps);
  const fullRange = !limitedRangeCounts(), color = { primaries: 'bt709', transfer, matrix: 'bt709', fullRange };
  const job = makeJob({ width, height, frameCount, frames, keyOf, signal, fullRange });
  const tried = [], stalled = new Set(); let failure = null, repeat = turn > 1 && typeof frames === 'function' && frameCount % turn === 0 && frameCount > 2 * turn;
  if (typeof VideoEncoder !== 'undefined') {
    for await (const config of supportedConfigs({ width, height, fps, bitrate, codecs })) {
      const family = config.codec.slice(0, 9) + config.latencyMode;
      if (stalled.has(family)) continue;                // silence depends on profile and mode, another level would only cost the time again
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const once = (n, gop) => encodeOnce(config, job, { n, fps, gop, color, signal, onProgress, stallMs }); let r = null;
          // WebKit's encoder lowers its bit rate when frames arrive faster than they are played, from the second second on. Two turns are over before that,
          // take a fraction of the time, and every turn of the clip is the same, bit by bit.
          if (repeat && !(r = again(await once(2 * turn, turn), turn, frameCount))) repeat = false;
          r ||= await once(frameCount, Math.max(1, Math.round(gopSeconds * fps)));
          // The container repeats what we put in; only the range is taken from the stream, because the encoder may have converted it.
          const stream = avcColour(r.description), blob = await mux(r, { width, height, fps, color: { ...color, fullRange: stream?.fullRange ?? fullRange } });
          onInfo?.({ path: 'webcodecs', codec: config.codec, latencyMode: config.latencyMode, bitrate, frames: r.packets.length, encoded: repeat ? 2 * turn : r.packets.length, bytes: blob.size, tried, stream });
          return blob;
        } catch (e) {
          if (signal?.aborted || e.name === 'AbortError') throw e;
          if (job.sourceError) throw job.sourceError;      // the caller's own render failed: another encoder will not help
          failure = e; tried.push(`${config.codec}/${config.latencyMode}: ${e.message}`);
          if (!job.canReplay()) throw new EncodeError('The encoder failed half way and the frames cannot be read again', e);
          if (e.stalled) stalled.add(family);
          if (!e.producedOutput) break;                 // never worked: next configuration. It did work (app was in the background?): once more
        }
      }
    }
  }
  if (allowRecorder && typeof MediaRecorder !== 'undefined' && typeof document !== 'undefined') {
    const blob = await recordOnce(job, { width, height, fps, bitrate, signal, onProgress });
    onInfo?.({ path: 'mediarecorder', bitrate, bytes: blob.size, tried });
    return blob;
  }
  throw new EncodeError('This browser cannot write H.264: ' + (tried.join('; ') || 'no VideoEncoder'), failure);
}

// ------------------------------------------------------------------------------------------------ choice of codec string
//             level  macroblocks/s  macroblocks/frame  bit/s (Baseline and Main; High allows 1.25 x)
const LEVELS = [[30, 40500, 1620, 10e6], [31, 108000, 3600, 14e6], [32, 216000, 5120, 20e6], [40, 245760, 8192, 20e6], [41, 245760, 8192, 50e6],
  [42, 522240, 8704, 50e6], [50, 589824, 22080, 135e6], [51, 983040, 36864, 240e6], [52, 2073600, 36864, 240e6]];
function isWebKit() {
  const { vendor = '', userAgent: ua } = navigator;               // vendor is missing in workers of some browsers, the user agent is not
  return /apple/i.test(vendor) || /\b(iPad|iPhone|iPod)\b/.test(ua) || (/AppleWebKit/.test(ua) && !/Chrome|Chromium/.test(ua));
}

async function* supportedConfigs({ width, height, fps, bitrate, codecs }) {
  const mb = Math.ceil(width / 16) * Math.ceil(height / 16);
  const fit = LEVELS.filter(l => mb * fps <= l[1] && mb <= l[2] && bitrate <= l[3]).map(l => l[0]);
  const levels = [...new Set([fit[0] ?? 52, fit.find(l => l >= 42) ?? 52, 52])];
  // Safari 26/27 on machines that end up in Apple's software encoder accepts Main and High but never returns a frame
  // (WebKit bug 324827, fixed in WebKit in September 2026); Constrained Baseline is not affected, so it goes first there.
  const profiles = isWebKit() ? ['42e0', '6400', '4d00'] : ['6400', '4d00', '42e0'];
  const list = codecs ?? profiles.flatMap(p => levels.map(l => `avc1.${p}${l.toString(16).padStart(2, '0')}`));
  for (const latencyMode of ['quality', 'realtime']) for (const codec of list) {
    const config = { codec, width, height, bitrate, framerate: fps, latencyMode, bitrateMode: 'variable', avc: { format: 'avc' } };
    let ok = false; try { ok = (await VideoEncoder.isConfigSupported(config)).supported; } catch { /* unknown member or codec */ }
    if (ok) yield config;
  }
}

// ------------------------------------------------------------------------------------------------ WebCodecs
/** The second of two turns as often as it takes to fill the clip, or null when it does not stand on its own. The first one still has the encoder's start in it. */
function again(r, turn, total) {
  const k = r.packets.findIndex(p => p.index === turn), one = r.packets.slice(k);
  if (k !== turn || one[0].type !== 'key' || one.length !== turn || one.some(p => p.index < turn || p.index >= 2 * turn)) return null;
  return { ...r, packets: Array.from({ length: total / turn }, (_, t) => one.map(p => ({ ...p, index: p.index + (t - 1) * turn }))).flat() };
}
async function encodeOnce(config, job, { n, fps, gop, color, signal, onProgress, stallMs }) {
  const packets = []; let description = null, codec = config.codec, error = null, wake = () => {}, submitted = 0;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
      const c = meta?.decoderConfig; if (c) { if (c.description && !description) description = bytes(c.description).slice(); codec = c.codec ?? codec; }
      packets.push({ data, type: chunk.type, index: Math.round(chunk.timestamp * fps / 1e6) });
      onProgress?.(Math.min(1, packets.length / (n ?? Math.max(submitted, packets.length + 1)))); wake();
    },
    error(e) { error = e; wake(); },
  });
  encoder.addEventListener?.('dequeue', () => wake());
  const nudge = ms => new Promise(ok => { const t = setTimeout(() => ok(true), ms); wake = () => { clearTimeout(t); ok(false); }; });
  // Waits while busy() holds. `silent` counts 50 ms ticks without any output since the last packet, added up over all waits.
  // Ticks, not the clock: a page that iOS suspends for a minute must not look like a stalled encoder.
  let seen = 0, silent = 0;
  const settle = async busy => {
    for (let ticks = 0; busy(ticks);) {
      const timer = await nudge(50); throwIfAborted(signal); if (error) throw error;
      if (packets.length !== seen) { seen = packets.length; silent = 0; } else if (timer) { ticks++; if (++silent * 50 >= stallMs) throw Object.assign(new EncodeError('encoder stalled'), { stalled: true }); }
    }
  };
  try {
    encoder.configure(config);
    for (let i = 0; n === undefined || i < n; i++) {
      throwIfAborted(signal); if (error) throw error;
      const yuv = await job.i420(i); if (!yuv) break;
      const frame = new VideoFrame(yuv, {
        format: 'I420', codedWidth: job.width, codedHeight: job.height, timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps), colorSpace: color,
      });
      try { encoder.encode(frame, { keyFrame: i % gop === 0 }); } finally { frame.close(); }
      submitted++;
      if (packets.length) job.confirmed();
      // Back-pressure. encodeQueueSize alone is not enough: before 2025 WebKit always reported 0. The second limit bounds
      // memory, and gives way when the queue is empty and nothing arrives, because an encoder may hold frames for look-ahead.
      await settle(ticks => encoder.encodeQueueSize > 2 || (submitted - packets.length > 12 && !(encoder.encodeQueueSize === 0 && ticks >= 3)));
    }
    let flushed = false; const flush = encoder.flush().then(() => { flushed = true; wake(); }, e => { error ??= e; wake(); });
    await settle(() => !flushed); await flush; if (error) throw error;
    if (!packets.length) throw new EncodeError('encoder returned nothing');
    if (packets.length < submitted && config.latencyMode === 'quality') throw new EncodeError(`encoder returned ${packets.length} of ${submitted} frames`);
    return { packets, description, codec };
  } catch (e) { const err = e instanceof Error ? e : new EncodeError(String(e)); try { err.producedOutput = packets.length > 0; } catch { /* frozen */ } throw err; }
  finally { if (encoder.state !== 'closed') encoder.close(); }
}
const bytes = b => ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b);

async function mux({ packets, description, codec }, { width, height, fps, color }) {
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(source, { frameRate: fps });       // timestamps are snapped to exact multiples of 1/fps
  await output.start();
  // The colour description is ours, not the browser's: we did the RGB -> YUV conversion, so we know what is in the stream.
  const meta = { decoderConfig: { codec, codedWidth: width, codedHeight: height, ...(color && { colorSpace: color }), ...(description && { description }) } };
  const byTime = packets.map(p => p.index).sort((a, b) => a - b), next = new Map(byTime.map((v, k) => [v, byTime[k + 1] ?? v + 1]));
  for (const p of packets) await source.add(new EncodedPacket(p.data, p.type, p.index / fps, (next.get(p.index) - p.index) / fps), meta);
  await output.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}

// ------------------------------------------------------------------------------------------------ range
/**
 * Up to iOS 26 WebKit copies every I420 frame into a full-range buffer, whatever colorSpace.fullRange says (createPixelBufferFromI420Buffer;
 * the flag counts from 27.0). Limited-range data would come out washed out there, so ask: is Y = 235 drawn as white?
 */
let counts;
function limitedRangeCounts() {
  if (counts === undefined) try {
    const n = 32, yuv = new Uint8Array(n * n * 3 / 2).fill(128); yuv.fill(235, 0, n * n);
    const f = new VideoFrame(yuv, { format: 'I420', codedWidth: n, codedHeight: n, timestamp: 0, colorSpace: { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: false } });
    const g = new OffscreenCanvas(n, n).getContext('2d', { alpha: false }); g.drawImage(f, 0, 0); f.close(); counts = g.getImageData(n / 2, n / 2, 1, 1).data[1] > 245;
  } catch { counts = !isWebKit(); }
  return counts;
}

/** What an H.264 stream says about its own colours: { fullRange, primaries, transfer, matrix } (ISO 23091-2 numbers); null = it does not say. */
export function avcColour(avcC) {
  const b = avcC && bytes(avcC); if (!b || b[0] !== 1 || !(b[5] & 31)) return null;
  const nal = b.subarray(8, 8 + (b[6] << 8 | b[7])), s = []; for (let i = 1, zeros = 0; i < nal.length; i++) { if (zeros > 1 && nal[i] === 3) { zeros = 0; continue; } s.push(nal[i]); zeros = nal[i] ? 0 : zeros + 1; }
  let p = 0; const u = n => { let v = 0; for (; n--; p++) v = v * 2 + ((s[p >> 3] ?? 0) >> (7 - (p & 7)) & 1); return v; }, ue = () => { let z = 0; while (!u(1) && z < 32) z++; return 2 ** z - 1 + u(z); };
  const profile = u(8); u(16); ue();
  if ([100, 110, 122, 244, 44].includes(profile)) { if (ue() === 3) u(1); ue(); ue(); u(1); if (u(1)) return null; }      // scaling lists: not worth reading
  ue(); const poc = ue(); if (poc === 0) ue(); else if (poc === 1) { u(1); ue(); ue(); for (let n = ue(); n-- > 0;) ue(); }
  ue(); u(1); ue(); ue(); if (!u(1)) u(1); u(1); if (u(1)) { ue(); ue(); ue(); ue(); }                                      // reference frames, size, cropping
  if (!u(1)) return null;                                                                                                // no VUI
  if (u(1) && u(8) === 255) u(32); if (u(1)) u(1); if (!u(1)) return null;                                                // aspect, overscan, video signal
  u(3); const fullRange = !!u(1), d = u(1); return { fullRange, primaries: d ? u(8) : null, transfer: d ? u(8) : null, matrix: d ? u(8) : null };
}

// ------------------------------------------------------------------------------------------------ frames in, I420 out
function makeJob({ width, height, frameCount, frames, keyOf, signal, fullRange }) {
  const iterable = typeof frames !== 'function' ? (frames[Symbol.asyncIterator] ?? frames[Symbol.iterator]).call(frames) : null;
  if (!iterable && !(frameCount > 0)) throw new TypeError('frameCount is needed when frames is a function');
  const cache = new Map(), limit = Math.max(4, Math.floor(96e6 / (width * height * 1.5)));   // about 96 MB of I420
  const replay = new Map(); let proven = false, pulled = 0;
  const toI420 = async src => { const { rgba, flipY } = readPixels(src, width, height); return rgbaToI420(rgba, width, height, { flipY, fullRange }); };
  return {
    width, height, frameCount, fullRange, sourceError: null,
    /** An iterable cannot be rewound: its first frames are kept until an encoder has returned something. */
    confirmed() { proven = true; },
    canReplay: () => !iterable || !proven,
    async guard(f) { try { return await f(); } catch (e) { this.sourceError = e; throw e; } },
    async i420(i) {
      if (iterable) {
        if (i < pulled) { const yuv = replay.get(i); if (proven) replay.delete(i); if (!yuv) throw new EncodeError('frames cannot be read again'); return yuv; }
        if (frameCount !== undefined && i >= frameCount) return null;
        const { value, done } = await this.guard(() => iterable.next()); if (done) return null;
        pulled++; const yuv = await toI420(value); value.close?.(); if (!proven) replay.set(i, yuv); return yuv;
      }
      const key = keyOf?.(i); if (key !== undefined && cache.has(key)) return cache.get(key);
      const src = await this.guard(() => frames(i)); throwIfAborted(signal);
      if (!src) throw new EncodeError(`frames(${i}) returned nothing`);
      const yuv = await toI420(src);
      if (key !== undefined) { if (cache.size >= limit) cache.delete(cache.keys().next().value); cache.set(key, yuv); }
      return yuv;
    },
  };
}

/** sRGB bytes -> I420 with the BT.709 matrix, chroma sited left as H.264 assumes when nothing else is said. */
export function rgbaToI420(rgba, w, h, { flipY = false, fullRange = false } = {}) {
  const out = new Uint8Array(w * h * 3 / 2), px = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h), cw = w >> 1; let u = w * h, v = u + (u >> 2);
  // 16 bit fixed point. `half` rounds, but is one short of a half: pure blue and red give exactly 255.5 in full range and must not wrap to 0
  const [yr, yg, yb, y0] = fullRange ? [13933, 46871, 4732, 32768] : [11966, 40254, 4064, 1081344], half = (128 << 19) + (1 << 18) - 1;
  const [ur, ug, k, vg, vb] = fullRange ? [-7509, -25259, 32768, -29763, -3005] : [-6596, -22189, 28785, -26145, -2640];
  for (let y = 0; y < h; y += 2, u += cw, v += cw) {
    const a = (flipY ? h - 1 - y : y) * w, b = (flipY ? h - 2 - y : y + 1) * w, ya = y * w, yb2 = ya + w;
    let pr = 0, pg = 0, pb = 0;                                                    // column to the left (two rows summed)
    for (let x = 0; x < w; x += 2) {
      const p0 = px[a + x], p1 = px[a + x + 1], q0 = px[b + x], q1 = px[b + x + 1];
      const r0 = p0 & 255, g0 = p0 >>> 8 & 255, b0 = p0 >>> 16 & 255, r1 = p1 & 255, g1 = p1 >>> 8 & 255, b1 = p1 >>> 16 & 255;
      const r2 = q0 & 255, g2 = q0 >>> 8 & 255, b2 = q0 >>> 16 & 255, r3 = q1 & 255, g3 = q1 >>> 8 & 255, b3 = q1 >>> 16 & 255;
      out[ya + x] = yr * r0 + yg * g0 + yb * b0 + y0 >> 16; out[ya + x + 1] = yr * r1 + yg * g1 + yb * b1 + y0 >> 16;
      out[yb2 + x] = yr * r2 + yg * g2 + yb * b2 + y0 >> 16; out[yb2 + x + 1] = yr * r3 + yg * g3 + yb * b3 + y0 >> 16;
      const mr = r0 + r2, mg = g0 + g2, mb = b0 + b2, nr = r1 + r3, ng = g1 + g3, nb = b1 + b3;
      if (x === 0) { pr = mr; pg = mg; pb = mb; }
      const R = pr + 2 * mr + nr, G = pg + 2 * mg + ng, B = pb + 2 * mb + nb;       // weights 1 2 1 across, 1 1 down = 8
      out[u + (x >> 1)] = ur * R + ug * G + k * B + half >> 19;
      out[v + (x >> 1)] = k * R + vg * G + vb * B + half >> 19;
      pr = nr; pg = ng; pb = nb;
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ MediaRecorder fallback (real time)
async function recordOnce(job, { width, height, fps, bitrate, signal, onProgress }) {
  const type = ['video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
  if (!type) throw new EncodeError('MediaRecorder cannot write MP4 here');
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), g = canvas.getContext('2d', { alpha: false });
  const paint = async i => { const yuv = await job.i420(i); if (!yuv) return false; g.putImageData(new ImageData(i420ToRgba(yuv, width, height, job.fullRange), width, height), 0, 0); return true; };
  if (!(await paint(0))) throw new EncodeError('no frames');
  const stream = canvas.captureStream(fps), track = stream.getVideoTracks()[0], parts = [];
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bitrate });
  const stopped = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = e => no(e.error ?? new EncodeError('MediaRecorder failed')); });
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; stopped.catch(() => {}); // it can fail long before somebody waits for it
  let i = 0; const total = job.frameCount;
  try {
    rec.start(); const t0 = performance.now();
    for (i = 1; total === undefined || i < total; i++) {
      const wait = t0 + i * 1000 / fps - performance.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
      throwIfAborted(signal); if (rec.state === 'inactive') { await stopped; throw new EncodeError('MediaRecorder stopped by itself'); } if (!(await paint(i))) break; track.requestFrame?.(); onProgress?.(total ? i / total : 0.5);
    }
    await new Promise(r => setTimeout(r, 1000 / fps + 60)); rec.stop(); await stopped;
  } finally { track.stop(); if (rec.state !== 'inactive') rec.stop(); }
  onProgress?.(1);
  return remux(new Blob(parts, { type: 'video/mp4' }), { width, height, fps });
}

/** MediaRecorder writes fragments with wall-clock timestamps: turn that into a plain MP4 on the frame grid. */
async function remux(blob, { width, height, fps }) {
  const input = new Input({ source: new BufferSource(await blob.arrayBuffer()), formats: [MP4] });
  try {
    const track = await input.getPrimaryVideoTrack(), config = await track.getDecoderConfig(), found = new Map();
    // WebKitGTK writes its last fragment header twice, the first one with wrong offsets: of two packets with one time, the later is right
    for await (const p of new EncodedPacketSink(track).packets()) found.set(Math.round(p.timestamp * 1e4), p);
    const list = [...found.values()]; if (!list.length) throw new EncodeError('MediaRecorder returned nothing');
    const start = Math.min(...list.map(p => p.timestamp)); let last = -1;
    const packets = list.map(p => { const index = Math.max(last + 1, Math.round((p.timestamp - start) * fps)); last = index; return { data: p.data, type: p.type, index }; });
    return await mux({ packets, codec: config.codec, description: config.description && bytes(config.description) }, { width, height, fps });
  } finally { input.dispose(); }
}

function i420ToRgba(yuv, w, h, fullRange) {
  const out = new Uint8ClampedArray(w * h * 4), U = w * h, V = U + (U >> 2), cw = w >> 1, [k, y0, c] = fullRange ? [1, 0, 1] : [255 / 219, 16, 255 / 224];
  for (let y = 0, o = 0; y < h; y++) for (let x = 0, a = (y >> 1) * cw; x < w; x++, o += 4) {
    const Y = k * (yuv[y * w + x] - y0), u = c * (yuv[U + a + (x >> 1)] - 128), v = c * (yuv[V + a + (x >> 1)] - 128);
    out[o] = Y + 1.5748 * v; out[o + 1] = Y - 0.187324 * u - 0.468124 * v; out[o + 2] = Y + 1.8556 * u; out[o + 3] = 255;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ wiggle timing
/** View index for every output frame: 0 1 2 3 2 1, each held for `hold` frames, whole loops until minSeconds is reached. */
export function wiggleSchedule({ views, fps = 30, hold = 3, minSeconds = 3, order = 'pingpong' }) {
  const loop = Array.from({ length: views }, (_, i) => i);
  if (order === 'pingpong') for (let i = views - 2; i > 0; i--) loop.push(i);
  const once = loop.flatMap(v => Array(hold).fill(v)), times = Math.max(1, Math.ceil(minSeconds * fps / once.length));
  return Array.from({ length: times * once.length }, (_, i) => once[i % once.length]);
}
