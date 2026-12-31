// The colour of a film as densities: scene light -> three sensitive layers -> negative -> dyes -> print.
// Linear light with Rec. 709 primaries, 1 = display white, .18 = middle grey. "Stops" are log2, densities log10.
export const LUT_MAX = 4, LUT_A = 64; // linear value of the last LUT node (2 stops over white); bend of the axis
const LUT_K = Math.log(1 + LUT_A * LUT_MAX);
export const lutShape = x => Math.log(1 + LUT_A * Math.min(Math.max(x, 0), LUT_MAX)) / LUT_K; // linear -> 0..1 LUT coordinate
export const lutUnshape = u => (Math.exp(u * LUT_K) - 1) / LUT_A;
export const srgbDecode = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const srgbEncode = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sp = (z, w) => { const t = z / w; return t > 30 ? z : t < -30 ? 0 : w * Math.log1p(Math.exp(t)); }; // softplus: a toe of width w

export const DEFAULTS = {
 // spatial part (shader uniforms, no LUT rebuild)
  ev: 0, temp: 0, tint: 0, // stops: + brighter / + warmer (R up, B down) / + magenta
  soft: 0.45, sharpen: 0, // lens + film softness, sigma in px at 1080 px image width; unsharp mask amount (digital look only)
  vignette: 0.35, flash: 0, // stops lost in the corner; centre-to-edge fall-off of an on-camera flash, stops
  halation: { amount: 0.10, radius: 0.012, threshold: 0.70, color: [1, 0.28, 0.04] }, // radius = fraction of image width
  bloom: { amount: 0.03, radius: 0.010 }, // share of the light that is scattered
  grain: { amount: 0.12, size: 0.70, clump: 0.12, color: 0.35, digital: 0 }, // stops rms; sigma px at 1080; share; chroma share
  headroom: 0.8, // stops given back to display whites (all three channels near 1), so that they reach paper white; pastels are left alone
 // colour part (3D LUT)
  adj: { contrast: 0, shadows: 0, highlights: 0, deep: 0 }, // user sliders, -1..1; deep 0..1: the opposite of a fade; then: { shadows, highlights } of an old edit
  sens: null, // 3x3, sRGB -> layer exposure, rows sum to 1
  tone: { c: 1.15, mid: 0.185, white: 0.93, dmax: 2.3, hs: 0.30, ss: 0.28, toe: -1.4, toeW: 0.20 }, // contrast at mid grey, output at mid grey and
 // at display white (linear), darkest density, softness of highlights / shadows (log10 units), toe of the negative (log10 exposure below mid grey)
  swap: null, protect: [35, 48, 95], // second 3x3 matrix for false-colour looks; hues within protect[1] degrees of protect[0] (skin, red) keep `sens`
  gamma: [1, 1, 1], // relative contrast of the R, G, B layers (colour crossover)
  toeRGB: [0, 0, 0], // toe offset per layer, log10 exposure
  dmin: [0.006, 0.008, 0.012], // density of paper white
  cast: [0, 0, 0], // density offset at mid grey; + removes that colour
  couple: 0.25, dense: 5, // interlayer effect (saturation made in density); how far it darkens (1 = no, 8 = like a slide)
  split: { sh: [0, 0, 0], hi: [0, 0, 0], pivot: 0.5, guard: 0.6 }, // density offsets, + removes that colour, in shadows / highlights;
 // guard = share of the tint that is kept away from skin hues
  keep: 0.6, // how much of the scene hue survives the per-channel curves (0 = raw film skew, reds go orange, skin goes yellow)
  pastel: 0.28, // share of their own chroma that pale colours other than skin get back (the paper alone turns a pale blue sky grey)
  hue: [], sat: 1, // rows [centre, half width, shift (deg), chroma, lightness] in OKLCh; overall chroma factor
  fade: { amount: 0.004, color: [1, 1, 1] }, // light added to black, linear
  silver: 0, // bleach bypass: share of the silver image left in the print
  bw: null, // { mix: [r, g, b], tone: [r, g, b] }, tone = density factors of the paper / toner
  strength: 1, plain: null // 0 = original colours, 1 = full look; below 1 the plain picture is mixed in, from { gain, sat, fade }
};
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
export const lookParams = (look, over) => merge(merge(DEFAULTS, look || {}), over || {});

// OKLab (Ottosson)
function toOklab(r, g, b, o) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  o[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s; o[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s; o[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
}
function fromOklab(L, a, b, o) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  o[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s; o[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s; o[2] = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
}

/** What the contrast slider and the left half of the fade slider do to a finished tone, linear in and out. */
function finish(J, most) {
  const c = Math.max(0, J.contrast), g = 1 + most * c, M = 0.46, k = 0.05 * (J.deep || 0);
  return v => { if (c) { const e = srgbEncode(clamp(v, 0, 1)); v = srgbDecode(e < M ? M * (e / M) ** g : 1 - (1 - M) * ((1 - e) / (1 - M)) ** g); } return k ? v * v / (v + k) * (1 + k) : v; };
}
/** No film: the picture as it is, with the person's sliders only. Exact identity when nothing is set. */
function neutral(P) {
  const J = P.adj, flat = 1 + 0.38 * Math.min(0, J.contrast), M = 0.46, last = finish(J, 0.75), W = Math.max(1, P.white || 1), K = 0.5, s = (W - K) / (1 - K), lab = [0, 0, 0], F = P.fade.amount;
  const shoulder = v => { if (v <= K) return v; const t = Math.min(1, (v - K) / (W - K)); return K + (1 - K) * t * s / (1 + t * (s - 1)); };
  const curve = v => last(flat < 1 ? srgbDecode(M + (srgbEncode(clamp(shoulder(v), 0, 1)) - M) * flat) : clamp(shoulder(v), 0, 1));
  return (r, g, b) => {
    if (J.shadows || J.highlights || J.then) { const k = lift(J, r, g, b); r *= k; g *= k; b *= k; }
    const out = [curve(r), curve(g), curve(b)];
    if (P.sat !== 1) { toOklab(out[0], out[1], out[2], lab); fromOklab(lab[0], lab[1] * P.sat, lab[2] * P.sat, out); squeeze(out); }
    if (F) for (let i = 0; i < 3; i++) out[i] = out[i] * (1 - F) + F * P.fade.color[i];
    for (let i = 0; i < 3; i++) out[i] = srgbEncode(clamp(out[i], 0, 1)); return out;
  };
}
/** The shadow and highlight sliders: an exposure change that depends on luminance. then: the same two on the narrower curves of the first days, for edits from that time (THEN in looks.js). */
function lift(J, r, g, b) {
  const e = Math.log2((0.2126 * r + 0.7152 * g + 0.0722 * b) / 0.18 + 1e-3), old = J.then ? J.then.shadows * Math.exp(-(((e + 2.6) / 1.6) ** 2)) + 0.8 * J.then.highlights * smooth(0, 2, e) : 0;
  return 2 ** (1.15 * J.shadows * Math.exp(-(((e + 2.3) / 1.9) ** 2)) + 1.1 * J.highlights * smooth(-1.2, 1.8, e) + old);
}
/** Colours outside the gamut come back softly towards the grey of equal luminance. */
function squeeze(out) {
  const KNEE = 0.80, Y = clamp(0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2], 1e-5, 1); let d = 0;
  for (let c = 0; c < 3; c++) d = Math.max(d, out[c] > Y ? (out[c] - Y) / (1.0001 - Y) : (Y - out[c]) / Y);
  if (d > 1) { const t = (KNEE + (1 - KNEE) * (1 - Math.exp(-(d - KNEE) / (1 - KNEE)))) / d; for (let c = 0; c < 3; c++) out[c] = Y + (out[c] - Y) * t; }
}

/** recipe -> (r, g, b linear) => [r, g, b] sRGB-encoded 0..1 */
export function makeTransform(look) {
  const P = lookParams(look); if (P.neutral) return neutral(P); const film = printed(P); if (!P.plain) return film;
 // less than the full film: both pictures start from the same light, and the plain one first takes back what was given for the film's sake (its exposure, its white balance, the headroom)
  const s = P.strength, G = P.plain.gain, h = P.headroom, plain = neutral({ ...P, sat: P.plain.sat, fade: { amount: P.plain.fade, color: [1, 1, 1] } }), push = m => m * 2 ** (h * smooth(0.55, 1, m)), c = [0, 0, 0];
  const back = y => { if (!h || y <= 0.55) return 1; let a = 0, b = y; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; push(m) < y ? a = m : b = m; } return a / y; };
  return (r, g, b) => { const f = film(r, g, b); c[0] = f[0]; c[1] = f[1]; c[2] = f[2]; const x = r / G[0], y = g / G[1], z = b / G[2], k = back(Math.min(x, y, z)), o = plain(x * k, y * k, z * k); for (let i = 0; i < 3; i++) c[i] = mix(o[i], c[i], s); return c; };
}
/** The film itself. */
function printed(P) {
  const T = P.tone, I = [1, 0, 0, 0, 1, 0, 0, 0, 1], S0 = P.sens || I, S1 = P.swap, bw = P.bw, J = P.adj, lgt = [0.2126, 0.7152, 0.0722];
  const c0 = T.c * (1 + 0.35 * Math.min(0, J.contrast)), last = finish(J, 0.5), own = bw?.undo ? bw.undo.map(v => 1 / v) : I, range = Math.max(0.3, T.dmax - Math.max(...P.dmin));
 // negative: slope 1 (x gamma) with a toe, zero at mid grey
  const neg = [0, 1, 2].map(c => { const t = T.toe + P.toeRGB[c], z = sp(-t, T.toeW), g = P.gamma[c]; return E => g * (sp(E - t, T.toeW) - z); });
 // print: D(x) = dmin + G [ sp(x, hs) - sp(x - range / G, ss) ], x = x0 - negative; G gives the wanted slope, x0 the wanted mid grey
  let G = 2, x0 = [0, 0, 0], scan = 1;
  const dens = (x, c) => P.dmin[c] + G * (sp(x, T.hs) - sp(x - range / G, T.ss)), goal = c => P.cast[c] - Math.log10(T.mid / scan);
  const solve = c => { let a = -3, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; dens(m, c) < goal(c) ? a = m : b = m; } return (a + b) / 2; };
  for (let k = 0; k < 3; k++) { // three rounds: slope, mid grey, scanner white point
    let lo = 0.3, hi = 40; for (let i = 0; i < 24; i++) { G = Math.sqrt(lo * hi); const x = solve(1); (dens(x + 1e-3, 1) - dens(x - 1e-3, 1)) / 2e-3 < c0 ? lo = G : hi = G; }
    x0 = [0, 1, 2].map(solve); const w = Math.log10(2 ** (P.headroom + (P.filmEv ?? P.ev)) / 0.18); let y = 0; for (let c = 0; c < 3; c++) y += lgt[c] * 10 ** -dens(x0[c] - neg[c](w), c); scan = T.white / y;
  }
  const hue = P.hue.map(q => [q[0] * Math.PI / 180, Math.LN2 / (1 - Math.cos(q[1] * Math.PI / 180)), q[2] * Math.PI / 180, q[3], q[4]]); // weight 0.5 at +- half width
  const a = P.dense, q = 1 + P.couple, F = P.fade.amount, Fc = P.fade.color, lab = [0, 0, 0], lab0 = [0, 0, 0], D = [0, 0, 0], out = [0, 0, 0], KNEE = 0.80;
  const E = y => Math.log10(Math.max(y, 0) / 0.18 + 1e-4);
  return (r, g, b) => {
 // 1 the shadow / highlight sliders: an exposure change that depends on luminance
    if (J.shadows || J.highlights || J.then) { const k = lift(J, r, g, b); r *= k; g *= k; b *= k; }
 // 2 layer exposures, 3 negative
    let nr, ng, nb, C0 = 0, H0 = 0;
    if (!bw) { toOklab(r, g, b, lab0); C0 = Math.hypot(lab0[1], lab0[2]); H0 = Math.atan2(lab0[2], lab0[1]); }
    if (bw) { const e = E(bw.mix[0] * r * own[0] + bw.mix[1] * g * own[1] + bw.mix[2] * b * own[2]); nr = ng = nb = neg[1](e); }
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
    for (let c = 0; c < 3; c++) out[c] = last(out[c]) * (1 - F) + F * Fc[c];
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

/** Gains for a white balance; luminance stays. */
export function wbGain(temp, tint) { // luminance-preserving gains
  const g = [2 ** (temp / 2 + tint / 6), 2 ** (-tint / 3), 2 ** (-temp / 2 + tint / 6)], y = 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2];
  return g.map(v => v / y);
}

/** The part of a recipe that is inside the LUT, as a key. */
export const lutKey = P => JSON.stringify([P.neutral, P.white, P.headroom, P.filmEv, P.adj, P.sens, P.tone, P.swap, P.protect, P.gamma, P.toeRGB, P.dmin, P.cast, P.couple, P.dense, P.split, P.keep, P.hue, P.sat, P.fade, P.silver, P.bw, P.plain && [P.strength, P.plain]]);
