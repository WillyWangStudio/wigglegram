// Everything around the picture: the shape of the finished print, borders, film edge, date stamp, film strip.
import { lookById } from './looks.js';
export const ASPECTS = { shot: 0, '3:4': 3 / 4, '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16, '2:3': 2 / 3, '4:3': 4 / 3, '5:4': 5 / 4, '3:2': 3 / 2, '16:9': 16 / 9 };
const LIP = .098;                                       // rebate: from the picture to the far side of the holes
// margins as a share of the picture's shorter side: left, top, right, bottom; 'rebate' is turned with the film
const MARGIN = { none: [0, 0, 0, 0], white: [.055, .055, .055, .055], black: [.05, .05, .05, .05], instant: [.06, .075, .06, .235], rebate: [.165, .03, .165, .03] };
const PAPER = { none: '#000000', white: '#f7f5ef', black: '#0b0a0a', instant: '#f4f1e8', rebate: '#120c09' };
const even = v => Math.max(2, 2 * Math.round(v / 2));

/** The shape of a shot as it lies in its print: layout.turn may have turned it, by so many degrees clockwise. */
export const shapeOf = (layout, shotAspect) => layout.turn % 180 ? 1 / shotAspect : shotAspect;
/** Size of the finished picture for a given width, and where the photo sits in it. shotAspect: of the shot as it was taken */
export function geometry(layout, shotAspect, width) {
  shotAspect = shapeOf(layout, shotAspect); const kind = MARGIN[layout.border] ? layout.border : 'none', want = ASPECTS[layout.aspect] || 0; let m = MARGIN[kind];
  const turn = (want || shotAspect) > 1; if (kind === 'rebate' && turn) m = [m[1], m[0], m[3], m[2]]; // the film runs along the longer side
  let H, W = even(width), s;                            // s: shorter side of the photo
  if (want) { H = even(W / want); s = Math.min(W / (Math.max(1, shapeIn(want, m)) + m[0] + m[2]), H / (Math.max(1, 1 / shapeIn(want, m)) + m[1] + m[3])); }
  else { const a = shotAspect, w = a < 1 ? 1 : a, h = a < 1 ? 1 / a : 1; s = W / (w + m[0] + m[2]); H = even(s * (h + m[1] + m[3])); }
  const l = Math.round(m[0] * s), t = Math.round(m[1] * s), r = Math.round(m[2] * s), b = Math.round(m[3] * s);
  return { width: W, height: H, pic: { x: l, y: t, w: W - l - r, h: H - t - b }, paper: PAPER[kind], kind, turn, unit: Math.min(W - l - r, H - t - b) };
}
/** Shape of the photo when a print of shape `want` has these margins (they count from the photo's shorter side). */
function shapeIn(want, m) { let a = want; for (let i = 0; i < 12; i++) { const s = Math.min(a, 1), w = a / s, h = 1 / s, W = w + m[0] + m[2], H = h + m[1] + m[3]; a = clampShape(a * want / (W / H)); } return a; }
const clampShape = a => Math.min(4, Math.max(.25, a));

/** The width that makes the shorter side of the print `short` pixels long. */
export const widthFor = (layout, shotAspect, short) => { const g = geometry(layout, shotAspect, 36000); return even(g.width <= g.height ? short : short * g.width / g.height); };

const FONT = px => `600 ${px.toFixed(1)}px "Barlow Condensed","Arial Narrow",sans-serif`;
const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };

/** Border art and date stamp, transparent elsewhere. no: number printed on the film edge, free: the part of the picture where the date may stand. */
export function paintOverlay(g, geo, { layout, look, no = 12, free = geo.pic }) {
  const { pic: p, kind, unit: s, turn } = geo; g.save();
  if (kind === 'instant') { corners(g, p, s * .012, geo.paper); g.strokeStyle = 'rgba(40,32,20,.28)'; g.lineWidth = Math.max(1, s * .002); round(g, p.x, p.y, p.w, p.h, s * .012); g.stroke(); }
  if (kind === 'white') { g.strokeStyle = 'rgba(30,24,16,.14)'; g.lineWidth = Math.max(1, s * .0015); g.strokeRect(p.x, p.y, p.w, p.h); }
  if (kind === 'rebate') { corners(g, p, s * .018, geo.paper); if (turn) edges(g, geo.width, geo.height, p.y, geo.height - p.y - p.h, s, look, no); else { g.translate(geo.width, 0); g.rotate(Math.PI / 2); edges(g, geo.height, geo.width, geo.width - p.x - p.w, p.x, s, look, no); } }
  g.restore(); if (layout.date?.on) stamp(g, free, layout.date.text || dateText(), s);
}
/** Rounded corners of the photo, painted in the colour of the paper. */
function corners(g, p, r, paper) { g.fillStyle = paper; g.beginPath(); g.rect(p.x - 1, p.y - 1, p.w + 2, p.h + 2); g.roundRect ? g.roundRect(p.x, p.y, p.w, p.h, r) : g.rect(p.x, p.y, p.w, p.h); g.fill('evenodd'); }
/** Holes and edge print of a horizontal film of w x h px. top, bottom: height of the two rebates; s: height of the picture on the film */
function edges(g, w, h, top, bottom, s, look, no) {
  const pitch = .1425 * s, hw = .06 * s, hh = LIP * s - .018 * s, n = Math.ceil(w / pitch) + 1, off = (w - (n - 1) * pitch) / 2; g.fillStyle = '#f1ece0';
  for (let i = 0; i < n; i++) for (const y of [top - LIP * s, h - bottom + .018 * s]) { round(g, off + i * pitch - hw / 2, y, hw, hh, hw * .24); g.fill(); }
  const f = lookById(look), size = .036 * s, word = `WIGGLE ${/^\d+$/.test(f.can.n) ? f.can.n : ''}`.trim(), y0 = (top - LIP * s) / 2, y1 = h - (bottom - LIP * s) / 2; g.font = FONT(size); g.fillStyle = '#e8922e'; g.textBaseline = 'middle'; g.textAlign = 'left';
  if ('letterSpacing' in g) g.letterSpacing = (size * .08).toFixed(1) + 'px';
  if (top - LIP * s > size * .8) { const step = Math.max(.62 * s, w / Math.max(1, Math.round(w / (.8 * s)))); for (let x = .05 * s, k = 0; x < w; x += step, k++) g.fillText(k % 2 ? 'SAFETY FILM' : word, x, y0 + size * .05); }
  if (bottom - LIP * s > size * .8) for (let x = .12 * s, k = 0; x < w; x += .44 * s, k++) { const t = `${no + (k >> 1)}${k % 2 ? 'A' : ''}`; g.fillText(t, x, y1 + size * .05); arrow(g, x - size * .62, y1, size * .26); }
}
const arrow = (g, x, y, r) => { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y); g.lineTo(x - r, y + r); g.fill(); };

export const dateText = (d = new Date()) => `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, ' ')} ${String(d.getDate()).padStart(2, ' ')}`;
const dateOf = t => t.replace(/[’‘`´′]/g, "'").normalize('NFKC').replace(/[/年月日]/g, ' '), ODD = /[^0-9 ':.\-]/g;
/** What the date back can print: digits, space, ' : - . */
export const cleanDate = t => dateOf(t).replace(ODD, '').slice(0, 14);
/** Is there something in it that cannot be printed? */
export const oddDate = t => cleanDate(t) !== dateOf(t).slice(0, 14);
/** The orange figures that a data back burns into the corner. */
function stamp(g, p, text, s) {
  const size = s * .043, y = p.y + p.h - s * .062; g.save(); g.font = `italic 700 ${size.toFixed(1)}px "HP Seven","Courier New",monospace`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const parts = [...text].map(c => c === "'" ? { c, w: size * .3 } : { c: c === ' ' ? '!' : c, w: g.measureText(c === ' ' ? '!' : c).width }); let x0 = p.x + p.w - s * .062 - parts.reduce((t, q) => t + q.w, 0); // "!" is an empty digit in this font
  const put = () => { let x = x0; for (const { c, w } of parts) { if (c === "'") { g.beginPath(); g.moveTo(x + w * .62, y - size); g.lineTo(x + w * 1.08, y - size); g.lineTo(x + w * .82, y - size * .7); g.lineTo(x + w * .5, y - size * .7); g.fill(); } else g.fillText(c, x, y); x += w; } };
  g.shadowColor = 'rgba(255,60,0,.95)'; g.shadowBlur = size * .55; g.fillStyle = 'rgba(255,96,24,.9)'; put(); g.shadowBlur = size * .16; g.fillStyle = '#ff9a45'; put(); g.restore();
}
/** Where it comes to lie, about: { x, y, w, h }, or null */
export function stampBox({ pic: p, unit: s }, layout) { if (!layout.date?.on) return null; const t = layout.date.text || dateText(), size = s * .043, w = [...t].reduce((v, c) => v + (c === "'" ? .3 : /[ :.\-]/.test(c) ? .5 : .82), 0) * size; return { x: p.x + p.w - s * .062 - w, y: p.y + p.h - s * .062 - size, w, h: size }; }
/** The two fonts have to be ready before anything is drawn with them. They lie inside css/app.css, so nothing is fetched; whatever happens, nobody waits longer than three seconds. */
export const fonts = () => Promise.race([Promise.all(['600 20px "Barlow Condensed"', 'italic 700 20px "HP Seven"'].map(f => document.fonts.load(f, "0WIGGLE").catch(() => {}))), new Promise(r => setTimeout(r, 3000))]);

/** A strip of film with n frames side by side. height: of the whole strip in px */
export function stripSize(n, aspect, height) {
  const s = height / (1 + 2 * .2), gap = .05 * s, w = s * aspect; const width = even(n * w + (n + 1) * gap); height = even(height);
  return { width, height, unit: s, frames: Array.from({ length: n }, (_, i) => ({ x: Math.round(gap + i * (w + gap)), y: Math.round(.2 * s), w: Math.round(w), h: Math.round(s) })) };
}
/** images: canvases or bitmaps, one for each frame */
export function paintStrip(g, size, images, { look, no = 12 }) {
  g.fillStyle = PAPER.rebate; g.fillRect(0, 0, size.width, size.height); g.imageSmoothingQuality = 'high';
  size.frames.forEach((f, i) => { g.drawImage(images[i], f.x, f.y, f.w, f.h); corners(g, f, size.unit * .012, PAPER.rebate); });
  const top = size.frames[0].y; edges(g, size.width, size.height, top, size.height - top - size.frames[0].h, size.unit, look, no);
}
