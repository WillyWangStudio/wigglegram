// Seeded randomness and the dirt on a negative.
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Dust, fibres and scratches of one negative, on a transparent canvas. much 0..1: how dirty; more only adds to what lies there already. Most of it prints white, some dark. */
export function paintDust(w, h, seed, much = 1) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'), u = Math.min(w, h) / 1080;
  const each = (k, n, f) => { const R = rng(seed * 31 + k); for (let i = 0; i < n; i++) f(R); }, ink = (R, lo, hi) => `rgba(${R() < .74 ? '255,252,244' : '26,20,16'},${(lo + R() * (hi - lo)).toFixed(2)})`; g.lineCap = 'round';
  each(1, 16 + 230 * much, R => { const r = (1.1 + R() ** 4 * 8) * u; g.fillStyle = ink(R, .55, 1); g.beginPath(); g.ellipse(R() * w, R() * h, Math.max(.5, r), Math.max(.4, r * (.45 + R() * .55)), R() * 3.14, 0, 6.29); g.fill(); });
  each(2, 1 + 11 * much, R => { // a fibre
    const x = R() * w, y = R() * h, a = R() * 6.28, b = a + (R() - .5) * 3, l = (30 + R() ** 2 * 190) * u; g.strokeStyle = ink(R, .5, .95); g.lineWidth = Math.max(.8, (1.4 + R() * 1.6) * u); g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + Math.cos(a) * l * .4, y + Math.sin(a) * l * .4, x + Math.cos(b) * l * .7, y + Math.sin(b) * l * .7, x + Math.cos((a + b) / 2) * l, y + Math.sin((a + b) / 2) * l); g.stroke(); });
  each(3, 7 * much, R => { // scratches run along the film
    const y = R() * h, x0 = R() < .5 ? 0 : R() * w * .6, x1 = x0 + (.25 + R() * .75) * w; g.strokeStyle = ink(R, .25, .7); g.lineWidth = Math.max(.6, (.8 + R() * 1.1) * u); g.beginPath(); g.moveTo(x0, y); for (let x = x0; x < x1; x += w / 14) g.lineTo(x, y + (R() - .5) * 2.4 * u); g.stroke(); });
  return c;
}
