// pixels.js - one way to get upright, tightly packed sRGB bytes out of whatever the renderer hands over.
// Accepts canvas | OffscreenCanvas | ImageBitmap | VideoFrame | <video> | <img> | ImageData | { rgba: Uint8Array, flipY?: boolean }
// ({ rgba, flipY: true } is what gl.readPixels returns; it skips a GPU -> canvas -> CPU round trip).
let scratch = null;
export function readPixels(src, w, h) {
  if (src.rgba) {
    if (src.rgba.length < w * h * 4) throw new RangeError(`expected ${w * h * 4} bytes of RGBA, got ${src.rgba.length}`);
    return src;
  }
  if (typeof ImageData !== 'undefined' && src instanceof ImageData) {
    if (src.width !== w || src.height !== h) throw new RangeError(`ImageData is ${src.width}x${src.height}, expected ${w}x${h}`);
    return { rgba: src.data };
  }
  if (!scratch || scratch.canvas.width !== w || scratch.canvas.height !== h) {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    scratch = c.getContext('2d', { alpha: false, willReadFrequently: true });
  }
  scratch.imageSmoothingQuality = 'high'; scratch.drawImage(src, 0, 0, w, h);
  return { rgba: scratch.getImageData(0, 0, w, h).data };
}
/** Same, always top-down and at offset 0 of its own buffer or view. */
export function topDown(src, w, h) {
  const { rgba, flipY } = readPixels(src, w, h); if (!flipY) return rgba;
  const out = new Uint8Array(w * h * 4), row = w * 4;
  for (let y = 0; y < h; y++) out.set(rgba.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  return out;
}
