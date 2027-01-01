// 晃片: the film that suits this hour, one tap to the camera page on the web with that film loaded, and every other film one tap away.
const SITE = "https://willywangstudio.github.io/wigglegram/"; // the camera page. No app owns this address, so the phone's browser opens it. It reads only a plain #name
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const box = (x, y, w, h, ...kids) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", offset: { x, y } }, kids);
const mix = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const deep = c => [1, 3, 5].reduce((n, i) => n + parseInt(c.slice(i, i + 2), 16), 0) < 330;

// id on the page, name, what it is good for, on the wrapper, wrapper, its shape, letters, kind of shape, ground and ink by day, by night, key and its letters (then those by night)
const FILMS = [
  ["noon", "午後金", "暖黃日光", "200", "#E0A03A", "#FDF0CF", "#5C2F0C", "sun", "#FFD98A", "#4A2508", "#3D2206", "#FFE7BD", "#E0A03A", "#3F1E05"],
  ["holiday", "豔陽", "晴天首選", "400", "#D03E1B", "#FFCF45", "#FFFFFF", "split", "#FFCF45", "#5A1A08", "#4F1A0A", "#FFDFA0", "#CF3D1A", "#FFFFFF"],
  ["skin", "柔膚", "拍人用它", "400", "#F1DCCF", "#B9735F", "#FFF6F0", "band", "#E8B8A3", "#4A2118", "#47261D", "#F8DFD4", "#F1DCCF", "#6B3527"],
  ["mint", "薄荷", "清透偏亮", "400", "#BFE3D6", "#FFFFFF", "#1F6B59", "disc", "#7FD1B9", "#0C3B30", "#0F3A30", "#D5F2E8", "#BFE3D6", "#165243"],
  ["shade", "青影", "街景用它", "400", "#1C7664", "#0C4A44", "#E6F7EE", "split", "#0B3F3A", "#E6F7EE", "#0B3F3A", "#E6F7EE", "#1C7664", "#FFFFFF"],
  ["lamp", "夜燈", "夜拍專用", "800", "#152038", "#FF5B3A", "#FFFFFF", "halo", "#2A3E72", "#FFFFFF", "#2A3E72", "#FFFFFF", "#152038", "#FFFFFF", "#33497F", "#FFFFFF"],
  ["vivid", "濃彩", "花和藍天", "50", "#0F7B6C", "#F2476A", "#FFFFFF", "stripes", "#FFB9C8", "#5E0F24", "#4D1426", "#FFD9E1", "#D42F54", "#FFFFFF"],
  ["clear", "清冽", "天空白牆", "100", "#EAF1F7", "#3A78BD", "#FFFFFF", "band", "#9CCBF2", "#0C2D4F", "#123456", "#DCECFB", "#CFE2F3", "#1D4A7A"],
  ["flash", "即可拍", "派對閃光", "800", "#28282B", "#F4E04D", "#1A1A1A", "band", "#F4E04D", "#1A1A1A", "#3B360A", "#FFF3A6", "#28282B", "#F4E04D", "#4A4A50", "#F4E04D"],
  ["expired", "過期", "褪色偏紫", "?", "#BDA581", "#8A4456", "#4A2130", "half", "#D9B7C4", "#4A2130", "#3F1F2B", "#F3DFE6", "#BDA581", "#3E1A27"],
  ["instant", "快照", "柔霧相紙", "", "#F6F3EA", "#6F8F93", "#6F8F93", "frame", "#9DBDC1", "#17363A", "#213B3F", "#DDECEE", "#E4DDC8", "#35555A"],
  ["street", "街頭黑白", "反差俐落", "400", "#E7E4DD", "#161616", "#161616", "edge", "#BFBFBC", "#161616", "#333333", "#F2F2F0", "#DAD7CF", "#161616"],
  ["push", "粗粒黑白", "暗處也拍", "3200", "#19191B", "#EFEEEA", "#EFEEEA", "half", "#E9E8E4", "#19191B", "#3A3A3C", "#EFEEEA", "#19191B", "#FFFFFF", "#4A4A4E", "#FFFFFF"],
  ["silver", "留銀", "冷峻金屬", "Ag", "#8D9398", "#C8CDD1", "#15181B", "split", "#D3D8DC", "#15181B", "#2D3236", "#E6EAED", "#8D9398", "#0E1012"],
  ["haze", "紫霧", "綠樹變紫", "400", "#6B46A8", "#C7AEF0", "#FFFFFF", "sun", "#D4C0F7", "#2E1655", "#2F1A58", "#E9DEFC", "#6B46A8", "#FFFFFF"],
  ["ccd", "冷白", "冷白銳利", "CCD", "#D3DBE0", "#2F5F8F", "#FFFFFF", "band", "#9EBFDA", "#10283F", "#1B3854", "#DFEAF3", "#D3DBE0", "#1B4166"],
].map(([id, name, use, n, a, b, t, w, g, ink, gd, inkd, k, kt, kd = k, ktd = kt]) => ({
  id: "film-" + id, name, use, n, a, b, t, w, fill: { light: k, dark: kd }, on: { light: kt, dark: ktd },
  ground: { light: g, dark: gd }, ink: { light: ink, dark: inkd }, soft: { light: mix(g, ink, 0.86), dark: mix(gd, inkd, 0.8) },
  metal: { light: deep(g) ? "#B9BDC4" : "#3B3D41", dark: "#B9BDC4" }, strip: { light: deep(g) ? "#A9765F" : "#4B2F25", dark: "#A9765F" },
}));
// Film, rhythm and frame in one: the ready-made sets of the page.
const SETS = [["set-four", "四鏡頭", "#D9822B", "#2B1705"], ["set-party", "派對", "#C9203E", "#FFFFFF"], ["set-print", "相紙", "#E4DDC8", "#35555A"], ["set-sprocket", "齒孔", "#1B1512", "#F0A04A", "#4A3A30", "#FFC27D"],
  ["set-night", "夜街", "#101A30", "#FFFFFF", "#33497F", "#FFFFFF"], ["set-zine", "小誌", "#DAD7CF", "#161616"], ["set-drawer", "舊片", "#A98D68", "#2A1410"], ["set-y2k", "千禧", "#B9C7D2", "#1E3A52"],
].map(([id, name, k, kt, kd = k, ktd = kt]) => ({ id, name, fill: { light: k, dark: kd }, on: { light: kt, dark: ktd } }));
const WAYS = [["mode-one", "單張", "camera"], ["mode-many", "多張", "images"], ["mode-clip", "影片", "video-camera"]].map(([id, name, icon]) => ({ id, name, icon }));

// The light of the hour and its film. The last one began the evening before.
const SLOTS = [[5, "清晨", "mint"], [9, "白天", "holiday"], [15, "午後", "noon"], [18, "晚上", "lamp"], [23, "深夜", "push"]];
const slotOf = now => { const h = new Date(now).getHours(); return SLOTS.findLastIndex(s => h >= s[0]) + (h < 5 ? SLOTS.length : 0); };
const AUTO = "看時間換";
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
function now(ctx) {
  const slot = slotOf(ctx.now), own = FILMS.findIndex(f => f.name === settingsOf(ctx).option), base = own >= 0 ? own : FILMS.findIndex(f => f.id === "film-" + SLOTS[slot][2]);
  const step = ctx.state.slot === slot ? ctx.state.step : 0;
  return { film: FILMS[(base + step) % FILMS.length], label: step ? "換這捲" : own >= 0 ? "裝好這捲" : SLOTS[slot][1] + "用這捲" };
}

/* ---------- the canister: 58 x 78 units, its film pulled out to the right ---------- */
const R = (x, y, w, h, r = 0) => r ? [["M", x + r, y], ["L", x + w - r, y], ["Q", x + w, y, x + w, y + r], ["L", x + w, y + h - r], ["Q", x + w, y + h, x + w - r, y + h], ["L", x + r, y + h], ["Q", x, y + h, x, y + h - r], ["L", x, y + r], ["Q", x, y, x + r, y], ["Z"]] : [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
const O = (x, y, r) => [["M", x + r, y], ["A", x, y, r, 0, 360], ["Z"]];
const SHAPE = {
  band: [[R(8, 27, 40, 22)]], split: [[[["M", 8, 13], ["L", 48, 13], ["L", 48, 25], ["L", 8, 43], ["Z"]]]], stripes: [[[...R(8, 19, 40, 4), ...R(8, 27, 40, 4), ...R(8, 35, 40, 4)]]], half: [[R(8, 40, 40, 28)]], edge: [[R(8, 13, 6, 55)]],
  disc: [[O(28, 40.5, 18.5)]], halo: [[O(28, 32.5, 16), 0.28], [O(28, 32.5, 11.5), 0.55], [O(28, 32.5, 7.5)]], sun: [[[["M", 10, 68], ["A", 28, 62, 19, 161.6, 378.4], ["Z"]]]],
  frame: [[R(14, 20, 28, 30)], [[["M", 14, 50], ["L", 14, 38], ["L", 22, 29], ["L", 30, 38], ["L", 35, 33], ["L", 42, 41], ["L", 42, 50], ["Z"]], 0.45, "#FFFFFF"]],
};
const TEXT_Y = { half: 27, stripes: 54, sun: 28, split: 55, halo: 58.5, disc: 40.5 };
function canister(f, x, y, k, font, pull) {
  const W = 50 + pull / k, H = 78, unit = d => d.map(([c, ...v]) => [c, ...(c === "A" ? [v[0] / W, v[1] / H, v[2] / Math.min(W, H), v[3], v[4]] : v.map((n, i) => n / (i % 2 ? H : W)))]);
  const paint = (d, fill) => Path({ d: unit(d), fill, width: W * k, height: H * k }), long = W - 50, holes = Array.from({ length: Math.floor(long / 6.4) + 1 }, (_, i) => 53.5 + i * 6.4);
  const film = [...R(49, 17, long + 1, 4), ...R(49, 25.4, long + 1, 18.6), ...R(49, 20, 4.5, 6), ...holes.flatMap(at => at + 3.4 < W ? R(at + 3.4, 20, Math.min(3, W - at - 3.4), 6) : [])];
  return ZStack({ align: "topLeading", width: W * k, height: H * k, frameAlign: "topLeading", offset: { x, y }, label: "底片罐" + (/^\d+$/.test(f.n) ? "，感光度 " + f.n : "") },
    paint(film, f.strip), paint([...R(20.5, 1, 15, 9, 2), ...R(20.5, 70, 15, 7, 1.5)], f.metal), paint(R(46, 14, 6.5, 53, 1.5), mix(f.a, "#000000", 0.45)), paint(R(8, 13, 40, 55), f.a),
    SHAPE[f.w].map(([d, o = 1, c = f.b]) => paint(d, o < 1 ? { color: c, opacity: o } : c)), paint([...R(6, 8, 44, 6.5, 2), ...R(6, 67, 44, 6.5, 2)], f.metal),
    f.n ? Text(f.n, { font: f.n.length < 4 ? font : k > 1.5 ? 20 : 13, weight: "bold", color: f.t, lineLimit: 1, width: 40 * k, height: 36, offset: { x: (f.w === "edge" ? 11 : 8) * k, y: (TEXT_Y[f.w] ?? 38) * k - 18 } }) : null);
}

/* ---------- controls ---------- */
// The keys leave no gap: the room around each one is part of it, up to the rim of 8 that no key may take. A tap beside them all would open Claude, not the web page.
const url = id => SITE + "#" + id;
const pad = (top, trailing, bottom, leading) => ({ top, trailing, bottom, leading });
const shoot = (f, below) => Link(url(f.id), { label: "用" + f.name + "拍攝", padding: pad(4, 4, below, 8) }, HStack({ spacing: 8, height: 36, maxWidth: "infinity", padding: { horizontal: 14 }, clip: "capsule", background: f.ink }, Circle({ fill: "#FF4F2E", width: 12, height: 12 }), Text("拍攝", { font: 15, weight: "semibold", color: f.ground, lineLimit: 1 })));
const quiet = (id, text, f, right) => Link(url(id), { padding: pad(4, right, 16, 4) }, HStack({ height: 36, fixedSize: true, padding: { horizontal: 14 }, clip: "capsule", border: { color: { color: f.ink, opacity: 0.28 }, width: 1 } }, Text(text, { font: 15, weight: "semibold", color: f.ink, lineLimit: 1 })));
const next = (f, right, below) => Button({ action: "next", label: "換一捲底片", padding: pad(4, right, below, 4) }, Icon("caret-right", { font: 17, weight: "semibold", color: f.ink, width: 36, height: 36, border: { color: { color: f.ink, opacity: 0.28 }, width: 1 }, clip: "circle" }));
/** The words and the canister are a key too: it opens the page with that film. */
const face = (f, w, h, ...kids) => box(8, 8, w, h, Link(url(f.id), ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading" }, kids)));
/** [t, r, b, l]: the room around the grid. Two keys are 8 apart, and each has half of that. */
const grid = (items, columns, w, [t, r, b, l], key) => { const rows = Math.ceil(items.length / columns), width = (w - l - r - 8 * (columns - 1)) / columns;
  return VStack({ spacing: 0 }, Array.from({ length: rows }, (_, y) => HStack({ spacing: 0 }, items.slice(y * columns, y * columns + columns).map((it, x) => Link(url(it.id), { padding: pad(y ? 4 : t, x < columns - 1 ? 4 : r, y < rows - 1 ? 4 : b, x ? 4 : l) }, key(it, width)))))); };
const keys = (items, columns, w, height, room, font = 13) => grid(items, columns, w, room, (f, width) => HStack({ width, height, background: f.fill, cornerRadius: 10 }, Text(f.name, { font, weight: "semibold", color: f.on, lineLimit: 1 })));
const words = (f, label, font, spacing) => VStack({ align: "leading", spacing }, Text(label, { font: 15, color: f.soft, lineLimit: 1 }), Text(f.name, { font: font > 20 || f.name.length < 4 ? font : 17, weight: "bold", color: f.ink, lineLimit: 1, accentable: true }), Text(f.use, { font: 15, color: f.soft, lineLimit: 1 }));

const INK = { light: "#1A1A1A", dark: "#EFEFEF" }, SOFT = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, PAPER = { light: "#FFFFFF", dark: "#1F1F1F" }, WELL = { light: "#F1F1F1", dark: "#2F2F2F" };
/** Words, canister and buttons: all of small, the left of medium. On some iPhones medium is up to 2 pt taller than 162: the keys take that too. */
const side = (f, w, h, right, can, text) => [face(f, w, 98, can, box(12, 12, w - 44, 82, text)), box(8, 106, w, h - 114, HStack({ spacing: 0, width: w }, shoot(f, h - 154), next(f, right, h - 154)))];
/** The colored top of the tall and wide sizes. */
const top = (f, label, w, h, k, right) => [Rectangle({ fill: f.ground, width: w, height: h }), face(f, w - 24 + right, h - 64, canister(f, w - 58 * k - 56, 6, k, k > 1.5 ? 28 : 20, 48 + 8 * k), box(12, 12, w - 140, 92, words(f, label, 34, 6))),
  box(8, h - 56, w - 24 + right, 56, HStack({ spacing: 0, width: w - 24 + right }, shoot(f, 16), quiet("mode-sweep", "掃拍", f, 4), quiet("roll", "底片匣", f, right)))];
const ways = (w, room) => grid(WAYS, 3, w, room, (m, width) => VStack({ spacing: 6, width, height: 64, background: WELL, cornerRadius: 16 }, Icon(m.icon, { font: 17, color: INK }), Text(m.name, { font: 13, weight: "semibold", color: INK, lineLimit: 1 })));
const head = (text, x, y, w, left) => box(x, y, w, 32, Link(url("sets"), ZStack({ align: "topLeading", width: w, height: 32, frameAlign: "topLeading" }, Text(text, { font: 13, color: SOFT, lineLimit: 1, offset: { x: left, y: 10 } }))));

widget = {
  layout: 2,
  settings: { option: { title: "底片", type: "list", choices: [AUTO, ...FILMS.map(f => f.name)], default: AUTO } },
  initialState: { slot: -1, step: 0 }, refreshMinutes: 360,
  actions: { next(ctx) { const slot = slotOf(ctx.now), s = ctx.state; s.step = s.slot === slot ? (s.step + 1) % FILMS.length : 1; s.slot = slot; } },
  timeline(ctx) { const d = new Date(ctx.now); return SLOTS.map(([h]) => ({ at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getHours() >= h ? 1 : 0), h).getTime(), state: {} })).sort((a, b) => a.at - b.at); },
  leftOut: { large: ["next"], extraLarge: ["next"] }, // every film has its own key there
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const { film: f, label } = now(ctx), w = ctx.width, h = ctx.height, small = ctx.family === "small", paper = small ? f.ground : PAPER;
    const root = (...kids) => ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading", fullBleed: true, padding: 0, containerBackground: { linear: [paper, paper] }, tint: small ? f.ink : INK, color: small ? f.ink : INK }, kids);
    if (small) return root(side(f, w - 16, h, 8, canister(f, 82, 8, 0.94, 15, 25), words(f, label.replace("用這捲", "這捲"), 20, 4)));
    if (ctx.family === "medium") return root(Rectangle({ fill: f.ground, width: 200, height: h }), side(f, 192, h, 16, canister(f, 126, 10, 0.94, 15, 19), words(f, label, 28, 6)),
      box(200, 8, w - 208, h - 16, keys([["skin", "拍人"], ["vivid", "風景"], ["flash", "派對"]].map(([id, what]) => { const x = FILMS.find(x => x.id === "film-" + id); return { ...x, name: what + "・" + x.name }; }), 1, w - 208, (h - 48) / 3, [8, 8, 8, 12], 15)));
    if (ctx.family === "large") return root(top(f, label, w, 174, 1.16, 8), box(8, 174, w - 16, h - 182, keys(FILMS, 4, w - 16, (h - 226) / 4, [12, 8, 8, 8])));
    if (ctx.family === "extraLarge") return root(top(f, label, w, 174, 1.16, 8), box(8, 174, w - 16, 176, keys(FILMS, 4, w - 16, 35, [12, 8, 0, 8])), head("套版", 8, 350, w - 16, 12), box(8, 382, w - 16, 85, keys(SETS, 4, w - 16, 35, [0, 8, 7, 8])), box(8, 467, w - 16, h - 475, ways(w - 16, [7, 8, h - 546, 8])));
    const half = w / 2; // extraWide
    return root(top(f, label, half, 262, 2, 16), box(8, 262, half - 8, h - 270, ways(half - 8, [16, 16, h - 350, 8])), box(half, 8, half - 8, 216, keys(FILMS, 4, half - 8, 46, [8, 8, 0, 16], 15)), head("套版", half, 224, half - 8, 20), box(half, 256, half - 8, h - 264, keys(SETS, 4, half - 8, 39, [0, 8, h - 350, 16], 15)));
  },
};
