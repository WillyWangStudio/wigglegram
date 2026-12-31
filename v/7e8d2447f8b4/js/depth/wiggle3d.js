// One photo + a small disparity map -> parallax views without rubber-sheet stretching. The work is done in paint.wasm (source: research/depth/paint.c).
//   const p = await Painter.open(module), input = p.photo(rgba, w0, h0, w, h, dw, dh); p.shrink(); p.map(disp); p.layers(.045, .6); const rgbn = p.view(t, pivot)
// disp: disparity 0..1 (bigger = nearer), dw x dh, same field of view as the photo. t in [-1, 1] = camera position; pivot = disparity that stays still.
export class Painter {
  static async open(module) { const p = new Painter(); p.x = (await WebAssembly.instantiate(module, {})).exports; return p; }
  /** A small made-up scene from end to end, so that the engine has good code ready when the photo comes. */
  rehearse(w = 320, h = 240) { const dw = 112, dh = 84; for (let i = 0; i < 2; i++) { this.photo(Uint8Array.from({ length: w * h * 16 }, (_, k) => k * 7919 >> 5), w * 2, h * 2, w, h, dw, dh); this.shrink(); this.map(Float32Array.from({ length: dw * dh }, (_, k) => k % dw % 40 > 15 ? .8 : .2)); this.layers(.045, .5); this.view(-1, .5); this.view(1, .5); } }
  bytes(at, n) { return new Uint8ClampedArray(this.x.memory.buffer, at, n); }
  /** A photo (w0 x h0) that is painted at w x h. see: also -> what the network looks at, dw x dh x 3 floats */
  photo(rgba, w0, h0, w, h, dw, dh, see = true) { const { x } = this, at = x.room(w0, h0, w, h, dw, dh); if (!at) throw new Error('out of memory'); this.bytes(at, rgba.length).set(rgba); this.w = w; this.h = h; this.n = dw * dh; if (!see) return null; const p = x.input(); return new Float32Array(x.memory.buffer, p, this.n * 3).slice(); }
  shrink() { this.x.shrink(); }
  map(disp) { const { x } = this; new Float32Array(x.memory.buffer, x.map(), this.n).set(disp); x.mapped(); this.key = ''; }
  /** The two layers, for a camera that goes at most this far (parallax: share of the width). pivot: the subject's disparity, it sets how much a step in depth moves */
  layers(parallax, pivot) { const key = [parallax, pivot].join(); if (key === this.key) return; this.x.layers(parallax, pivot); this.key = key; }
  /** -> RGB and how near it is (0..250), w x h */
  view(t, pivot) { const at = this.x.view(t, pivot); return this.bytes(at, this.w * this.h * 4).slice(); }
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Any affine disparity -> 0..1, the outermost half percent on both ends cut off */
export function normalise(disp, loP = 0.005, hiP = 0.995) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < disp.length; i++) { const v = disp[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
  const H = new Uint32Array(2048), k = 2047 / (mx - mn || 1), n = disp.length;
  for (let i = 0; i < n; i++) H[((disp[i] - mn) * k) | 0]++;
  const at = p => { let s = 0; const t = p * n; for (let i = 0; i < 2048; i++) { s += H[i]; if (s >= t) return mn + i / k; } return mx; };
  const lo = at(loP), r = 1 / (at(hiP) - lo || 1), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = clamp((disp[i] - lo) * r, 0, 1);
  return o;
}
