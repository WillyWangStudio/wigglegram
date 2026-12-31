// hdr.js - iPhones record HDR (10-bit HLG, BT.2020) by default. What a canvas shows of such a frame differs:
//   iPhone    WebKit asks for 8-bit frames and labels every H.264 and HEVC frame "BT.709, sRGB" (overrideColorSpaceAttachments in
//             RTCVideoDecoderH265.mm, read in the sources of Safari 17 to 27): raw HLG values, taken apart with the wrong matrix, flat and pale
//   WebKitGTK labels them correctly and does not convert them: raw HLG values
//   Chromium  converts them, but darkens the picture
// So the label of the decoded frame decides. If it is honest, a synthetic grey ramp shows what this browser makes of it.
//
//   const fix = hdrToSdr(clip.colorSpace, decodedFrame.colorSpace);   // null = nothing to do;  else fix(ctx2d, width, height) after drawing
//
// Target look: diffuse white (75 % HLG, 58 % PQ = 203 cd/m2) ends just below full white, brighter highlights are compressed above it.
const STEPS = 65, isHdr = t => t === 'hlg' || t === 'pq';

export function hdrToSdr(file, frame = file) {
  const transfer = file?.transfer; if (!isHdr(transfer)) return null;
  if (frame?.transfer && !isHdr(frame.transfer)) return convert(transfer, MATRIX_709_TO_2020);
  let seen; try { seen = drawRamp(file); } catch { return null; }                                // no such colour space here: leave the picture alone
  const want = Float32Array.from({ length: STEPS }, (_, i) => encode(shoulder(toScene(transfer, i / (STEPS - 1)))));
  if (seen.every((v, i) => Math.abs(v - 255 * i / (STEPS - 1)) < 8)) return convert(transfer);     // code values came out untouched
  // the browser converted: only bend its tone curve to the one we want
  const lut = new Uint8ClampedArray(256);
  for (let v = 0, i = 0; v < 256; v++) {
    while (i < STEPS - 2 && seen[i + 1] <= v) i++;
    const a = seen[i], b = seen[i + 1], f = b > a ? Math.min(1, Math.max(0, (v - a) / (b - a))) : 1; lut[v] = want[i] + (want[i + 1] - want[i]) * f;
  }
  return (g, w, h) => { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; } g.putImageData(im, 0, 0); };
}

/** R'G'B' that was made with the BT.709 matrix -> Y'CbCr -> R'G'B' with the BT.2020 matrix (rows) */
const MATRIX_709_TO_2020 = (() => {
  const y = [0.2126, 0.7152, 0.0722], row = (cb, cr) => y.map((k, i) => k + cb * ((i === 2) - k) / 1.8556 + cr * ((i === 0) - k) / 1.5748);
  return [row(0, 1.4746), row(-0.0593 * 1.8814 / 0.678, -0.2627 * 1.4746 / 0.678), row(1.8814, 0)];
})();

/** code value 0..1 -> linear light, diffuse white = 1 */
function toScene(transfer, v) {
  if (transfer === 'hlg') return (v <= 0.5 ? v * v / 3 : (Math.exp((v - 0.55991073) / 0.17883277) + 0.28466892) / 12) / 0.26496;
  const p = v ** (1 / 78.84375); return 10000 / 203 * (Math.max(0, p - 0.8359375) / (18.8515625 - 18.6875 * p)) ** (1 / 0.1593017578125);
}
const shoulder = x => x <= 0.75 ? x : 0.75 + 0.25 * (1 - Math.exp(-(x - 0.75) / 0.25));
const encode = l => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);

function convert(transfer, matrix) {
  const [[a0, a1, a2], [b0, b1, b2], [c0, c1, c2]] = matrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const lin = Float32Array.from({ length: 256 }, (_, i) => toScene(transfer, i / 255)), out = Uint8ClampedArray.from({ length: 4097 }, (_, i) => encode(i / 4096));
  return (g, w, h) => {
    const im = g.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      let x = d[i], y = d[i + 1], z = d[i + 2];
      if (matrix) { const p = a0 * x + a1 * y + a2 * z + .5, q = b0 * x + b1 * y + b2 * z + .5, s = c0 * x + c1 * y + c2 * z + .5; x = p < 0 ? 0 : p > 255 ? 255 : p | 0; y = q < 0 ? 0 : q > 255 ? 255 : q | 0; z = s < 0 ? 0 : s > 255 ? 255 : s | 0; }
      const R = lin[x], G = lin[y], B = lin[z];
      let r = 1.6605 * R - 0.5876 * G - 0.0728 * B, gg = -0.1246 * R + 1.1329 * G - 0.0083 * B, b = -0.0182 * R - 0.1006 * G + 1.1187 * B;   // BT.2020 -> BT.709
      const m = Math.max(r, gg, b); if (m > 0.75) { const k = shoulder(m) / m; r *= k; gg *= k; b *= k; }                                  // same factor for all three keeps the hue
      d[i] = out[r > 0 ? r * 4096 | 0 : 0]; d[i + 1] = out[gg > 0 ? gg * 4096 | 0 : 0]; d[i + 2] = out[b > 0 ? b * 4096 | 0 : 0];
    }
    g.putImageData(im, 0, 0);
  };
}

function drawRamp(cs) {
  const bar = 8, w = STEPS * bar + 8 & ~1, h = 16, yuv = new Uint8Array(w * h * 3 / 2).fill(128);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) yuv[y * w + x] = Math.round(16 + 219 * Math.min(STEPS - 1, x / bar | 0) / (STEPS - 1));
  const frame = new VideoFrame(yuv, { format: 'I420', codedWidth: w, codedHeight: h, timestamp: 0, colorSpace: { primaries: cs.primaries, transfer: cs.transfer, matrix: cs.matrix, fullRange: false } });
  try {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d', { alpha: false }); g.drawImage(frame, 0, 0); const d = g.getImageData(0, 8, w, 1).data;
    return Float32Array.from({ length: STEPS }, (_, i) => d[4 * (i * bar + 4) + 1]);
  } finally { frame.close(); }
}
