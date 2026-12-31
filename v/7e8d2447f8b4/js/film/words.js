// Words on the picture, set like a page of a magazine: where every line comes to lie, and how it is painted. Nothing is fetched here: type.js brings the fonts, use() hands them over.
// words = { set: the layout it began with, ink: a colour or null (white or black, whatever can be read there), list: [block, ...] }
// A block is { id, t: the words, f: face, s: size, at: [x, y], x, y, ... }. Lengths are shares of the shorter side of the picture, so a small screen and a large file look alike; spacing, pitch and margins are shares of the size.
//   at, x, y  this point of its own box (0 = left or top, .5, 1 = right or bottom) lies at the same point of the picture, and so far from there
//   by, on    it hangs from the block of that id: at the point `on` of its box. null in there: from the picture, in that direction. clear: keeps above that block where they would touch
//   w, h, n   the longest line or column (below 0: the whole side less that), how high all of it may get, how many lines: first it gets a little smaller, then it breaks, then it gets as small as it must (what somebody has written: not so small that nobody can read it, rather more lines)
//   fit       as large as goes into w, s is the limit; what stops at the limit is spread over the width, unless somebody has set its spacing by hand (even: what it was before)
//   v         from top to bottom, the columns from right to left; st: each of them begins that much lower
//   r         all of it turned, in degrees; al: where its lines stand (0, .5, 1); sp: letter spacing; lh: from line to line (lead: set by hand); half: its marks take half their room, as in a headline
//   c         'ink', 'back' (what can be read on the patch, or on the block it lies on) or a colour; bg: a patch under it, in the same terms; pad: its margins [x, y]; lies: the block it lies on: without that one, or away from it, it takes the ink
//   deep      behind the subject, 1: where it can still be read there, 2: somebody wants it so; glow: a soft dark rim [how wide, how dark]
//   z         how much larger the person wants it; off: left out (2: by itself, see says); says: it belongs to what that line says (the same in the other language, the second half of a title) and goes when somebody writes that one anew; own: somebody has written that, it is not one of the ready-made lines; free: 1: a finger has put it there, 2: it stayed behind when what it hung from was moved, and zone: with what it stood until then
//   k         no words, but a 'rect' (w x h, 0: the whole side), 'circle' (w), 'rule' (a line, w long or v: high; th: how thick), 'wave' (w x h) or 'frame' (all around, x from the edge; gap: the block its lower edge runs into)
//   la        what is different where all words are Latin; tall, square, wide: what is different in a print of that shape (with a `la` of its own); paper: and where there is a broad strip of paper under the picture
// geo.stamp: { x, y, w, h } of the date that is burnt into the picture, or none: what nobody has put there by hand keeps above it
let faceOf = null, lacks = () => false; /** type: { faceOf(name) -> { css(px), cap, top, foot, low, up(c) }, shows(name, words) } from type.js */ export const use = type => { faceOf = type.faceOf; lacks = (f, t) => !type.shows(f, t); };

/* ---------- letters ---------- */
const by = granularity => globalThis.Intl?.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity }) : null, signs = by('grapheme'), words_ = by('word');
/** Characters that fill a square: kanji, kana, bopomofo, full-width forms and the marks that go with them. RUN: dashes and dots, of which several are one long sign. */
const SQUARE = /^[\u2015\u2025\u22ef\u2460-\u2473\u2e80-\u303f\u3040-\u31ff\u3400-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff01-\uff60\uffe0-\uffe6\u{20000}-\u{3ffff}]/u, wide = c => SQUARE.test(c), LATIN = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Nd}]/u, RUN = '―⋯‥';
/** Into signs: a letter with its accent, an emoji of several parts, a run of dashes. */
const cuts = new Map(), cut = s => { let l = cuts.get(s); if (l) return l; l = signs ? Array.from(signs.segment(s), x => x.segment) : Array.from(s); for (let i = l.length - 1; i > 0; i--) if (RUN.includes(l[i][0]) && l[i - 1] === l[i][0]) l.splice(i - 1, 2, l[i - 1] + l[i]); if (cuts.size > 5000) cuts.clear(); cuts.set(s, l); return l; };
const CJK = /[\u2e80-\ufdff\ufe10-\uffef\u{20000}-\u{3ffff}]/u /* without the sign nobody sees that stands behind a ❤️ */, DOT = /([\u2e80-\uffef])[\u00b7\u2022\u2027](?=[\u2e80-\uffef])/gu;
/** The words as they are set: every sign in one form only, and beside Chinese its own dash, dots and middle dot, which are as wide as a character. What somebody has typed stays as it is. */
export const clean = t => { t = String(t ?? '').normalize('NFC').replace(/[\r\u{e0100}-\u{e01ef}]/gu, ''); return CJK.test(t) ? t.replace(/[\u2014\u2500]/g, '―').replace(/\u2026/g, '⋯').replace(DOT, '$1・') : t; };
const OPEN = '「『（《〈【〔［｛〘〖', STOP = '、。，．', END = '」』）》〉】〕］｝〙〗', SHUT = STOP + END, MID = '：；？！・', FIRST = SHUT + MID + '⋯―～ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々,.!?:;)]}’”%…—';
const SMALL = 'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ', TURNED = '「」『』（）《》〈〉【】〔〕［］｛｝〘〙〖〗―⋯‥～〜ー－＝｜＿“”‘’';
/** Everything that is measured is measured at this size, and only once: at a small one some browsers round every letter to whole pixels, and the lines of the file would break elsewhere than those on the screen. */
const REF = 1000, known = new Map(), spans = new Map(), stood = new Map(); let brush = null; /** Another font has come: measure anew. */ export const forgetWidths = () => { known.clear(); spans.clear(); stood.clear(); };
/** Always an element of the page, never an OffscreenCanvas: only there it is sure that Safari knows our fonts. */
const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = () => brush ||= sheet(4, 4).getContext('2d');
function em(face, s) { const k = face + s; let v = known.get(k); if (v === undefined) { const g = pen(); g.font = faceOf(face).css(REF); if (known.size > 6000) known.clear(); known.set(k, v = g.measureText(s).width / REF); } return v; }
/** The room a square character takes, and how far its sign moves back in there. A mark leaves half of its square empty, on one side or on both (low: at the foot, on the left, as in Japan). */
const room = (b, c) => RUN.includes(c[0]) ? [c.length, 0] : !b.half ? [1, 0] : OPEN.includes(c) ? [.5, .5] : END.includes(c) || (STOP.includes(c) && faceOf(b.f).low) ? [.5, 0] : (STOP + MID).includes(c) ? [.5, .25] : [1, 0];
/** Between two neighbours, beyond their own widths: kerning, a breath between Latin and square characters, and none of the double holes that brackets and stops leave. */
function join(b, p, c) {
  const P = wide(p), C = wide(c); if (P && C) return !b.half && ((OPEN.includes(c) && (OPEN + SHUT + '・').includes(p)) || (SHUT.includes(c) && END.includes(p))) ? -.5 : 0;
  if (P !== C) return LATIN.test(P ? c : p) && !(OPEN + SHUT + MID).includes(P ? p : c) ? .16 : 0; return p.trim() && c.trim() ? em(b.f, p + c) - em(b.f, p) - em(b.f, c) : 0;
}

/* ---------- a line ---------- */
/** One line from left to right -> { w, bits: [{ t, x }] }, in shares of the size. */
function row(b, s) {
  const c = cut(s), sp = b.sp || 0, tight = faceOf(b.f).tight || 0 /* so much air its Chinese characters have too much */, bits = [], hang = !b.half; let x = hang && c.length && OPEN.includes(c[0]) ? -.5 : 0; // an opening bracket hangs out to the left, or the line would look pushed in
  c.forEach((t, i) => { if (i) x += join(b, c[i - 1], t) + sp - (wide(t) && wide(c[i - 1]) ? tight : 0); const [a, back] = wide(t) ? room(b, t) : [t === ' ' && ((i && wide(c[i - 1])) || wide(c[i + 1] || '')) ? .5 : em(b.f, t), 0]; bits.push({ t, x: x - back }); x += a; }); if (hang && c.length && SHUT.includes(c.at(-1))) x -= .5; return { w: Math.max(0, x), bits };
}
/** Emoji, signs such as ♡ ★ ♪, and Korean: each stands by itself in a column. A row of them would lie on its side, as a word does. */ const STANDS = /^(?:\p{Emoji_Presentation}|\p{Emoji}\ufe0f|[\u25a0-\u2767\u1100-\u11ff\uac00-\ud7a3])/u;
/** One column from top to bottom -> { w: its height, bits: [{ t, x: how far down, turn | pair | side }] }. */
function column(b, s) {
  const c = cut(s), sp = b.sp || 0, bits = [], hang = !b.half; let y = hang && c.length && OPEN.includes(c[0]) ? -.5 : 0, was = '';
  for (let i = 0; i < c.length;) {
    const t = c[i]; if (i) y += sp;
    if (wide(t)) { if (was && wide(was)) y += join(b, was, t); const [a, back] = room(b, t); bits.push({ t, x: y - back, turn: TURNED.includes(t[0]), n: RUN.includes(t[0]) ? t.length : 1 }); y += a; was = t; i++; continue; }
    if (!t.trim()) { y += .4; was = ''; i++; continue; }
    const up = STANDS.test(t); let e = i + 1; while (!up && e < c.length && !wide(c[e]) && !STANDS.test(c[e])) e++; const word = c.slice(i, e).join('').trimEnd(); if (was && wide(was)) y += .1; // a word, a number, an emoji
    if (up || (!/^[()[\]{}<>~=|-]$/.test(word) /* brackets and dashes lie down */ && (/^(\d{1,2}|[!?]{1,2}|\p{Lu}|\P{L})$/u.test(word) || cut(word).length === 1))) { bits.push({ t: word, x: y, pair: true }); y += 1; } else { const r = row(b, word); bits.push({ t: word, x: y, side: r }); y += r.w; } was = word; i = e; if (i < c.length) y += .1;
  }
  if (hang && c.length && SHUT.includes(c.at(-1))) y -= .5; return { w: Math.max(0, y), bits };
}
/** How long that is in one line. To break a paragraph the same beginnings are measured again and again, so each only once. */
const span = (b, s) => { const k = [b.f, b.sp || 0, b.half ? 1 : 0, b.v ? 1 : 0, s].join('|'); let w = spans.get(k); if (w === undefined) { w = (b.v ? column : row)(b, s).w; if (spans.size > 20000) spans.clear(); spans.set(k, w); } return w; };
/** What must not be torn: a word of either language, and the marks that belong to it; 29歲, 兩天一夜. */ const NUMBER = /^[一二兩三四五六七八九十]/, UNIT = /^[的年月日號号歲岁天週周個个人次點点分秒元塊块度屆届樓路公小回位杯隻本張]/;
function pieces(s) { const out = []; for (const w of words_ ? Array.from(words_.segment(s), x => x.segment) : cut(s)) { const p = out.at(-1); if (p !== undefined && (FIRST.includes(w[0]) || OPEN.includes(p.at(-1)) || !w.trim() || (wide(w) ? (/\p{Nd}$/u.test(p) && UNIT.test(w)) || (NUMBER.test(p) && NUMBER.test(w) && (p + w).length < 5) : p.at(-1).trim() && !wide(cut(p).at(-1))))) out[out.length - 1] = p + w; else out.push(w); } return out; }
/** Breaks a paragraph into lines no longer than `most`: none begins with a stop, none ends with an opening bracket. Of the ways to break it into as few lines, the one whose lines end where one would take a breath, and are about equally long. */
function wrap(b, s, most) {
  const parts = pieces(s), long = t => span(b, t.trim()), pack = m => {
    const out = []; let line = ''; for (let t of parts) { if (line && long(line + t) > m) { out.push(line); line = ''; }
      for (let c; !line && long(t) > m && (c = cut(t)).length > 1;) { let n = c.length - 1; while (n > 1 && long(c.slice(0, n).join('')) > m) n--; const all = c.filter(x => !FIRST.includes(x[0])).length || 1; n = Math.min(n, Math.ceil(all / Math.ceil(all / n))); /* 新年 快樂！, not 新年快 樂！ */ while (n > 1 && (FIRST.includes(c[n][0]) || OPEN.includes(c[n - 1]))) n--; out.push(c.slice(0, n).join('').trim()); t = c.slice(n).join(''); } line += t; }
    if (line.trim()) out.push(line); return out; };
  let best = pack(most), top = -Infinity; const n = best.length, ways = [best], least = Math.max(...parts.map(long)); if (n > 1) for (let k = .975; k > .45 && most * k >= least; k -= .025) { const l = pack(most * k); if (l.length > n) break; ways.push(l); } if (n === 2) for (let i = 1; i < parts.length; i++) ways.push([parts.slice(0, i).join(''), parts.slice(i).join('')]);
  for (const l of ways) { const w = l.map(long), W = Math.max(...w); if (W > most * 1.001) continue; let mark = Math.min(...w) / W; l.slice(1).forEach((next, i) => { const t = l[i], s = t.trim(); mark += /[、，。．！？：；・,.;:!?—…―⋯]$/.test(s) && !/^\p{Nd}/u.test(next) ? .3 : t !== s && (wide(cut(s).at(-1)) || wide(next)) ? .4 : 0; if (/[和與跟在把被從向給對去很最不一]$/.test(s) || /^[的了嗎呢吧啊著過們]/.test(next)) mark -= .2; }); if (mark > top + 1e-6) { top = mark; best = l; } } return Object.assign(best.map(s => s.trim()), { mark: top });
}

/* ---------- a block ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), square = s => cut(s).some(wide), linesOf = t => t.split('\n').map(s => s.trim()).filter(Boolean), pair = v => Array.isArray(v) ? v : [v, v * .8];
const SHAPES = ['tall', 'square', 'wide', 'paper'], /** those of them that hold for this print; none: the usual upright picture */ shapeOf = ({ pic: p, height }) => { const a = p.w / p.h; return [a > 1.02 ? 'wide' : a > .9 ? 'square' : a < .6 ? 'tall' : '', height - p.y - p.h > .15 * Math.min(p.w, p.h) && 'paper']; };
/** A block as it is in this print. */
const meant = (b, shapes) => { const la = !b.k && !square(String(b.t ?? '')); let v = { ...b, ...(la && b.la) }; for (const s of shapes) if (b[s]) v = { ...v, ...b[s], ...(la && b[s].la) }; if (b.own && !b.off) delete v.off; /* written by hand: it stays in every format */ return v; };
/** Sets something of a block for good, in every shape and either writing. */
export const put = (b, k, v) => { for (const s of SHAPES) { if (!b[s]) continue; delete b[s][k]; if (b[s].la) delete b[s].la[k]; } if (b.la) delete b.la[k]; if (v === undefined) delete b[k]; else b[k] = v; };
/** How far below its last line the letters of a block hang (g, p, y, a comma). */ const tail = q => { if (q.gone || q.b.k || q.b.v || q.b.r || !q.lines.length) return 0; const g = pen(), F = faceOf(q.b.f), t = q.lines.at(-1).bits.map(c => c.t).filter(c => !wide(c)).join(''); g.font = F.css(REF); return t.trim() ? Math.max(0, (g.measureText(t).actualBoundingBoxDescent || 0) / REF - (q.cjk ? F.foot : 0)) * q.size : 0; };
/** The lines and the box of every block, in pixels of the print. geo: from geometry() in frame.js. all: also those that are left out or have no words: what hangs from them has to stay in its place. */
function settle(words, geo, all = false, lift = null, turn = 0) {
  const P = geo.pic, u = Math.min(P.w, P.h), shape = shapeOf(geo), here = words.list.map((b, i) => { const v = { ...meant(b, shape), i }; if (!b.k && !b.off) { v.t = clean(b.t); if (lacks(v.f, v.t)) v.f += '~'; /* its typeface is still on the way: until then all of the line in that of the phone, not a mixture */ } return v; }), of = new Map(here.map(b => [b.id, b])), done = new Map();
  const get = id => { const b = of.get(id); if (!b) return null; if (!done.has(id)) { done.set(id, null); /* two that hang on each other: the first one is let go */ done.set(id, place(b)); } return done.get(id); };
  function place(b) {
    const q = { b, i: b.i, u, W: 0, H: 0, size: 0, lines: [], gone: !!b.off }, at = b.at || [0, 0], long = w => Math.min(w < 0 ? 9 : w, ((b.v || Math.abs(b.r || 0) > 45 ? P.h : P.w) / u) - .11) * u + (w < 0 ? w * u + .11 * u : 0);
    if (b.k === 'frame') { const m = b.x * u, g = b.gap && get(b.gap), low = g && !g.gone ? g.y + g.box[1] / 2 : P.y + P.h - m; return Object.assign(q, { x: P.x + m, y: P.y + m, W: P.w - 2 * m, H: low - P.y - m, box: [P.w - 2 * m, low - P.y - m], hole: g && !g.gone ? g : null }); }
    if (b.k === 'rule') { const th = Math.max(1, (b.th || .002) * u); [q.W, q.H] = b.v ? [th, b.w * u] : [b.w * u, th]; } else if (b.k) { q.W = (b.w * u) || P.w; q.H = b.k === 'circle' ? q.W : (b.h * u) || P.h; }
    else if (b.off || !lines(b, q, long(b.w ?? .89), P)) { q.gone = true; q.W = b.fit ? long(b.w ?? .89) : 0; }
    const t = (b.r || 0) * Math.PI / 180, [c, s] = [Math.abs(Math.cos(t)), Math.abs(Math.sin(t))], [W, H] = q.box = [q.W * c + q.H * s, q.W * s + q.H * c], o = b.by ? get(b.by) : null, [px, py] = b.on || [null, 0];
    q.x = (o && px != null ? o.x + px * o.box[0] : P.x + at[0] * P.w) + (b.x || 0) * u - at[0] * W; q.y = (o && py != null ? o.y + py * o.box[1] : P.y + at[1] * P.h) + (b.y || 0) * u - at[1] * H - (lift?.get(b.id) || 0); if (b.k === 'wave' && o && !o.b.k && !o.cjk) q.y += .2 * o.size; /* clear of g, p, y */ if (b.k || q.gone) return q; if (b.v && o && py === 1 && at[1] === 1 && q.y < o.y) q.y = o.y + .006 * u; // a column at the foot of a shorter one: both begin at the same height
    if (o && !b.v && !o.b.v && py === 1 && at[1] === 0) q.y = Math.max(q.y, o.y + o.box[1] + (tail(o) && tail(o) + .014 * u)); if (o && !o.b.k && !b.v && py === 0 && at[1] === 1 && tail(q)) q.y = Math.min(q.y, o.y - tail(q) - .014 * u - H); const k = b.clear && get(b.clear); if (k && !k.gone && q.x + W > k.x && q.x < k.x + k.box[0] && q.y + H > k.y - .02 * u && q.y < k.y + k.box[1]) q.y = Math.min(q.y, k.y - .02 * u - H);
    const m = .012 * u, keep = (v, size, whole) => clamp(v, Math.min(m, whole - size - m), Math.max(m, whole - size - m)); q.x = keep(q.x, W, geo.width); q.y = keep(q.y, H, geo.height); return q; // it stays on the print, wherever it was pushed
  }
  const sets = here.map(b => get(b.id)).filter(q => q && (all || !q.gone)), s = turn < 3 && geo.stamp;
  for (const a of sets) { // two small lines at both ends of a short name: apart, or they would lie on each other
    const ends = (q, x) => q.b.on?.[0] === x && q.b.on[1] === 1 && !q.b.v, c = ends(a, 0) && sets.find(q => q.b.by === a.b.by && ends(q, 1)), gap = .05 * u, need = c ? a.x + a.box[0] + gap - c.x : 0; if (need <= 0 || a.gone || c.gone) continue;
    const m = .055 * u, W = a.box[0] + gap + c.box[0]; a.x = clamp(a.x - need * (done.get(a.b.by).b.at?.[0] || 0), P.x + m, Math.max(P.x + m, P.x + P.w - m - W)); c.x = a.x + W - c.box[0];
  }
  if (s) { // what hangs together goes up together, and then something else may come to lie on the date
    const up = new Map(), root = q => { for (let n = 0; n < 9 && q.b.by && done.get(q.b.by); n++) q = done.get(q.b.by); return q; }; for (const q of sets) { const o = root(q), g = .02 * u, f = sets.find(o => o.hole === q) || q /* a frame runs on at both sides of it */, foot = q.y + q.box[1] + (q.b.k || q.cjk || q.b.v ? 0 : .22 * q.size) /* g, p, y */; if (q.gone || o.b.free === 1 || q.b.free === 1 || /rect|frame/.test(o.b.k) || f.x > s.x + s.w + g || f.x + f.box[0] < s.x - g || q.y > s.y + s.h + g || foot < s.y - g) continue; up.set(o.b.id, Math.max(up.get(o.b.id) || 0, foot - s.y + g)); }
    for (const [id, v] of up.size && lift || []) up.set(id, (up.get(id) || 0) + v); if (up.size) return settle(words, geo, all, up, turn + 1);
  } return sets;
}
/** Lies it really on the block that it belongs on? */ const upon = (q, sets) => { const o = q.b.lies && sets.find(o => o.b.id === q.b.lies), x = q.x + q.box[0] / 2, y = q.y + q.box[1] / 2; return o && x > o.x && x < o.x + o.box[0] && y > o.y && y < o.y + o.box[1] ? o : null; };
/** The part of the picture that no band covers from one side to the other: there the date stands. */
export function bare(words, geo) { let { x, y, w, h } = geo.pic; for (const q of settle(words, geo)) { if (q.b.k !== 'rect') continue; if (q.W >= w * .99 && q.H > .1 * h && q.y + q.H > y + h * .99) h = q.y - y; else if (q.H >= h * .99 && q.x + q.W > x + w * .99) w = q.x - x; } return { x, y, w, h }; }
function lines(b, q, most, P) {
  const key = JSON.stringify([b.t, b.f, b.v, b.s, b.sp, b.lh, b.half, b.fit, b.even, !!b.own, !!b.lead, b.n, b.h, b.z, b.one, b.st, b.pad, most, P.w, P.h]), was = stood.get(key); if (was) { Object.assign(q, was); return true; } // while a finger moves it, and for all who ask in the same moment
  const run = b.v ? column : row, { u } = q, text = linesOf(b.t); let z = b.z || 1; if (!text.length) return false; const least = Math.max(0, ...text.flatMap(pieces).filter(s => !wide(s)).map(s => span(b, s.trim()))); /* its longest word that is not Chinese: rather smaller than torn */ let lh = pitch(b); const F = faceOf(b.f), cjk = text.some(square), up = cjk ? F.top : F.cap, dn = cjk ? F.foot : 0, high = n => (n - 1) * lh + (b.v ? 1 : up + dn), deep = b.h ? b.h * u : (b.v ? P.w : P.h) * .94; let size = b.fit ? b.s * u : Math.max(b.s * u, Math.min(.0225 * P.w, .027 * u)) /* 8 points where the picture is as wide as a phone */, set;
  if (b.fit) {
    const as = t => { const set = t.map(s => run(b, s)), long = Math.max(...set.map(x => x.w), .01); return { set, long, size: Math.min(size, most / long, (b.h ? b.h * u : P.h * .55) / high(t.length)) }; }, large = o => o.size * (cjk ? .85 : F.cap) >= .07 * u; let o = as(text); const all = o.long; // a long title in two or three lines, or it would be tiny
    if (text.length === 1 && (cjk || text[0].includes(' '))) for (let n = 2; (n < 4 || (n < 12 && o.size < .03 * u)) && !large(o); n++) { let t; for (let k = 1.04; k < 1.7 && !(t && t.length <= n); k += .06) t = wrap(b, text[0], Math.max(least, all / n * k)); if (t.length > n) break; const p = as(t); if (p.size > o.size * 1.15) o = p; }
    const { long } = o; set = o.set; size = o.size; if (!b.even && size * long < most * .98 && set.length === 1 && set[0].bits.length > 1) { const free = most / size - set[0].w, gap = free / (set[0].bits.length - 1); if (gap < (cjk ? 3 : .5)) { set[0].bits.forEach((c, i) => { c.x += gap * i; }); set[0].w += free; q.sp = (b.sp || 0) + gap; } }
  } else {
    let t = null, k = 1; const at = (k, n) => { if (k > .4 && least > most / size / k) return null; const w = text.map(s => wrap(b, s, most / size / k)), l = Object.assign(w.flat(), { mark: Math.min(...w.map(x => x.mark)) }); return l.length <= n && high(l.length) * size * k <= deep && l.every(s => span(b, s) * size * k <= most * 1.002) ? l : null; }; for (; k > (b.one || .86) && !(t = at(k, text.length)); k -= .02);
    if (!t) { let n = Math.max(b.n || 3, text.length), low = Math.min(.75, .03 * u / size); const many = () => { if (at(low, n)) return n; if (!b.lead) lh = Math.max(lh, 1.3); /* no longer a title */ for (; low > .01; low *= .8) for (let m = n; m < 16; m++) if (at(low, m)) return m; return n; };
      if (b.own) n = many(); /* what somebody has written may be long: then rather more lines than letters that nobody can read. A band or a strip of paper lets only so many in: there they get smaller */ for (k = 1; k > Math.min(.12, low * .98) && !(t = at(k, n)); k *= .97); for (let j = k * .97; t && j > k * .85; j *= .97) { const l = at(j, n); if (l?.length === t.length && l.mark > t.mark + .2) { t = l; k = j; break; } } /* a little smaller where it breaks much better */ } size *= k; t ||= text; if (z > 1) { const free = (b.v ? P.h : P.w) * .97, room = free / (least * size); if (room > 1 && z > room) z = room * .999; /* no larger than its longest word has room for */ if (t.some(s => span(b, s) * size * z > free)) t = t.flatMap(s => wrap(b, s, free / size / z)); } set = t.map(s => run(b, s));
  }
  size *= z; const st = b.v ? b.st || 0 : 0, long = Math.max(...set.map((l, i) => l.w + i * st)) * size, thick = high(set.length) * size; Object.assign(q, { size, up, lh, lines: set, cjk, st }); [q.W, q.H] = b.v ? [thick, long] : [long, thick];
  if (b.pad) { const [x, y] = pair(b.pad); q.pad = [x * size, y * size]; q.W += 2 * q.pad[0]; q.H += 2 * q.pad[1]; } else q.pad = [0, 0]; if (stood.size > 200) stood.clear(); stood.set(key, { size, up, lh, lines: set, cjk, st, sp: q.sp, W: q.W, H: q.H, pad: q.pad }); return true;
}
/** Where every block lies: { i: its place in the list, b, x, y, w, h: shares of the print, size: of its letters, n: how many lines, lines: as row() and column() give them, sp, lh }, for the fingers and the panels. */
export const spots = (words, geo) => settle(words, geo).map(q => ({ i: q.i, b: words.list[q.i], x: q.x / geo.width, y: q.y / geo.height, w: q.box[0] / geo.width, h: q.box[1] / geo.height, size: q.size / q.u, n: q.lines.length, lines: q.lines, sp: q.sp ?? (q.b.sp || 0), lh: q.lh }));
/** From line to line, in shares of the size: what the block says, or what suits its letters. */
export const pitch = b => b.lh || (b.v ? 1.6 : square(String(b.t ?? '')) ? 1.45 : 1.15);
/** What a block is like in the print it stands in now. */
export const now = (b, geo) => meant(b, shapeOf(geo));
/** What stands together, and so gets the same ink and the same darker edge: above, below, at the side, on the paper. What hangs together counts as one. */
const group = (q, sets, P) => { for (let n = 0; n < 9; n++) { const o = q.b.by && sets.find(o => o.b.id === q.b.by); if (!o || o.b.k) break; q = o; } const y = q.y + q.box[1] / 2; return y > P.y + P.h || y < P.y ? 'paper' : q.b.v && q.box[1] > .35 * P.h ? 'side' : y < P.y + .42 * P.h ? 'top' : 'bottom'; };
/** Before a finger moves a block: it and the words that hang from it stay where they are now, and are free from then on, in a print of every shape. What lies on a band or a circle goes along with it. What stays behind still counts with those it stood with (zone): else the photo and the other words would change with it. */
export function loosen(words, geo, id) {
  const { pic: P } = geo, patch = words.list.find(b => b.id === id)?.k, sets = settle(words, geo, true); for (const q of sets) {
    if (q.b.id !== id && (q.b.k || patch || q.b.by !== id)) continue; const b = words.list[q.i], zone = q.b.zone || group(q, sets, P), [W, H] = q.box, side = (c, size) => c < size * .4 ? 0 : c > size * .6 ? 1 : .5, at = [side(q.x - P.x + W / 2, P.w), side(q.y - P.y + H / 2, P.h)], al = q.b.al ?? q.b.at?.[0] ?? 0;
    for (const k of ['by', 'on', 'clear']) put(b, k); put(b, 'al', al); put(b, 'at', at); put(b, 'free', q.b.id === id ? 1 : 2); put(b, 'zone', q.b.id === id || zone === 'paper' ? undefined : zone); put(b, 'x', (q.x - P.x - at[0] * (P.w - W)) / q.u); put(b, 'y', (q.y - P.y - at[1] * (P.h - H)) / q.u);
  }
}

/* ---------- ink ---------- */
export const WHITE = '#fffdf8', BLACK = '#15130f'; const LIN = Float32Array.from({ length: 256 }, (_, v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), light = (r, g, b) => .2126 * LIN[r] + .7152 * LIN[g] + .0722 * LIN[b], tone = c => light(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))), DARK = c => tone(c) < .2; /** How well one colour stands out from another, 1 .. 21 */ export const apart = (a, b) => { const [x, y] = [tone(a), tone(b)]; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** How light it is under a block, in patches about a tenth wide: [how dark its darkest part is, how light the lighter quarter] of each. low: how much of it counts as the darkest part. see: the finished picture, small: { rgba, width, height, up: its first row is the top one } */
function patches(q, geo, { rgba, width: W, height: H, up }, low = .25) {
  const k = W / geo.width, n = Math.max(1, Math.round(q.box[0] / (.1 * q.u))), m = Math.max(1, Math.round(q.box[1] / (.1 * q.u))), out = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const span = (from, size, whole) => { const a = clamp(Math.floor(from * k), 0, whole - 1); return [a, clamp(Math.ceil((from + size) * k), a + 1, whole)]; }, [x0, x1] = span(q.x + q.box[0] * i / n, q.box[0] / n, W), [y0, y1] = span(q.y + q.box[1] * j / m, q.box[1] / m, H), l = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = ((up ? y : H - 1 - y) * W + x) * 4; l.push(light(rgba[o], rgba[o + 1], rgba[o + 2])); } l.sort((a, b) => a - b); out.push([l[l.length * low | 0], l[l.length * 3 >> 2]]);
  } return out;
}
/** Can ink of that tone be read there? 1: just so. a: how much the picture is darkened first, miss: the share of the patches that does not count */
const legible = (cells, need, L, a = 0, miss = .12) => { const v = cells.map(([lo, hi]) => (Math.max(L, hi * (1 - a) ** 2.2) === L ? (L + .05) / (hi * (1 - a) ** 2.2 + .05) : (lo * (1 - a) ** 2.2 + .05) / (L + .05) / 1.8 /* dark letters on something dark are harder to read than the numbers say */) / need).sort((x, y) => x - y); return v[Math.floor(v.length * miss)]; };
/**
 * Which ink the words get: what stands together (above, below, at the side, on the paper) gets the same. White, unless it is too bright there; black only where nothing dark is in its way. Where white is hard to read the edge of the picture gets a little darker, as if it
 * had been burnt in, and where that is not enough the letters a soft rim. What a finger has put somewhere is looked at by itself.
 * -> { list: [{ ink, zone, glow }], one for each block, veils: { zone: 0..1 } }
 */
export function inks(words, geo, see) {
  const P = geo.pic, zones = {}, list = words.list.map(() => ({ ink: words.ink || WHITE, zone: '', glow: false })), veils = {}, free = q => !q.b.c || q.b.c === 'ink' || q.b.c === 'back'; if (!see) return { list, veils }; const sets = settle(words, geo), lying = q => upon(q, sets);
  const seen = (q, c) => legible([[q.x, q.y, q.W, 0], [q.x, q.y, 0, q.H], [q.x + q.W, q.y, 0, q.H]].flatMap(([x, y, w, h]) => patches({ x, y, box: [w, h], u: q.u }, geo, see)), 1.7, tone(c)) >= 1; // a frame, in that colour
  for (const q of sets) { if (q.b.k || lying(q)) continue; const at = group(q, sets, P); list[q.i].zone = q.b.free === 1 ? 'free ' + q.b.id : at === 'paper' ? at : q.b.zone || at; (zones[list[q.i].zone] ||= []).push(q); }
  for (const [zone, all] of Object.entries(zones)) {
    const on = all.map(q => ({ q, cells: patches(q, geo, see, zone === 'side' ? .25 : .1), need: q.size < .055 * q.u ? 3 : 2 })), least = (of, f) => Math.min(9, ...of.map(f)), auto = on.filter(o => free(o.q)), bare = on.filter(o => !o.q.b.bg), loud = bare.some(o => !free(o.q)), most = zone === 'paper' || zone.startsWith('free') /* put there by hand: the picture stays as it is */ ? 0 : zone === 'side' ? .12 : loud ? .42 : .3;
    const read = (c, a, miss) => least(auto, o => legible(o.cells, o.need, tone(c), a, miss)), white = read(WHITE), clear = read(BLACK, 0, .04), ink = words.ink || (loud || white >= .85 || clear < .9 || sets.some(f => f.b.gap && all.some(q => q.b.id === f.b.gap) && !seen(f, BLACK)) ? WHITE : BLACK), of = o => tone(free(o.q) ? ink : o.q.b.c), pale = bare.filter(o => of(o) > .2); let a = 0; while (a < most && least(pale, o => legible(o.cells, o.need, of(o), a)) < 1) a += .02; if (a) veils[zone] = a;
    for (const o of on) Object.assign(list[o.q.i], { ink, glow: !o.q.b.bg && zone !== 'paper' && of(o) > .2 && (o.q.size < .048 * o.q.u /* small print always: on something dark nobody sees it */ || legible(o.cells, o.need, of(o), a) < 1) });
  } for (const q of sets) if (q.b.gap) { const w = words.list.findIndex(b => b.id === q.b.gap), c = w < 0 ? WHITE : list[w].ink, good = seen(q, c); Object.assign(list[q.i], { ink: good || words.ink ? c : WHITE, glow: !good }); } // a frame has the ink of the word in its lower edge, where that can be seen
  return { list, veils };
}

/* ---------- painting ---------- */
/** Paints the blocks that lie behind the subject (deep) or in front of it. g: a clear canvas of the size of the print, tint: what inks() has given, back: which of them really lie behind it (`who` of behind()), true: all that should. -> was there anything to paint? */
export function paintWords(g, geo, words, { deep = false, tint = null, back = null } = {}) {
  const all = settle(words, geo), sets = all.filter(q => !!(q.b.deep && (back === true || back?.includes(q.i))) === deep); if (!sets.length) return false; if (!deep && tint && !back?.length) veil(g, geo, all, tint); sets.sort((a, b) => (/rect|circle/.test(a.b.k) ? 0 : 1) - (/rect|circle/.test(b.b.k) ? 0 : 1));
  for (const q of sets) { const { b } = q, { ink, glow } = tint?.list[q.i] || { ink: words.ink || WHITE }, o = upon(q, all), plain = b.lies && !o ? 'ink' : b.c, under = b.bg || o?.b.c, colour = c => !c || c === 'ink' ? ink : c === 'back' ? DARK(under && under !== 'ink' ? under : ink) ? WHITE : BLACK : c; g.save(); one(g, q, plain, colour, b.glow || (glow ? b.k ? [.02, .4] : q.size < .048 * q.u ? [.012, .8, 2] : [Math.min(.03, q.size / q.u * .35), .45] : null)); g.restore(); } return true;
}
/** Where some of the words lie behind the subject, the darker edge goes under them, on a sheet of its own: over them it would make them grey. */ export const shade = (g, geo, words, tint) => veil(g, geo, settle(words, geo), tint);
/** The edge of the picture where the words are, a little darker. */
function veil(g, geo, all, { list, veils }) {
  const P = geo.pic, u = Math.min(P.w, P.h), soft = .22 * u, dark = a => `rgba(14,12,10,${a.toFixed(3)})`; g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip(); for (const [zone, a] of Object.entries(veils)) {
    const on = all.filter(q => list[q.i]?.zone === zone && !q.b.bg); if (!on.length) continue; if (zone === 'side') { g.fillStyle = dark(a); g.fillRect(P.x, P.y, P.w, P.h); continue; }
    const top = zone === 'top', far = top ? Math.max(...on.map(q => q.y + q.box[1])) : Math.min(...on.map(q => q.y)), from = top ? P.y : P.y + P.h, to = top ? far + soft : far - soft, f = g.createLinearGradient(0, from, 0, to); f.addColorStop(0, dark(a)); f.addColorStop(clamp((far - from) / (to - from), 0, 1), dark(a * .85)); f.addColorStop(1, dark(0)); g.fillStyle = f; g.fillRect(P.x, P.y, P.w, P.h);
  } g.restore();
}
function one(g, q, c, colour, glow) {
  const { b, u, W, H, size } = q; let { x, y } = q; g.fillStyle = g.strokeStyle = colour(c); const shade = on => { g.shadowColor = on ? `rgba(0,0,0,${glow[1]})` : 'transparent'; g.shadowBlur = on ? glow[0] * u : 0; };
  if (b.k === 'frame') { const t = Math.max(1, (b.th || .0024) * u), o = q.hole, m = (b.w || .022) * u; if (o) { g.beginPath(); g.rect(0, 0, 1e5, 1e5); g.rect(o.x - m, o.y - m, o.box[0] + 2 * m, o.box[1] + 2 * m); g.clip('evenodd'); } if (glow) shade(true); g.lineWidth = t; g.strokeRect(x, y, W, H); return; }
  if (b.k === 'rule' || b.k === 'rect') { g.fillRect(x, y, W, H); return; } if (b.k === 'circle') { g.beginPath(); g.arc(x + W / 2, y + H / 2, W / 2, 0, 7); g.fill(); return; }
  if (b.k === 'wave') { if (glow) shade(true); g.lineWidth = (b.th || .005) * u; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60; g.lineTo(x + W * t, y + H / 2 + Math.sin(t * 9.5 + .4) * H * .3 * (1 - t * .5) - t * H * .5); } g.stroke(); return; }
  if (b.r) { g.translate(x + q.box[0] / 2, y + q.box[1] / 2); g.rotate(b.r * Math.PI / 180); x = -W / 2; y = -H / 2; } if (b.bg) { g.fillStyle = colour(b.bg); g.fillRect(x, y, W, H); g.fillStyle = colour(c); }
  const F = faceOf(b.f), [mx, my] = q.pad, al = b.al ?? b.at?.[0] ?? 0; g.font = F.css(size); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; if ('fontKerning' in g) g.fontKerning = 'normal'; if (glow) { shade(true); for (let i = glow[2] || 1; i--;) letters(); shade(false); } letters(); // once more without it, or the shadow of each letter would lie on the one before
  function letters() {
    if (F.bold) { g.lineWidth = F.bold * size; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle; } const say = (t, px, py) => { if (t[0] === '―' && t[1]) { for (let k = 0; k < t.length; k++) { say('―', px + k * size, py); if (k) say('―', px + (k - .5) * size, py); } return; } /* several dashes are one line, and most fonts leave a gap between them */ g.fillText(t, px, py); if (F.bold) g.strokeText(t, px, py); }, mid = (F.top - F.foot) / 2; // from the middle of a square character down to the line it stands on
    if (!b.v) return q.lines.forEach((l, i) => { const lx = x + mx + (W - 2 * mx - l.w * size) * al, ly = y + my + (q.up + i * q.lh) * size; for (const c of l.bits) if (c.t.trim()) say(c.t, lx + c.x * size, q.cjk && !wide(c.t) ? ly - .03 * size : ly); });
    q.lines.forEach((l, i) => { const cx = x + W - mx - size / 2 - i * q.lh * size, top = y + my + i * q.st * size;
      for (const c of l.bits) { const cy = top + (c.x + (c.n || 1) / 2) * size, up = F.up?.(c.t);
        if (c.side) { g.save(); g.translate(cx, top + c.x * size); g.rotate(Math.PI / 2); for (const k of c.side.bits) if (k.t.trim()) say(k.t, k.x * size, F.cap / 2 * size); g.restore(); continue; }
        if (up) { say(up, cx - size / 2, cy + mid * size); continue; } // the font has a form of its own for columns
        const w = em(b.f, c.t); if (c.pair) { g.save(); g.translate(cx, cy); g.scale(Math.min(1, .96 / w), 1); say(c.t, -w * size / 2, F.cap / 2 * size); g.restore(); continue; }
        if (c.turn) { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 2); if ('ー～〜'.includes(c.t)) g.scale(1, -1); say(c.t, -w * size / 2, mid * size); g.restore(); continue; }
        const off = STOP.includes(c.t) && F.low ? .6 : SMALL.includes(c.t) ? .1 : 0; say(c.t, cx + (off - w / 2) * size, cy + (mid - off) * size); } });
  }
}

/* ---------- behind the subject ---------- */
/**
 * At which depth do words stand that lie behind the subject? disp: how near everything is, 0 .. top, dw x dh; box: where the words are, in shares of the photo.
 * -> { from, to: something nearer than that covers them, softly in between; at: the depth they stand at } or null: nothing there stands out from what lies behind it
 */
export function gapAt(disp, dw, dh, box, top = 1) {
  const N = 64, H = new Float64Array(N), g = box.h * .35, x0 = Math.max(0, Math.floor(box.x * dw)), x1 = Math.min(dw, Math.ceil((box.x + box.w) * dw)), y0 = Math.max(0, Math.floor((box.y - g) * dh)), y1 = Math.min(dh, Math.ceil((box.y + box.h + g) * dh)); let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { H[Math.min(N - 1, disp[y * dw + x] / top * N | 0)]++; n++; } if (n < 50) return null;
  const all = H.reduce((s, v, i) => s + v * (i + .5), 0); let W = 0, M = 0, best = -1, a = 0, b = 0; // the split that parts the near from the far best (Otsu)
  for (let i = 0; i < N - 1; i++) { W += H[i]; M += H[i] * (i + .5); const p = W / n; if (p < .02 || p > .985) continue; const m1 = M / W, m2 = (all - M) / (n - W), v = p * (1 - p) * (m2 - m1) ** 2; if (v > best) { best = v; a = m1; b = m2; } } if (best < 0) return null;
  const S = Array.from(H, (_, i) => { let s = 0, w = 0; for (let j = -2; j <= 2; j++) if (H[i + j] !== undefined) { s += H[i + j] * (3 - Math.abs(j)); w += 3 - Math.abs(j); } return s / w; }); let low = Infinity, at = 0; for (let i = Math.ceil(a + .25 * (b - a)); i <= Math.floor(a + .8 * (b - a)); i++) if (S[i] < low * .98) { low = S[i]; at = i + .5; } if (low === Infinity) return null; // the emptiest place between them
  const wide = (from, to, m) => { let s = 0, w = 0; for (let i = 0; i < N; i++) if (i + .5 >= from && i + .5 < to) { s += H[i] * (i + .5 - m) ** 2; w += H[i]; } return Math.sqrt(s / (w || 1)); };
  if ((b - a) / (wide(0, at, a) + wide(at, N, b) + 1.5) < 2 || low > .1 * Math.max(...S.slice(Math.floor(at)))) return null; const r = clamp(.3 * (b - a) / N, .035, .12); return { from: at / N - r, to: at / N + r, at: (a + .5 * (b - a)) / N };
}
/** The place of every letter of a block: [left, right, top, bottom] */
const signsOf = q => { const { b, size } = q, [mx, my] = q.pad, al = b.al ?? b.at?.[0] ?? 0; return q.lines.flatMap((l, i) => l.bits.map((c, k) => { const from = c.x * size, to = (l.bits[k + 1]?.x ?? l.w) * size, x = q.x + mx + (q.W - 2 * mx - l.w * size) * al, y = q.y + my; return !c.t.trim() ? null : b.v ? [q.x + q.W - mx - size - i * q.lh * size, q.x + q.W - mx - i * q.lh * size, y + i * q.st * size + from, y + i * q.st * size + to] : [x + from, x + to, y + i * q.lh * size, y + (i * q.lh + q.up) * size]; }).filter(Boolean)); };
/** Where a point of the print lies in the photo, 0..1 */
const photo = ({ pic: P }, { crop: c, F, w, h }) => [x => (c.cx + ((x - P.x) / P.w * 2 - 1) * c.hw) * F / w + .5, y => (c.cy + ((y - P.y) / P.h * 2 - 1) * c.hh) * F / h + .5];
/**
 * Have the words that shall lie behind the subject really something in front of them, and can they still be read? near: { d, dw, dh } from depth/single.js.
 * -> what gapAt() says and who: the places of those blocks in the list, or null. The others are painted in front.
 */
export function behind(words, geo, plan, near) {
  let sets = settle(words, geo).filter(q => q.b.deep); if (!sets.length) return null; const [X, Y] = photo(geo, plan), split = () => { const x = X(Math.min(...sets.map(q => q.x))), y = Y(Math.min(...sets.map(q => q.y))); return gapAt(near.d, near.dw, near.dh, { x, y, w: X(Math.max(...sets.map(q => q.x + q.box[0]))) - x, h: Y(Math.max(...sets.map(q => q.y + q.box[1]))) - y }); };
  let gap = split(); if (!gap && sets.some(q => q.b.deep > 1) && !(sets = sets.filter(q => q.b.deep > 1), gap = split())) return null; if (!gap) return null; // there is one depth for all of them: if need be, for those that somebody has put there
  const W = 160, k = W / geo.width, H = Math.round(geo.height * k), g = sheet(W, H).getContext('2d', { willReadFrequently: true }); g.scale(k, k); paintWords(g, geo, words, { deep: true, back: sets.map(q => q.i) }); const a = g.getImageData(0, 0, W, H).data, mid = (gap.from + gap.to) / 2;
  const hid = (x0, x1, y0, y1) => { let all = 0, gone = 0; for (let j = Math.max(0, Math.floor(y0 * k)); j < Math.min(H, y1 * k); j++) for (let i = Math.max(0, Math.floor(x0 * k)); i < Math.min(W, x1 * k); i++) { const v = a[(j * W + i) * 4 + 3]; if (!v) continue; all += v; if (near.d[clamp(Y((j + .5) / k) * near.dh | 0, 0, near.dh - 1) * near.dw + clamp(X((i + .5) / k) * near.dw | 0, 0, near.dw - 1)] > mid) gone += v; } return all ? gone / all : 0; };
  const who = sets.filter(q => { // the first letter has to be there, or it is another word; of the others some may be hidden (fewer where somebody has written it), but no Chinese character
    const all = hid(q.x, q.x + q.box[0], q.y, q.y + q.box[1]); if (q.b.deep > 1) return all > .004 && all < .94; if (all > .52) return false; if (q.b.r) return true;
    const l = signsOf(q).map(b => hid(...b)); return l.length < 2 || (l[0] <= (q.cjk ? .3 : .4) && (q.cjk ? !l.some(v => v > .66) : l.filter(v => v > .7).length <= (q.b.own ? .34 : .5) * l.length)); }).map(q => q.i); return who.length ? { ...gap, who } : null;
}
/** A whole print on a small canvas c: the picture and the words on it, those behind the subject really behind it. see: as for inks(), depth: { plan, near } or null */
export function card(c, picture, geo, words, see, depth) {
  c.width = geo.width; c.height = geo.height; const g = c.getContext('2d'); g.drawImage(picture, 0, 0, geo.width, geo.height); if (!words) return; const tint = inks(words, geo, see), back = depth && behind(words, geo, depth.plan, depth.near);
  if (back) {
    shade(g, geo, words, tint); const o = sheet(geo.width, geo.height), k = o.getContext('2d', { willReadFrequently: true }); if (paintWords(k, geo, words, { deep: true, tint, back: back.who })) {
      const { d, dw, dh } = depth.near, [X, Y] = photo(geo, depth.plan), im = k.getImageData(0, 0, geo.width, geo.height), a = im.data; for (let y = 0; y < geo.height; y++) for (let x = 0; x < geo.width; x++) {
        const o = (y * geo.width + x) * 4 + 3; if (!a[o]) continue; const u = clamp(X(x + .5) * dw - .5, 0, dw - 1.001), v = clamp(Y(y + .5) * dh - .5, 0, dh - 1.001), i = u | 0, j = v | 0, s = u - i, t = v - j, z = (d[j * dw + i] * (1 - s) + d[j * dw + i + 1] * s) * (1 - t) + (d[(j + 1) * dw + i] * (1 - s) + d[(j + 1) * dw + i + 1] * s) * t, r = clamp((z - back.from) / (back.to - back.from), 0, 1); a[o] *= 1 - r * r * (3 - 2 * r);
      } k.putImageData(im, 0, 0); g.drawImage(o, 0, 0);
    }
  } paintWords(g, geo, words, { tint, back: back?.who });
}
