// Took the colour model and the looks out of research/film-look-ref.mjs into the site, once. Since 25 Dec 2026 looks.js and colour.js are worked on where they are: this would undo all of that.
if (!process.argv.includes('--undo-everything-since')) { console.error('looks.js and colour.js are edited by hand now, see ARCHITECTURE.md'); process.exit(1); }
import fs from 'node:fs';
const src = fs.readFileSync(new URL('./film-look-ref.mjs', import.meta.url), 'utf8'), site = new URL('../site/js/film/', import.meta.url);
const cut = (from, to) => { const a = src.indexOf(from); if (a < 0) throw new Error('not found: ' + from); const b = src.indexOf(to, a + from.length); if (b < 0) throw new Error('not found: ' + to); return src.slice(a, b).trimEnd() + '\n'; };
const fix = s => s.replace(/^\/\/ -{20,}\s*/gm, '// ').replace(/ {2,}(\/\/|\/\*)/g, ' $1').replace(/2 stops over display white/, '2 stops over display white');
const rule = '// ------------------------------------------------------------------------------------------------';
const base = cut('export const DEFAULTS = {', '\n/** User sliders'), lab = cut(rule + ' OKLab', rule + ' the colour transform'), transform = cut('export function makeTransform', '\n/** 3D LUT as RGB'), lut = cut('/** 3D LUT as RGB', '/** Tetrahedral lookup'), wb = cut('export function wbGain', '\n/** The non-spatial part');
const out = `// The colour of a film as densities: scene light -> three sensitive layers -> negative -> dyes -> print.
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

${fix(base)}
${fix(lab)}
/** No film: the picture as it is, with the person's sliders only. Exact identity when nothing is set. */
function neutral(P) {
  const J = P.adj, c = J.contrast, g = 1 + 0.75 * Math.max(0, c), flat = 1 + 0.38 * Math.min(0, c), M = 0.46, W = Math.max(1, P.white || 1), K = 0.5, s = (W - K) / (1 - K), lab = [0, 0, 0], F = P.fade.amount, lgt = [0.2126, 0.7152, 0.0722];
  const shoulder = v => { if (v <= K) return v; const t = Math.min(1, (v - K) / (W - K)); return K + (1 - K) * t * s / (1 + t * (s - 1)); };
  const curve = v => { let e = srgbEncode(clamp(shoulder(v), 0, 1)); if (c > 0) e = e < M ? M * (e / M) ** g : 1 - (1 - M) * ((1 - e) / (1 - M)) ** g; else if (c < 0) e = M + (e - M) * flat; return srgbDecode(e); };
  return (r, g, b) => {
    if (J.shadows || J.highlights) { const k = lift(J, r, g, b); r *= k; g *= k; b *= k; }
    const out = [curve(r), curve(g), curve(b)];
    if (P.sat !== 1) { toOklab(out[0], out[1], out[2], lab); fromOklab(lab[0], lab[1] * P.sat, lab[2] * P.sat, out); squeeze(out); }
    if (F) for (let i = 0; i < 3; i++) out[i] = out[i] * (1 - F) + F * P.fade.color[i];
    for (let i = 0; i < 3; i++) out[i] = srgbEncode(clamp(out[i], 0, 1)); return out;
  };
}
/** The shadow and highlight sliders: an exposure change that depends on luminance. */
function lift(J, r, g, b) { const e = Math.log2((0.2126 * r + 0.7152 * g + 0.0722 * b) / 0.18 + 1e-3); return 2 ** (J.shadows * Math.exp(-(((e + 2.6) / 1.6) ** 2)) + 0.8 * J.highlights * smooth(0, 2, e)); }
/** Colours outside the gamut come back softly towards the grey of equal luminance. */
function squeeze(out) {
  const KNEE = 0.80, Y = clamp(0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2], 1e-5, 1); let d = 0;
  for (let c = 0; c < 3; c++) d = Math.max(d, out[c] > Y ? (out[c] - Y) / (1.0001 - Y) : (Y - out[c]) / Y);
  if (d > 1) { const t = (KNEE + (1 - KNEE) * (1 - Math.exp(-(d - KNEE) / (1 - KNEE)))) / d; for (let c = 0; c < 3; c++) out[c] = Y + (out[c] - Y) * t; }
}

/** recipe -> (r, g, b linear) => [r, g, b] sRGB-encoded 0..1 */
${fix(transform).replace(/const P = lookParams\(look\),/, "const P = lookParams(look); if (P.neutral) return neutral(P); const").replace('P.headroom + P.ev)', 'P.headroom + (P.filmEv ?? P.ev))').replace(/const e = Math\.log2\(\(lgt\[0\][^;]*;\s*k = [^;]*;|const e = Math\.log2\(\(lgt\[0\][^;]*, k = [^;]*;/, 'const k = lift(J, r, g, b);')}
${fix(lut)}
/** Gains for a white balance; luminance stays. */
${fix(wb)}
/** The part of a recipe that is inside the LUT, as a key. */
export const lutKey = P => JSON.stringify([P.neutral, P.white, P.headroom, P.filmEv, P.adj, P.sens, P.tone, P.swap, P.protect, P.gamma, P.toeRGB, P.dmin, P.cast, P.couple, P.dense, P.split, P.keep, P.hue, P.sat, P.fade, P.silver, P.bw]);
`;
fs.writeFileSync(new URL('colour.js', site), out);

// ---------------------------------------------------------------- the films, under our own names
const ref = await import('./film-look-ref.mjs');
const OWN = { // id: [reference id, name, short, note, canister]
  noon: ['gold200', '午後金 200', '午後金', '暖黃的日光，拍人拍景都討喜', { a: '#e0a03a', b: '#fdf0cf', t: '#5c2f0c', w: 'sun', n: '200' }],
  holiday: ['ultra400', '假日豔陽 400', '豔陽', '顏色飽滿、反差強，晴天首選', { a: '#e2502a', b: '#ffcf45', t: '#ffffff', w: 'split', n: '400' }],
  skin: ['portra400', '柔膚 400', '柔膚', '膚色乾淨柔和，拍人用它', { a: '#f1dccf', b: '#b9735f', t: '#fff6f0', w: 'band', n: '400' }],
  mint: ['mint400', '薄荷空氣 400', '薄荷', '過曝的清透感，亮而淡', { a: '#bfe3d6', b: '#ffffff', t: '#1f6b59', w: 'disc', n: '400' }],
  shade: ['green400', '青影 400', '青影', '陰影偏青綠，街景有味道', { a: '#1c7664', b: '#0c4a44', t: '#e6f7ee', w: 'split', n: '400' }],
  lamp: ['night800', '夜燈 800', '夜燈', '燈光長出紅色光暈，夜拍專用', { a: '#152038', b: '#ff5b3a', t: '#ffffff', w: 'halo', n: '800' }],
  vivid: ['vivid50', '濃彩 50', '濃彩', '風景、花和藍天，濃得化不開', { a: '#0f7b6c', b: '#f2476a', t: '#ffffff', w: 'stripes', n: '50' }],
  clear: ['cool100', '清冽 100', '清冽', '乾淨偏冷，天空與白牆', { a: '#eaf1f7', b: '#3a78bd', t: '#ffffff', w: 'band', n: '100' }],
  flash: ['flash800', '即可拍 800', '即可拍', '直打閃光、暗角重，派對感', { a: '#28282b', b: '#f4e04d', t: '#1a1a1a', w: 'band', n: '800' }],
  expired: ['expired', '過期底片', '過期', '褪色偏紫、顆粒粗，每張都意外', { a: '#bda581', b: '#8a4456', t: '#4a2130', w: 'half', n: '?' }],
  instant: ['instant', '白框快照', '快照', '柔柔霧霧的即時相紙', { a: '#f6f3ea', b: '#6f8f93', t: '#6f8f93', w: 'frame', n: '' }],
  street: ['street400', '街頭黑白 400', '街頭黑白', '經典黑白，反差俐落', { a: '#e7e4dd', b: '#161616', t: '#161616', w: 'edge', n: '400' }],
  push: ['push3200', '粗粒黑白 3200', '粗粒黑白', '粗顆粒、重黑，暗處也拍', { a: '#19191b', b: '#efeeea', t: '#efeeea', w: 'half', n: '3200' }],
  silver: ['silver', '留銀', '留銀', '低彩度、金屬感，冷峻', { a: '#8d9398', b: '#c8cdd1', t: '#15181b', w: 'split', n: 'Ag' }],
  haze: ['purple', '紫霧 400', '紫霧', '綠樹變紫，膚色照舊', { a: '#6b46a8', b: '#c7aef0', t: '#ffffff', w: 'sun', n: '400' }],
  ccd: ['ccd2004', '冷白 CCD', '冷白 CCD', '早期小數位的冷白與銳利', { a: '#d3dbe0', b: '#2f5f8f', t: '#ffffff', w: 'band', n: 'CCD' }],
};
const js = v => JSON.stringify(v).replace(/"([A-Za-z_]\w*)":/g, '$1: ').replace(/,(?=\S)/g, ', ').replace(/\{(?=\S)/g, '{ ').replace(/(?<=\S)\}/g, ' }').replace(/"/g, "'");
const rows = Object.entries(OWN).map(([id, [from, name, short, note, can]]) => { const l = ref.LOOKS.find(q => q.id === from); if (!l) throw new Error('no look ' + from); const { id: _, name: __, ref: ___, ...film } = l; return `  { id: '${id}', name: '${name}', short: '${short}', note: '${note}', can: ${js(can)},\n    film: ${js(film)} }`; });
fs.writeFileSync(new URL('looks.js', site), fs.readFileSync(new URL('./looks-head.js', import.meta.url), 'utf8').replace('/*FILMS*/', rows.join(',\n')));
console.log('colour.js', out.length, 'looks', rows.length);
