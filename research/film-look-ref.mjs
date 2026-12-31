// film-look-ref.mjs - standalone reference for the film looks (pure JS, no dependencies; ffmpeg is used only by the CLI).
//
// Library:  import { LOOKS, makeLut, applyLook, makeGrainTile, tune } from './film-look-ref.mjs'
// CLI:      node film-look-ref.mjs in.png out.png --look gold200 [--ev 0.3] [--set grain.amount=0] [--frame 0]
//           node film-look-ref.mjs --sheet sheet.jpg [--cell 300 --cols 6 --look a,b] a.png b.png ...
//           node film-look-ref.mjs --list
//
// The work is split exactly as in the shader (film-look-gl.mjs):
//   spatial, uniforms only :  softness -> highlight headroom, exposure, white balance -> vignette -> halation -> bloom -> grain (log exposure)
//   per colour, 3D LUT     :  layer sensitivities -> negative -> dye coupling -> print -> split tone -> hue trims -> fade -> sRGB
// Pixel values are linear light, Rec.709 primaries, 1.0 = display white, 0.18 = mid grey. "Stops" are log2, densities log10.

// ------------------------------------------------------------------------------------------------ helpers
export const LUT_MAX = 4;                                   // linear value of the last LUT node: 2 stops over display white
const LUT_A = 64, LUT_K = Math.log(1 + LUT_A * LUT_MAX);
export const lutShape = x => Math.log(1 + LUT_A * Math.min(Math.max(x, 0), LUT_MAX)) / LUT_K;     // linear -> 0..1 LUT coordinate
export const lutUnshape = u => (Math.exp(u * LUT_K) - 1) / LUT_A;
export const srgbDecode = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const srgbEncode = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sp = (z, w) => { const t = z / w; return t > 30 ? z : t < -30 ? 0 : w * Math.log1p(Math.exp(t)); };   // softplus: a toe of width w
const mix = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------------------------------------ parameters
export const DEFAULTS = {
  // spatial part (shader uniforms, no LUT rebuild)
  ev: 0, temp: 0, tint: 0,          // stops: + brighter / + warmer (R up, B down) / + magenta
  soft: 0.45, sharpen: 0,           // lens + film softness, sigma in px at 1080 px image width; unsharp mask amount (digital look only)
  vignette: 0.35, flash: 0,         // stops lost in the corner; centre-to-edge fall-off of an on-camera flash, stops
  halation: { amount: 0.10, radius: 0.012, threshold: 0.70, color: [1, 0.28, 0.04] },  // radius = fraction of image width
  bloom: { amount: 0.03, radius: 0.010 },                                              // share of the light that is scattered
  grain: { amount: 0.12, size: 0.70, clump: 0.12, color: 0.35, digital: 0 },            // stops rms; sigma px at 1080; share; chroma share
  headroom: 0.8,                    // stops given back to display whites (all three channels near 1), so that they reach paper white; pastels are left alone
  // colour part (3D LUT)
  adj: { contrast: 0, shadows: 0, highlights: 0 },          // user sliders, -1..1
  sens: null,                       // 3x3, sRGB -> layer exposure, rows sum to 1
  tone: { c: 1.15, mid: 0.185, white: 0.93, dmax: 2.3, hs: 0.30, ss: 0.28, toe: -1.4, toeW: 0.20 },   // contrast at mid grey, output at mid grey and
                                    // at display white (linear), darkest density, softness of highlights / shadows (log10 units), toe of the negative (log10 exposure below mid grey)
  swap: null, protect: [35, 48, 95],   // second 3x3 matrix for false-colour looks; hues within protect[1] degrees of protect[0] (skin, red) keep `sens`
  gamma: [1, 1, 1],                 // relative contrast of the R, G, B layers (colour crossover)
  toeRGB: [0, 0, 0],                // toe offset per layer, log10 exposure
  dmin: [0.006, 0.008, 0.012],      // density of paper white
  cast: [0, 0, 0],                  // density offset at mid grey; + removes that colour
  couple: 0.25, dense: 5,           // interlayer effect (saturation made in density); how far it darkens (1 = no, 8 = like a slide)
  split: { sh: [0, 0, 0], hi: [0, 0, 0], pivot: 0.5, guard: 0.6 },   // density offsets, + removes that colour, in shadows / highlights;
                                    // guard = share of the tint that is kept away from skin hues
  keep: 0.6,                        // how much of the scene hue survives the per-channel curves (0 = raw film skew, reds go orange, skin goes yellow)
  pastel: 0.28,                     // share of their own chroma that pale colours other than skin get back (the paper alone turns a pale blue sky grey)
  hue: [], sat: 1,                  // rows [centre, half width, shift (deg), chroma, lightness] in OKLCh; overall chroma factor
  fade: { amount: 0.004, color: [1, 1, 1] },               // light added to black, linear
  silver: 0,                        // bleach bypass: share of the silver image left in the print
  bw: null,                         // { mix: [r, g, b], tone: [r, g, b] }, tone = density factors of the paper / toner
  strength: 1                       // 0 = original colours, 1 = full look; mixed after the LUT
};
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
export const lookParams = (look, over) => merge(merge(DEFAULTS, look || {}), over || {});

/** User sliders, all -1..1 with 0 = the look as designed. Returns a new parameter set. */
export function tune(look, s = {}) {
  const P = lookParams(look), k = v => v >= 0 ? 1 + v * 1.5 : 1 + v;       // 0 .. x1 .. x2.5
  P.ev += (s.exposure || 0) * 1.5; P.temp += (s.warmth || 0) * 0.5; P.tint += (s.tint || 0) * 0.4;
  P.adj = { contrast: s.contrast || 0, shadows: s.shadows || 0, highlights: s.highlights || 0 };
  P.sat *= 1 + (s.saturation || 0) * ((s.saturation || 0) < 0 ? 1 : 0.2); if (s.saturation > 0) P.couple += s.saturation * 0.15;
  P.fade = { ...P.fade, amount: Math.max(0, P.fade.amount + (s.fade || 0) * (s.fade > 0 ? 0.05 : P.fade.amount)) };
  P.grain = { ...P.grain, amount: P.grain.amount * k(s.grain || 0) }; P.halation = { ...P.halation, amount: Math.max(P.halation.amount, s.halation > 0 ? 0.1 : 0) * k(s.halation || 0) };
  P.bloom = { ...P.bloom, amount: Math.max(0, P.bloom.amount + (s.bloom || 0) * (s.bloom > 0 ? 0.28 : P.bloom.amount)) }; P.vignette = Math.max(0, P.vignette + (s.vignette || 0) * (s.vignette > 0 ? 1.5 : P.vignette));
  if (s.strength !== undefined) { const t = clamp(s.strength, 0, 1); P.strength = t; P.grain.amount *= t; P.halation.amount *= t; P.bloom.amount *= t; P.vignette *= t; P.flash *= t; P.soft *= t; P.ev *= t; P.temp *= t; P.tint *= t; }
  return P;
}

// ------------------------------------------------------------------------------------------------ OKLab (Ottosson)
function toOklab(r, g, b, o) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  o[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s; o[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s; o[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
}
function fromOklab(L, a, b, o) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  o[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s; o[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s; o[2] = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
}

// ------------------------------------------------------------------------------------------------ the colour transform behind the LUT
export function makeTransform(look) {
  const P = lookParams(look), T = P.tone, I = [1, 0, 0, 0, 1, 0, 0, 0, 1], S0 = P.sens || I, S1 = P.swap, bw = P.bw, J = P.adj, lgt = [0.2126, 0.7152, 0.0722];
  const c0 = T.c * (1 + 0.35 * J.contrast), range = Math.max(0.3, T.dmax - Math.max(...P.dmin));
  // negative: slope 1 (x gamma) with a toe, zero at mid grey
  const neg = [0, 1, 2].map(c => { const t = T.toe + P.toeRGB[c], z = sp(-t, T.toeW), g = P.gamma[c]; return E => g * (sp(E - t, T.toeW) - z); });
  // print: D(x) = dmin + G [ sp(x, hs) - sp(x - range / G, ss) ], x = x0 - negative; G gives the wanted slope, x0 the wanted mid grey
  let G = 2, x0 = [0, 0, 0], scan = 1;
  const dens = (x, c) => P.dmin[c] + G * (sp(x, T.hs) - sp(x - range / G, T.ss)), goal = c => P.cast[c] - Math.log10(T.mid / scan);
  const solve = c => { let a = -3, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; dens(m, c) < goal(c) ? a = m : b = m; } return (a + b) / 2; };
  for (let k = 0; k < 3; k++) {                                       // three rounds: slope, mid grey, scanner white point
    let lo = 0.3, hi = 40; for (let i = 0; i < 24; i++) { G = Math.sqrt(lo * hi); const x = solve(1); (dens(x + 1e-3, 1) - dens(x - 1e-3, 1)) / 2e-3 < c0 ? lo = G : hi = G; }
    x0 = [0, 1, 2].map(solve); const w = Math.log10(2 ** (P.headroom + P.ev) / 0.18); let y = 0; for (let c = 0; c < 3; c++) y += lgt[c] * 10 ** -dens(x0[c] - neg[c](w), c); scan = T.white / y;
  }
  const hue = P.hue.map(q => [q[0] * Math.PI / 180, Math.LN2 / (1 - Math.cos(q[1] * Math.PI / 180)), q[2] * Math.PI / 180, q[3], q[4]]);      // weight 0.5 at +- half width
  const a = P.dense, q = 1 + P.couple, F = P.fade.amount, Fc = P.fade.color, lab = [0, 0, 0], lab0 = [0, 0, 0], D = [0, 0, 0], out = [0, 0, 0], KNEE = 0.80;
  const E = y => Math.log10(Math.max(y, 0) / 0.18 + 1e-4);
  return (r, g, b) => {
    // 1 the shadow / highlight sliders: an exposure change that depends on luminance
    if (J.shadows || J.highlights) { const e = Math.log2((lgt[0] * r + lgt[1] * g + lgt[2] * b) / 0.18 + 1e-3), k = 2 ** (J.shadows * Math.exp(-(((e + 2.6) / 1.6) ** 2)) + 0.8 * J.highlights * smooth(0, 2, e)); r *= k; g *= k; b *= k; }
    // 2 layer exposures, 3 negative
    let nr, ng, nb, C0 = 0, H0 = 0;
    if (!bw) { toOklab(r, g, b, lab0); C0 = Math.hypot(lab0[1], lab0[2]); H0 = Math.atan2(lab0[2], lab0[1]); }
    if (bw) { const e = E(bw.mix[0] * r + bw.mix[1] * g + bw.mix[2] * b); nr = ng = nb = neg[1](e); }
    else {
      let S = S0;
      if (S1) { let d = Math.abs(H0 * 180 / Math.PI - P.protect[0]); if (d > 180) d = 360 - d; const w = smooth(P.protect[1], P.protect[2], d) * smooth(0.015, 0.055, C0); S = S0.map((v, i) => mix(v, S1[i], w)); }
      nr = neg[0](E(S[0] * r + S[1] * g + S[2] * b)); ng = neg[1](E(S[3] * r + S[4] * g + S[5] * b)); nb = neg[2](E(S[6] * r + S[7] * g + S[8] * b));
    }
    // 4 dye coupling: spread the layers around their soft maximum, so that saturation adds density instead of light
    const top = Math.max(nr, ng, nb), piv = top + Math.log((Math.exp(a * (nr - top)) + Math.exp(a * (ng - top)) + Math.exp(a * (nb - top))) / 3) / a;
    // 5 print
    D[0] = dens(x0[0] - piv - (nr - piv) * q, 0); D[1] = dens(x0[1] - piv - (ng - piv) * q, 1); D[2] = dens(x0[2] - piv - (nb - piv) * q, 2);
    if (P.silver > 0) { const m = 0.30 * D[0] + 0.55 * D[1] + 0.15 * D[2]; for (let c = 0; c < 3; c++) D[c] = mix(D[c], m, 0.75 * P.silver) + 0.18 * P.silver * Math.max(0, m - 0.35); }
    if (bw) for (let c = 0; c < 3; c++) D[c] *= bw.tone[c];
    // 6 split toning in density, luminance neutral
    const v = clamp(1 - (lgt[0] * D[0] + lgt[1] * D[1] + lgt[2] * D[2]) / 1.55, 0, 1), ws = 1 - smooth(0, P.split.pivot + 0.2, v), wh = smooth(P.split.pivot - 0.2, 1, v), skin = Math.exp(4.5 * (Math.cos(H0 - 0.87) - 1)), hold = 1 - P.split.guard * smooth(0.01, 0.04, C0) * skin;
    let m = 0; for (let c = 0; c < 3; c++) { out[c] = hold * (ws * P.split.sh[c] + wh * P.split.hi[c]); m += lgt[c] * out[c]; }
    for (let c = 0; c < 3; c++) out[c] = scan * 10 ** (m - D[c] - out[c]);
    // 7 hue: undo part of the skew of the per-channel curves, then the trims of this look
    if (!bw) {
      toOklab(out[0], out[1], out[2], lab);
      const pale = P.pastel * (1 - skin) * smooth(0.55, 0.85, lab[0]) * (1 - smooth(0.06, 0.14, C0)); lab[1] += pale * lab0[1]; lab[2] += pale * lab0[2];
      let C = Math.hypot(lab[1], lab[2]), H = Math.atan2(lab[2], lab[1]), L = lab[0], dh = 0, dc = 0, dl = 0; const w0 = smooth(0.005, 0.05, C);
      H += P.keep * w0 * smooth(0.005, 0.04, C0) * Math.atan2(lab[1] * lab0[2] - lab[2] * lab0[1], lab[1] * lab0[1] + lab[2] * lab0[2]);
      for (const t of hue) { const w = w0 * Math.exp(t[1] * (Math.cos(H - t[0]) - 1)); dh += w * t[2]; dc += w * t[3]; dl += w * t[4]; }
      H += dh; C *= Math.max(0, 1 + dc) * P.sat; L = Math.max(0, L * (1 + dl)); fromOklab(L, C * Math.cos(H), C * Math.sin(H), out);
    }
    // 8 fade (flare, base fog), soft return into the gamut towards the grey of equal luminance, sRGB
    for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - F) + F * Fc[c];
    const Y = clamp(lgt[0] * out[0] + lgt[1] * out[1] + lgt[2] * out[2], 1e-5, 1); let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, out[c] > Y ? (out[c] - Y) / (1.0001 - Y) : (Y - out[c]) / Y);
    if (d > KNEE) { const t = (KNEE + (1 - KNEE) * (1 - Math.exp(-(d - KNEE) / (1 - KNEE)))) / d; for (let c = 0; c < 3; c++) out[c] = Y + (out[c] - Y) * t; }
    for (let c = 0; c < 3; c++) out[c] = srgbEncode(clamp(out[c], 0, 1));
    return out;
  };
}

/** 3D LUT as RGB triplets, red fastest: index = 3 * (r + size * (g + size * b)). Axis = lutShape(linear), values = sRGB-encoded 0..1. */
export function makeLut(params, size = 33) {
  const f = makeTransform(params), L = new Float32Array(size ** 3 * 3), ax = Array.from({ length: size }, (_, i) => lutUnshape(i / (size - 1)));
  let p = 0;
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) { const o = f(ax[r], ax[g], ax[b]); L[p++] = o[0]; L[p++] = o[1]; L[p++] = o[2]; }
  return L;
}
/** Tetrahedral lookup: greys stay on the grey diagonal, less banding than trilinear. */
export function sampleLut(L, n, r, g, b, o) {
  const s = n - 1; r = lutShape(r) * s; g = lutShape(g) * s; b = lutShape(b) * s;
  const i = Math.min(r | 0, s - 1), j = Math.min(g | 0, s - 1), k = Math.min(b | 0, s - 1), x = r - i, y = g - j, z = b - k;
  const X = 3, Y = 3 * n, Z = 3 * n * n, p0 = i * X + j * Y + k * Z, p3 = p0 + X + Y + Z;
  let p1, p2, a, c, d;                                              // a >= c >= d are x, y, z in order
  if (x >= y) { if (y >= z) { p1 = X; p2 = X + Y; a = x; c = y; d = z; } else if (x >= z) { p1 = X; p2 = X + Z; a = x; c = z; d = y; } else { p1 = Z; p2 = X + Z; a = z; c = x; d = y; } }
  else { if (z >= y) { p1 = Z; p2 = Y + Z; a = z; c = y; d = x; } else if (z >= x) { p1 = Y; p2 = Y + Z; a = y; c = z; d = x; } else { p1 = Y; p2 = X + Y; a = y; c = x; d = z; } }
  for (let q = 0; q < 3; q++) o[q] = (1 - a) * L[p0 + q] + (a - c) * L[p0 + p1 + q] + (c - d) * L[p0 + p2 + q] + d * L[p3 + q];
  return o;
}

// ------------------------------------------------------------------------------------------------ spatial part (CPU version of the shader passes)
function transpose(s, w, h) { const d = new Float32Array(s.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[x * h + y] = s[y * w + x]; return d; }
function gaussRows(s, w, h, sigma, wrap) {
  const R = Math.max(1, Math.ceil(sigma * 3.2)), K = new Float32Array(2 * R + 1), d = new Float32Array(s.length), row = new Float32Array(w + 2 * R); let t = 0;
  for (let i = -R; i <= R; i++) t += K[i + R] = Math.exp(-i * i / (2 * sigma * sigma)); for (let i = 0; i <= 2 * R; i++) K[i] /= t;
  for (let y = 0; y < h; y++) { for (let i = -R; i < w + R; i++) row[i + R] = s[y * w + (wrap ? (i + 64 * w) % w : clamp(i, 0, w - 1))]; for (let x = 0; x < w; x++) { let v = 0; for (let i = 0; i <= 2 * R; i++) v += K[i] * row[x + i]; d[y * w + x] = v; } }
  return d;
}
const gauss = (s, w, h, sigma, wrap) => sigma < 0.15 ? s.slice() : transpose(gaussRows(transpose(gaussRows(s, w, h, sigma, wrap), w, h), h, w, sigma, wrap), h, w);
function shrink(s, w, h, f) { const W = Math.ceil(w / f), H = Math.ceil(h / f), d = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0, n = 0; for (let j = y * f; j < Math.min(h, (y + 1) * f); j++) for (let i = x * f; i < Math.min(w, (x + 1) * f); i++) { v += s[j * w + i]; n++; } d[y * W + x] = v / n; } return { d, W, H }; }
function grow(d, W, H, w, h, f) { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) { const v = clamp((y + 0.5) / f - 0.5, 0, H - 1), j = Math.min(v | 0, H - 1), J = Math.min(j + 1, H - 1), t = v - j; for (let x = 0; x < w; x++) { const u = clamp((x + 0.5) / f - 0.5, 0, W - 1), i = Math.min(u | 0, W - 1), I = Math.min(i + 1, W - 1), q = u - i; o[y * w + x] = (d[j * W + i] * (1 - q) + d[j * W + I] * q) * (1 - t) + (d[J * W + i] * (1 - q) + d[J * W + I] * q) * t; } } return o; }
function blur(s, w, h, sigma) { const f = sigma > 6 ? 2 ** Math.floor(Math.log2(sigma / 3)) : 1; if (f === 1) return gauss(s, w, h, sigma); const q = shrink(s, w, h, f); return grow(gauss(q.d, q.W, q.H, Math.sqrt(sigma * sigma / (f * f) - 0.25)), q.W, q.H, w, h, f); }   // wide blurs on a smaller copy
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Tileable grain, N x N x 4 (R, G, B layers + one common layer), zero mean, unit variance, sigma in output pixels. Store as RGBA8: 128 + 31.75 * n. */
export function makeGrainTile(N = 512, sigma = 0.7, clump = 0.12, seed = 1) {
  const R = rng(seed), n = N * N, out = new Float32Array(n * 4);
  const unit = a => { let m = 0, v = 0; for (const x of a) m += x; m /= n; for (const x of a) v += (x - m) ** 2; v = 1 / Math.sqrt(v / n); for (let i = 0; i < n; i++) a[i] = (a[i] - m) * v; return a; };
  for (let c = 0; c < 4; c++) {
    const w = new Float32Array(n); for (let i = 0; i < n; i += 2) { const r = Math.sqrt(-2 * Math.log(1 - R())), a = 6.283185307 * R(); w[i] = r * Math.cos(a); w[i + 1] = r * Math.sin(a); }
    const f = unit(gauss(w, N, N, sigma, true)), k = unit(gauss(w, N, N, sigma * 2.2, true)), l = unit(gauss(w, N, N, sigma * 7, true)), t = new Float32Array(n);
    for (let i = 0; i < n; i++) t[i] = (1 - clump) * f[i] + clump * k[i] - 0.10 * l[i];                    // fine grain + a few clumps - blotches
    unit(t); for (let i = 0; i < n; i++) out[4 * i + c] = t[i];
  }
  return out;
}
/** Grain strength at another output width: grain finer than a pixel is averaged away. U = short side / 1080. */
export const grainAmp = (size, U) => Math.sqrt((1 + 0.0796 / (size * size)) / (1 + 0.0796 / (size * size * U * U)));
/** Where frame i reads the grain tile. Fixed per viewpoint: every viewpoint has its own grain and the loop repeats exactly. */
export function grainOffset(i) { const R = rng(55441 + i * 104729 | 0); return [(R() * 512) | 0, (R() * 512) | 0]; }
const tiles = new Map(), cachedTile = (s, c) => { const k = s.toFixed(3) + '/' + c; if (!tiles.has(k)) tiles.set(k, makeGrainTile(512, s, c, 11)); return tiles.get(k); };
export function wbGain(temp, tint) {                                 // luminance-preserving gains
  const g = [2 ** (temp / 2 + tint / 6), 2 ** (-tint / 3), 2 ** (-temp / 2 + tint / 6)], y = 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2];
  return g.map(v => v / y);
}

/** The non-spatial part in front of the LUT: linear display rgb -> LUT input. Writes into o. */
export function expose(look) {
  const P = lookParams(look), wb = wbGain(P.temp, P.tint), ev = 2 ** P.ev;
  return (r, g, b, o = [0, 0, 0]) => { const k = ev * 2 ** (P.headroom * smooth(0.55, 1, Math.min(r, g, b))); o[0] = r * k * wb[0]; o[1] = g * k * wb[1]; o[2] = b * k * wb[2]; return o; };
}
/** Whole colour path for one 8-bit sRGB colour (UI swatches, tests). */
export function lookColor(look) { const e = expose(look), f = makeTransform(look); return (r, g, b) => f(...e(srgbDecode(r / 255), srgbDecode(g / 255), srgbDecode(b / 255))).map(v => v * 255); }

/** Full look on 8-bit sRGB pixels (RGB or RGBA in, RGB out). opts: { over, frame, lut, lutSize, tile, spatial: false, dither: false } */
export function applyLook(px, w, h, look, opts = {}) {
  const P = lookParams(look, opts.over), n = w * h, ch = px.length / n, W = Math.min(w, h), U = W / 1080, on = opts.spatial !== false, dec = Float32Array.from({ length: 256 }, (_, i) => srgbDecode(i / 255));
  let X = [0, 1, 2].map(c => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = dec[px[i * ch + c]]; return a; });
  const org = X;
  if (on && P.sharpen > 0) X = X.map(a => { const b = gauss(a, w, h, 1.1 * U); return a.map((v, i) => Math.max(0, v + clamp(P.sharpen * (v - b[i]), -0.35 * v, 0.35 * v + 0.02))); });
  else X = X.map(a => gauss(a, w, h, on ? P.soft * U : 0));
  const pre = expose(P), t3 = [0, 0, 0], vA = 2 ** (P.vignette / 2) - 1, d2 = (w * w + h * h) / 4;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const r2 = ((x - w / 2 + 0.5) ** 2 + (y - h / 2 + 0.5) ** 2) / d2, g = on ? 1 / (1 + vA * r2) ** 2 * (P.flash ? 2 ** (P.flash * (Math.exp(-r2 / 0.35) - 0.45)) : 1) : 1;
    pre(X[0][i], X[1][i], X[2][i], t3); for (let c = 0; c < 3; c++) X[c][i] = t3[c] * g;
  }
  const H = P.halation, B = P.bloom;
  if (on && (H.amount > 0 || B.amount > 0)) {
    const T = H.threshold, f = Math.max(1, Math.round(W / 270)), hi = new Float32Array(n), own = new Float32Array(n); for (let i = 0; i < n; i++) { const v = Math.max(X[0][i], X[1][i], X[2][i]); hi[i] = smooth(T, T + 0.75, v); own[i] = smooth(0.6 * T, T + 0.4, v); }
    const q = shrink(hi, w, h, f), wide = blur(q.d, q.W, q.H, 0.045 * W / f), bl = (a, s) => blur(a, q.W, q.H, Math.max(0.3, s * W / f)), lone = m => 0.5 + 5.5 * (1 - Math.min(1, m)) ** 4;      // a small lamp counts for up to twelve times more than a white sky
    const lamp = X.map((x, c) => x.map((v, i) => { v = Math.min(v, 3, c ? 1.5 * X[0][i] : 3); return v * smooth(T, T + 0.75, v); }));                    // what comes back from the base has lost its blue and most of its green: a cyan lamp has no halo
    X = X.map((x, c) => {
      const src = shrink(lamp[c], w, h, f).d.map((v, i) => v * lone(wide[i])), red = new Float32Array(src.length), veil = new Float32Array(src.length), r = H.radius, s = B.radius, k0 = H.amount * H.color[c];
      if (k0 > 0) [[0.35, 0.45], [0.40, 1], [0.25, 2]].forEach(([k, m]) => bl(src, m * r).forEach((v, i) => { red[i] += k0 * k * v; }));
      if (B.amount > 0) { const all = shrink(x, w, h, f).d.map((v, i) => v + 0.6 * src[i]); [[0.45, 1], [0.33, 3], [0.22, 8]].forEach(([k, m]) => bl(all, m * s).forEach((v, i) => { veil[i] += B.amount * k * v; })); }
      const a = grow(red, q.W, q.H, w, h, f), b = grow(veil, q.W, q.H, w, h, f); return x.map((v, i) => v * (1 - B.amount) + b[i] + a[i] * (1 - own[i]));      // film is balanced on evenly lit fields, so what is bright itself keeps its colour: only the surroundings of a light go red
    });
  }
  const size = opts.lutSize || 33, L = opts.lut || makeLut(P, size), out = new Uint8Array(n * 3), o = [0, 0, 0], K = P.grain, R = rng(opts.frame || 0), [ox, oy] = grainOffset(opts.frame || 0);
  const tile = on && K.amount > 0 ? (opts.tile || cachedTile(Math.max(0.35, K.size * U), K.clump)) : null, q = P.bw ? 0 : K.color, amp = K.amount * grainAmp(K.size, U), ka = amp * Math.sqrt(1 - q), kc = amp * Math.sqrt(q);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let r = X[0][i], g = X[1][i], b = X[2][i];
    if (tile) {
      const t = 4 * (((y + oy) & 511) * 512 + ((x + ox) & 511)), a = tile[t + 3] * ka;
      if (K.digital) { const z = v => Math.sqrt(0.0002 + 0.012 * v); r = Math.max(0, r + z(r) * (a + kc * tile[t])); g = Math.max(0, g + z(g) * (a + kc * tile[t + 1])); b = Math.max(0, b + 1.5 * z(b) * (a + kc * tile[t + 2])); }   // read + shot noise, linear
      else { r *= 2 ** (a + kc * tile[t]); g *= 2 ** (a + kc * tile[t + 1]); b *= 2 ** (a + kc * tile[t + 2]); }                                                                                                            // grain in log exposure
    }
    sampleLut(L, size, r, g, b, o); if (P.strength < 1) for (let c = 0; c < 3; c++) o[c] = mix(srgbEncode(org[c][i]), o[c], P.strength); const dz = opts.dither === false ? 0 : (R() + R() - 1) * 0.5;      // triangular dither
    for (let c = 0; c < 3; c++) out[3 * i + c] = clamp(Math.round(o[c] * 255 + dz), 0, 255);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ looks
// S: rounded least-squares fits of published layer sensitivities to linear sRGB (see film-look.md). All other numbers are our own tuning.
const S = {
  gold:  [0.75, 0.08, 0.17, 0.04, 0.83, 0.13, 0.03, 0.07, 0.90], ultra: [0.77, 0.09, 0.14, 0.04, 0.88, 0.08, 0.04, 0.06, 0.90],
  portra:[0.76, 0.12, 0.12, 0.05, 0.81, 0.14, 0.04, 0.06, 0.90], pro:   [0.74, 0.21, 0.05, 0.03, 0.91, 0.06, 0.03, 0.07, 0.90],
  super: [0.76, 0.16, 0.08, 0.08, 0.90, 0.02, 0.02, 0.10, 0.88], cine:  [0.76, 0.11, 0.13, 0.05, 0.88, 0.07, 0.04, 0.07, 0.89],
  vivid: [0.79, 0.06, 0.15, 0.08, 0.89, 0.03, 0.05, 0.03, 0.92], chrome:[0.80, 0.07, 0.13, 0.06, 0.90, 0.04, 0.05, 0.03, 0.92],
  inst:  [0.80, 0.08, 0.12, 0.09, 0.90, 0.01, 0.02, 0.11, 0.87]
};
// HUE rows: [centre, half width, shift in degrees, chroma, lightness] in OKLCh, fitted to our own target table for skin tones and chart colours.
const HUE = {
  gold200: [[24, 24, 1, -0.11, 0.002], [60, 26, 0, 0.11, 0.029], [102, 24, -2, 0.05, 0.015], [140, 28, -10, -0.2, 0.009], [212, 34, -7, -0.1, -0.002], [266, 30, -16, -0.13, -0.01], [336, 36, 8, -0.04, -0.004]],
  ultra400: [[24, 24, 3, -0.1, -0.005], [60, 26, -3, -0.06, 0.028], [102, 24, -1, 0.05, 0.012], [140, 28, 3, -0.11, -0.005], [212, 34, -2, 0.05, 0.001], [266, 30, 0, -0.1, -0.015], [336, 36, 3, -0.04, -0.006]],
  portra400: [[24, 24, 3, -0.02, 0.008], [60, 26, -2, 0.27, 0.033], [102, 24, 1, -0.01, 0.014], [140, 28, 4, -0.19, 0.017], [212, 34, -6, -0.02, 0], [266, 30, -7, -0.06, -0.012], [336, 36, 4, 0.07, -0.005]],
  mint400: [[24, 24, 3, 0, 0.013], [60, 26, -15, 0.31, 0.038], [102, 24, -2, -0.14, 0.016], [140, 28, 20, -0.11, 0.015], [212, 34, -11, 0.06, 0.004], [266, 30, -10, -0.11, 0], [336, 36, 1, 0.06, 0.009]],
  green400: [[24, 24, 2, 0.08, -0.001], [60, 26, -3, -0.05, 0.011], [102, 24, 0, -0.01, 0.004], [140, 28, 12, -0.13, -0.006], [212, 34, -17, 0, 0.006], [266, 30, -4, -0.19, 0], [336, 36, -2, -0.03, -0.001]],
  night800: [[24, 24, 6, 0.11, 0.008], [60, 26, -3, 0.35, 0.026], [102, 24, -6, 0.01, 0.01], [140, 28, 8, -0.09, 0.004], [212, 34, -13, 0.08, 0.001], [266, 30, -6, -0.04, -0.011], [336, 36, 3, -0.01, -0.001]],
  vivid50: [[24, 24, 2, -0.08, -0.012], [60, 26, -7, -0.21, 0.035], [102, 24, 2, 0.02, 0.01], [140, 28, 2, 0.01, -0.008], [212, 34, 4, 0.02, 0.01], [266, 30, 1, -0.14, -0.018], [336, 36, 0, -0.04, -0.013]],
  cool100: [[24, 24, 1, -0.04, -0.003], [60, 26, -8, 0.01, 0.024], [102, 24, -6, 0, 0.01], [140, 28, 8, -0.25, 0], [212, 34, -9, 0.03, 0.003], [266, 30, -2, -0.13, -0.016], [336, 36, -1, -0.09, -0.009]],
  flash800: [[24, 24, 4, -0.02, -0.008], [60, 26, -5, -0.02, 0.014], [102, 24, -1, -0.01, 0.005], [140, 28, 7, -0.23, -0.006], [212, 34, -12, -0.03, 0.003], [266, 30, -9, -0.27, -0.002], [336, 36, 2, -0.09, -0.002]],
  expired: [[24, 24, 4, -0.06, 0.002], [60, 26, -2, 0.25, 0.018], [102, 24, 1, 0.01, 0.014], [140, 28, -4, -0.19, 0.013], [212, 34, -3, -0.03, -0.003], [266, 30, -1, -0.09, -0.015], [336, 36, 3, 0.06, -0.007]],
  instant: [[24, 24, 5, 0.02, -0.003], [60, 26, -3, 0.14, 0.014], [102, 24, -2, 0.01, 0.006], [140, 28, 3, -0.25, 0.006], [212, 34, -9, -0.04, 0.004], [266, 30, -17, -0.22, -0.002], [336, 36, 6, -0.02, -0.004]],
  silver: [[24, 24, 3, 0.11, 0.019], [60, 26, -5, 0.06, 0.037], [102, 24, -3, -0.14, 0.036], [140, 28, 4, -0.14, 0.039], [212, 34, -2, -0.03, 0.011], [266, 30, -7, 0.02, -0.005], [336, 36, 3, 0, 0.007]],
  ccd2004: [[24, 24, 0, -0.12, 0.005], [60, 26, -10, -0.07, -0.01], [102, 24, 2, 0.02, -0.013], [140, 28, -2, -0.13, -0.004], [212, 34, -16, 0, -0.002], [266, 30, -4, -0.17, -0.011], [336, 36, -3, -0.14, -0.017]]
};
export const LOOKS = [
  { id: 'gold200', name: '午後金 200', ref: 'Kodak Gold 200', ev: 0.10, temp: 0.20, sens: S.gold, hue: HUE.gold200,
    tone: { c: 1.12, mid: 0.198, white: 0.92, dmax: 2.40, hs: 0.31, ss: 0.30, toe: -1.35, toeW: 0.21 }, gamma: [0.98, 1, 1.03], toeRGB: [-0.03, 0, 0.04], dmin: [0.004, 0.008, 0.026],
    couple: 0.36, dense: 4, pastel: 0.34, split: { sh: [-0.028, 0, 0.050], hi: [-0.014, 0, 0.036] }, fade: { amount: 0.0035, color: [1.4, 1, 0.6] }, grain: { amount: 0.10 }, halation: { amount: 0.14 } },
  { id: 'ultra400', name: '假日豔 400', ref: 'Kodak UltraMax 400', temp: 0.04, sens: S.ultra, hue: HUE.ultra400,
    tone: { c: 1.36, mid: 0.188, white: 0.94, dmax: 2.55, hs: 0.27, ss: 0.28, toe: -1.4 }, couple: 0.58, dense: 5, pastel: 0.50, split: { sh: [0.012, 0.010, -0.030], hi: [-0.012, 0, 0.012] }, fade: { amount: 0.003 }, grain: { amount: 0.125, size: 0.75 }, halation: { amount: 0.14 } },
  { id: 'portra400', name: '柔膚 400', ref: 'Kodak Portra 400', ev: 0.22, temp: 0.06, sens: S.portra, hue: HUE.portra400,
    tone: { c: 0.98, mid: 0.205, white: 0.94, dmax: 2.25, hs: 0.31, ss: 0.34, toe: -1.4, toeW: 0.18 }, dmin: [0.003, 0.006, 0.013], couple: 0.18, dense: 3, pastel: 0.32,
    split: { sh: [-0.006, 0, 0.008], hi: [-0.008, 0, 0.008] }, fade: { amount: 0.003, color: [1.1, 1, 0.95] }, grain: { amount: 0.095, size: 0.65 }, halation: { amount: 0.08 } },
  { id: 'mint400', name: '薄荷空氣 400', ref: 'Fujicolor Pro 400H overexposed by two stops', ev: 0.50, temp: -0.06, tint: -0.06, sens: S.pro, hue: HUE.mint400,
    tone: { c: 0.94, mid: 0.220, white: 0.97, dmax: 2.10, hs: 0.31, ss: 0.36, toe: -1.15, toeW: 0.18 }, dmin: [0.006, 0.002, 0.004], couple: 0.08, dense: 2, pastel: 0.24,
    split: { sh: [0.045, -0.015, -0.015], hi: [0.004, 0, -0.002] }, fade: { amount: 0.010, color: [0.7, 1.1, 1.05] }, grain: { amount: 0.08, size: 0.65 }, halation: { amount: 0.05 }, bloom: { amount: 0.07, radius: 0.012 } },
  { id: 'green400', name: '青影 400', ref: 'Fujicolor Superia X-TRA 400', temp: -0.05, sens: S.super, hue: HUE.green400,
    tone: { c: 1.27, mid: 0.183, white: 0.93, dmax: 2.30, hs: 0.29, ss: 0.28, toe: -1.4, toeW: 0.24 }, gamma: [1.04, 0.99, 1], toeRGB: [0.08, -0.03, 0], couple: 0.42, dense: 5, pastel: 0.08,
    split: { sh: [0.095, -0.036, -0.012], hi: [0.012, -0.003, 0.001], pivot: 0.40 }, fade: { amount: 0.006, color: [0.4, 1.2, 1.1] }, grain: { amount: 0.12, size: 0.75 }, halation: { amount: 0.12 } },
  { id: 'night800', name: '夜燈 800', ref: 'CineStill 800T', temp: -0.32, tint: -0.02, sens: S.cine, hue: HUE.night800,
    tone: { c: 1.12, mid: 0.187, white: 0.92, dmax: 2.30, hs: 0.36, ss: 0.30, toe: -1.45, toeW: 0.25 }, couple: 0.28, dense: 4, pastel: 0.10, split: { sh: [0.060, 0, -0.045], hi: [-0.022, 0, 0.026] }, fade: { amount: 0.006, color: [0.5, 1, 1.4] },
    halation: { amount: 1.30, radius: 0.015, threshold: 0.64, color: [1, 0.22, 0.03] }, bloom: { amount: 0.06, radius: 0.012 }, grain: { amount: 0.16, size: 0.85 } },
  { id: 'vivid50', name: '濃彩 50', ref: 'Fujichrome Velvia 50', sens: S.vivid, hue: HUE.vivid50, keep: 0.85,
    tone: { c: 1.64, mid: 0.170, white: 0.96, dmax: 3.3, hs: 0.25, ss: 0.30, toe: -9 }, dmin: [0.003, 0.003, 0.004], couple: 0.72, dense: 8, pastel: 0.60, headroom: 0.6, split: { sh: [-0.012, 0.014, -0.012] },
    fade: { amount: 0.0005 }, soft: 0.3, grain: { amount: 0.045, size: 0.55, clump: 0.1 }, halation: { amount: 0.05 }, bloom: { amount: 0.02 } },
  { id: 'cool100', name: '清冽 100', ref: 'Kodak Ektachrome E100', temp: -0.19, sens: S.chrome, hue: HUE.cool100, keep: 0.75,
    tone: { c: 1.38, mid: 0.196, white: 0.98, dmax: 3.1, hs: 0.24, ss: 0.30, toe: -9 }, dmin: [0.006, 0.003, 0.001], couple: 0.32, dense: 4, pastel: 0.40, headroom: 0.7, split: { sh: [0.028, 0, -0.030], hi: [0.008, 0, -0.012] },
    fade: { amount: 0.0005 }, soft: 0.3, grain: { amount: 0.045, size: 0.55, clump: 0.1 }, halation: { amount: 0.04 }, bloom: { amount: 0.02 } },
  { id: 'flash800', name: '拋棄式閃光', ref: 'single-use flash camera with ISO 800 consumer film', ev: 0.12, temp: 0.08, sens: S.super, hue: HUE.flash800, soft: 1.0, vignette: 1.0, flash: 0.8,
    tone: { c: 1.40, mid: 0.195, white: 0.94, dmax: 2.35, hs: 0.25, ss: 0.30, toe: -1.2, toeW: 0.22 }, toeRGB: [0.06, -0.02, 0], dmin: [0.004, 0.008, 0.020], couple: 0.42, dense: 4, pastel: 0.36,
    split: { sh: [0.080, -0.024, -0.022], hi: [-0.018, 0, 0.042], pivot: 0.42 }, fade: { amount: 0.007, color: [0.5, 1.12, 1.05] }, grain: { amount: 0.15, size: 0.9 }, halation: { amount: 0.22 }, bloom: { amount: 0.06 } },
  { id: 'expired', name: '過期底片', ref: 'colour negative ten years past its date', ev: 0.1, sens: S.gold, hue: HUE.expired, soft: 0.7, vignette: 0.6,
    tone: { c: 0.97, mid: 0.210, white: 0.86, dmax: 1.90, hs: 0.33, ss: 0.36, toe: -1.1, toeW: 0.28 }, dmin: [0.004, 0.012, 0.050], couple: 0.12, dense: 3, pastel: 0.28,
    split: { sh: [-0.050, 0.030, -0.010], hi: [-0.006, 0.004, 0.030] }, fade: { amount: 0.018, color: [1.35, 0.82, 1.0] }, grain: { amount: 0.20, size: 0.95, clump: 0.2, color: 0.45 }, halation: { amount: 0.10 } },
  { id: 'instant', name: '白框快照', ref: 'Polaroid 600 / Fujifilm Instax Mini', ev: 0.22, temp: 0.03, sens: S.inst, hue: HUE.instant, soft: 1.3, vignette: 0.6,
    tone: { c: 1.10, mid: 0.202, white: 0.88, dmax: 1.85, hs: 0.28, ss: 0.40, toe: -9 }, dmin: [0.008, 0.006, 0.036], couple: 0.18, dense: 3, pastel: 0.34,
    split: { sh: [0.080, -0.010, -0.035], hi: [-0.008, 0, 0.034] }, fade: { amount: 0.015, color: [0.55, 1, 1.25] }, grain: { amount: 0.055, size: 1.3, clump: 0.3 }, halation: { amount: 0.05 }, bloom: { amount: 0.09, radius: 0.012 } },
  { id: 'street400', name: '街頭黑白 400', ref: 'Kodak Tri-X 400', ev: 0.05, bw: { mix: [0.44, 0.42, 0.14], tone: [0.99, 1, 1.015] },
    tone: { c: 1.42, mid: 0.205, white: 0.95, dmax: 2.40, hs: 0.29, ss: 0.26, toe: -1.35, toeW: 0.25 }, fade: { amount: 0.003 }, grain: { amount: 0.15, size: 0.82, clump: 0.15 }, halation: { amount: 0.08, color: [1, 1, 1] } },
  { id: 'push3200', name: '粗粒黑白 3200', ref: 'Kodak T-Max P3200 / Ilford Delta 3200, pushed', soft: 0.7, vignette: 0.6, bw: { mix: [0.42, 0.42, 0.16], tone: [1, 1, 1] },
    tone: { c: 1.78, mid: 0.195, white: 0.96, dmax: 2.40, hs: 0.26, ss: 0.24, toe: -1.1, toeW: 0.25 }, fade: { amount: 0.003 }, grain: { amount: 0.21, size: 1.02, clump: 0.2 }, halation: { amount: 0.16, color: [1, 1, 1] }, bloom: { amount: 0.05 } },
  { id: 'silver', name: '留銀', ref: 'bleach bypass print', sens: S.cine, hue: HUE.silver, silver: 0.62,
    tone: { c: 1.34, mid: 0.186, white: 0.94, dmax: 2.6, hs: 0.27, ss: 0.26, toe: -1.4 }, couple: 0.12, dense: 5, pastel: 0.10, split: { sh: [0.018, -0.004, -0.010], hi: [0, 0, 0.005] }, fade: { amount: 0.002 }, grain: { amount: 0.14, size: 0.8, color: 0.15 }, halation: { amount: 0.08 } },
  { id: 'purple', name: '紫霧 400', ref: 'LomoChrome Purple', sens: S.portra, swap: [0.52, 0.48, 0, 0.24, 0.14, 0.62, 0, 0.86, 0.14], keep: 0, hue: [[50, 30, -4, 0.10, 0.01], [310, 40, 6, 0.10, 0]],
    tone: { c: 1.14, mid: 0.190, white: 0.94, dmax: 2.2, hs: 0.31, ss: 0.30, toe: -1.3 }, couple: 0.34, dense: 3, pastel: 0, split: { sh: [-0.010, 0.020, -0.020], hi: [0, 0, 0.008] }, fade: { amount: 0.007, color: [1.1, 0.9, 1.15] }, grain: { amount: 0.13, size: 0.8 }, halation: { amount: 0.12 } },
  { id: 'ccd2004', name: '冷白 CCD', ref: 'compact digital camera of about 2004', temp: -0.15, tint: 0.06, hue: HUE.ccd2004, soft: 0, sharpen: 0.55, headroom: 0.2, vignette: 0.2,
    tone: { c: 1.42, mid: 0.212, white: 1.00, dmax: 2.6, hs: 0.11, ss: 0.22, toe: -9 }, dmin: [0, 0, 0], couple: 0.12, dense: 2, pastel: 0.15, fade: { amount: 0.001 }, halation: { amount: 0 }, bloom: { amount: 0.04, radius: 0.008 }, grain: { amount: 0.24, size: 0.45, clump: 0.1, color: 0.6, digital: 1 } }
];

// ------------------------------------------------------------------------------------------------ CLI
async function main(argv) {
  const { spawnSync } = await import('node:child_process');
  const ff = (bin, args, input) => { const r = spawnSync(bin, args, { input, maxBuffer: 2 ** 30 }); if (r.status !== 0) throw new Error(String(r.stderr || r.error)); return r.stdout; };
  const read = f => { const [w, h] = ff('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim().split(',').map(Number); return { w, h, d: new Uint8Array(ff('ffmpeg', ['-v', 'error', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])) }; };
  const raw = (d, w, h, out) => ff('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', ...out], Buffer.from(d.buffer, d.byteOffset, d.length));
  const write = (f, d, w, h, vf) => raw(d, w, h, [...(vf ? ['-vf', vf] : []), '-frames:v', '1', '-q:v', '2', ...(/\.jpe?g$/i.test(f) ? ['-pix_fmt', 'yuvj444p'] : []), f]);
  const scale = (m, w, h, fl = 'area') => ({ w, h, d: new Uint8Array(raw(m.d, m.w, m.h, ['-vf', `scale=${w}:${h}:flags=${fl}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])) });
  const opt = {}, over = {}, files = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--set') { const [k, v] = argv[++i].split('='), ks = k.split('.'); let o = over; ks.slice(0, -1).forEach(q => { o = o[q] = o[q] || {}; }); o[ks.at(-1)] = JSON.parse(v); } else if (a === '--list') opt.list = 1; else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i]; else files.push(a); }
  if (opt.ev !== undefined) over.ev = +opt.ev;
  if (opt.list) { for (const l of LOOKS) console.log(l.id.padEnd(12), l.name, ' <-', l.ref); return; }
  const find = id => { const l = LOOKS.find(q => q.id === id); if (!l) throw new Error('unknown look ' + id); return l; };
  if (opt.sheet) {                                                   // every image is rendered at --work px (short side) and then reduced, so grain and halation look as they would on a phone
    const cw = +(opt.cell || 300), wk = +(opt.work || 0), ids = opt.look ? opt.look.split(',') : LOOKS.map(l => l.id), H = 26, cells = [null, ...ids.map(find)], cols = +(opt.cols || 6), bl = Math.ceil(cells.length / cols), txt = [];
    const imgs = files.map(read).map(m => { const s = wk ? wk / Math.min(m.w, m.h) : cw / m.w; return s === 1 ? m : scale(m, Math.round(m.w * s), Math.round(m.h * s), s > 1 ? 'lanczos' : 'area'); }), rows = imgs.map(m => Math.round(cw * m.h / m.w)), block = rows.reduce((a, b) => a + b, 0) + H, Wt = cols * cw, B = new Uint8Array(Wt * block * bl * 3).fill(18);
    cells.forEach((l, c) => { let y0 = Math.floor(c / cols) * block; const x0 = (c % cols) * cw; txt.push([x0 + 6, y0 + 3, l ? `${l.name}  ${l.id}` : '原圖  original']); y0 += H;
      const lut = l && makeLut(lookParams(l, over)); imgs.forEach((m, i) => { let d = l ? { w: m.w, h: m.h, d: applyLook(m.d, m.w, m.h, l, { over, lut, spatial: !opt.flat }) } : m; if (d.w !== cw) d = scale(d, cw, rows[i]); for (let y = 0; y < rows[i]; y++) B.set(d.d.subarray(y * cw * 3, (y + 1) * cw * 3), ((y0 + y) * Wt + x0) * 3); y0 += rows[i]; }); });
    write(opt.sheet, B, Wt, block * bl, txt.map(([x, y, t]) => `drawtext=fontfile=${opt.font || '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'}:text='${t}':x=${x}:y=${y}:fontsize=15:fontcolor=white`).join(',')); return;
  }
  const [a, b] = files; if (!a || !b) { console.error('usage: node film-look-ref.mjs in.png out.png --look <id> [--ev n] [--frame n] [--set key=json]\n       node film-look-ref.mjs --sheet out.jpg [--cell 300] [--cols 6] [--work 1080] [--look a,b] [--flat 1] images...\n       node film-look-ref.mjs --list'); process.exit(2); }
  const m = read(a); write(b, applyLook(m.d, m.w, m.h, opt.look ? find(opt.look) : {}, { over, frame: +(opt.frame || 0) }), m.w, m.h);
}
if (typeof process !== 'undefined' && process.argv && process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
