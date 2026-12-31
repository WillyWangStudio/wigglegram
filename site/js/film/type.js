// The typefaces of the words on a picture. Each has Latin letters of its own and a Chinese face that goes with them: a small file with the characters of the ready-made layouts, which lies in the phone like the rest of the page, and the whole one, 1 to 2 MB, that is fetched
// when somebody begins to write in it: always all of it and before the first letter, so that nobody can tell from what is fetched what is being written. Until it is there, or without a net, a face of the phone stands in. The files are made by research/type/build.py.
/** name: { say: its name in the list, latin, han: the files, cap: how high its capitals are, top, foot: a square character above and below its line, low: stops stand at the foot of their square, on the left, bold: the letters are drawn that much thicker, plain: the phone's own, weight: how heavy that is } */
const MING = '"Hiragino Mincho ProN", "Songti TC", "Noto Serif CJK TC", serif', GOTH = '"PingFang TC", "Hiragino Sans", "Noto Sans CJK TC", sans-serif', FACES = {
  didone: { say: '時裝', latin: 'didone', han: 'ming-h', cap: .75, plain: MING, weight: 900 }, italic: { say: '斜體', latin: 'italic', han: 'ming-h', cap: .75, plain: MING, weight: 900 }, ming: { say: '明體', latin: 'serif', han: 'ming-m', cap: .725, plain: MING, weight: 500 }, heavy: { say: '粗明', latin: 'heavy', han: 'ming-h', cap: .795, plain: MING, weight: 900 },
  goth: { say: '黑體', latin: 'light', han: 'goth-m', cap: .756, plain: GOTH, weight: 500 }, sans: { say: '中黑', latin: 'sans', han: 'goth-b', cap: .756, plain: GOTH, weight: 700 }, black: { say: '粗黑', latin: 'black', han: 'goth-h', cap: .688, plain: GOTH, weight: 900 }, narrow: { say: '窄體', latin: 'narrow', han: 'goth-h', cap: .945, plain: GOTH, weight: 900 },
  round: { say: '圓體', han: 'round', cap: .684, plain: GOTH, weight: 500 }, hand: { say: '手寫', han: 'hand', cap: .57, top: .8, foot: .2, bold: .034, tight: .1, plain: '"Klee", "HanziPen TC", ' + GOTH, weight: 400 }
};
// written by research/type/build.py: what the small files hold
const STARTERS = {
  'ming-m': '。したわ・一七三上下不九也了事二五什以來做先光八六再写出別到剛十四回大天好子字家寫就待很想慢所拍文日是月有樣氣永沒特的真著裡說走路這過還那都門風麼點，',
  'ming-h': '。「」一三下不久也了事人今以修個到剛動去友可喔嗎圖在地天好媽子字寫就張得想感我抗拍推文方日是普會有朋本樣次永沒的看笑薦要說議走路近這通錯附雨風？',
  'goth-m': '。一上下不也了事二亮什以你來個們做停像先光兩再出分別到前剛勿十午只哪售嗎回在地坐多天好子字家寫就常很後得慢我所找拍文方日早是時最會有條樓樣氣永沒片特班用的看站笑約色著裡記話說誰請贈走路轉這通還那都鐘長門間附隨雨騎麼黑點，',
  'goth-b': '、ごさぽん一三下不久也亂了事二人什以來便係傍光公再出刊利加半原友口只可吃告和咖商啡四回園在堤報場多夜大好子字定客家寫專就巷市年店廳張後心忘情想所拍招攤文日早是晚書最月有朋期條椅樓樣永決沒河況照片牌物生當發的看睡穿笑線繞聊舊號蛋街裡見記貼走路近這還都錯長門關附面頭飽餅餐騎髮麵麼點，',
  'goth-h': '一不中也事二人今保值兩出刊到剛十午去吃四圖在地場天太好子字存家實寫小就巷店得怎排擊文日星時晃有期末本樣永沒版特獨現用當的目直看睡短示範者自表裡親記訪走路這週過隊際集雨麼！，：',
  'round': '好子字寫文日永的',
  'hand': '’。一三上下了二五今來六再四回天好子字家寫差忘手拍文日次永的苦要記路辛還順點，'
};
/** Written by it, too. The whole ones: [bytes, sha256]. Such a file is kept for good, by its sum. */
const WHOLE = {
  'ming-m': [1810200, '95a50048270b5822b02db2addfbb0c1295c65108ab0b63e2f663b8ac222a89b1'],
  'ming-h': [1841956, '4374cb75223189c581d9f872d6d9eb5262855f6603368d8e8b51e30be31e37f6'],
  'goth-m': [1311828, '188e86520fa24f27797fb911c0d62e4a0dbe0c8db0e9d80331ec57c390ab4c4d'],
  'goth-b': [1325068, 'ed2f0e7fdf431e3256e8c1c3b03e657fc3a7d02d679067796a4a159acabd0f0f'],
  'goth-h': [1299396, '48e5ae366f6cd9d6bcfcbf930fba76e3eec8af13772fdda05b427392348e27be'],
  'round': [1588000, 'd9a4703e0f07ba54c1818f6191ba0e468b09099284def9d769489bfb5e599e9e'],
  'hand': [1792408, '84a2d216b17f6b3cfc4662914cf0b8145b072333b90660a69c8abe0649be7da1']
};
/** The forms for columns stand in the fonts at U+E000 and up, in this order. NONE: those that a font does not have. */
const UPRIGHT = '「」『』（）《》〈〉【】〔〕［］｛｝〘〙〖〗～〜ー｜＿ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ', NONE = { round: '〘〙〜', hand: '〘〙〖〗｜' };
/** For the list: [name, what it is called] */
export const LIST = Object.entries(FACES).map(([id, f]) => [id, f.say]);
/** What the page may take as a font under which name. Letters and digits only: Safari 26.0 to 26.3 does not find a name with a blank in it. */
const own = name => 'Dk' + name.replace(/\W/g, ''), addr = name => new URL(`../../type/${name}.woff2`, import.meta.url).href, there = new Map(), coming = new Map(), failed = new Map(), lines = new Map(); let heard = () => {};
/** f is told whenever another font has come: everything has to be measured anew. */ export const onfont = f => { heard = f; };
const put = async (name, bytes) => { const f = new FontFace(own(name), bytes, { weight: '100 900' }); /* whatever weight is asked for, it is this one, and Safari does not make it bolder */ await f.load(); document.fonts.add(f); there.set(name, f); made.clear(); };
/** What has failed is left alone for a while, or every letter would ask for it again. The net is back: at once, and a line that has been quiet since then is dropped for a new one. From then on the letters of the phone stand in for it, also while it is asked for once more, or the words would be gone from the picture for as long. */
const paused = name => performance.now() < (failed.get(name) || 0); const afresh = () => { for (const [n, l] of lines) if (performance.now() - l.last > 3e3) { coming.delete(n); failed.set(n, 0); l.stop.abort(); } if (failed.size) { for (const n of failed.keys()) failed.set(n, 0); heard(); } }; globalThis.addEventListener?.('online', afresh); globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(afresh, 1000); }); // the app was left, and what was on its way broke off
const once = (name, f) => { if (there.has(name)) return Promise.resolve(); if (paused(name)) return Promise.reject(new Error(name)); if (!coming.has(name)) { const p = f().then(() => { failed.delete(name); heard(name); }, e => { if (coming.get(name) !== p) return once(name, f); /* another try has taken its place */ failed.set(name, performance.now() + 20e3); throw e; }).finally(() => { if (coming.get(name) === p) coming.delete(name); }); coming.set(name, p); } return coming.get(name); };
const small = name => once(name, async () => { await put(name, await load(name, addr(name), failed.has(name) ? { cache: 'reload' } : {})); }); // the second time past the store of the browser: there sw.js may still be waiting for the same file, and Chrome lets nobody else have it until then

/* ---------- the whole ones ---------- */
const shelf = () => caches.open('type'), sum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
/** One try. A line that has gone quiet counts as broken. */
async function load(name, url, o) { const l = { stop: new AbortController(), last: 0 }, feed = () => { l.last = performance.now(); clearTimeout(dog); dog = setTimeout(() => l.stop.abort(), 15e3); }, bits = []; let dog; lines.set(name, l); feed(); try { const r = await fetch(url, { ...o, signal: l.stop.signal }); if (!r.ok) throw new Error(url + ' ' + r.status); for (const reader = r.body.getReader(); ;) { const { done, value } = await reader.read(); if (done) return await new Blob(bits).arrayBuffer(); feed(); bits.push(value); } } finally { clearTimeout(dog); if (lines.get(name) === l) lines.delete(name); } }
/** Not kept by sw.js (NET), so under its plain name, and put away here. What is not exactly the right one is asked for once more, past every store on the way, and else thrown away. */
const whole = name => once(name + '-1', async () => {
  const file = name + '-1', [size, sha] = WHOLE[name], key = new URL(`/type-${file}-${sha.slice(0, 12)}`, location.origin).href, right = async b => b?.byteLength === size && (!globalThis.crypto?.subtle || await sum(b) === sha); let b = await shelf().then(c => c.match(key)).then(r => r?.arrayBuffer()).catch(() => null);
  if (!b || !await right(b)) { const url = addr(`${file}-${sha.slice(0, 8)}`).replace(/\/v\/\w+\//, '/'); b = await load(file, url); if (!await right(b)) b = await load(file, url, { cache: 'reload' }); if (!await right(b)) throw new Error(file + ' is another one'); shelf().then(async c => { await c.put(key, new Response(b)); for (const q of await c.keys()) if (q.url !== key && q.url.includes(`/type-${file}-`)) await c.delete(q); /* the one of an older version */ }).catch(() => { /* no room: fetched again next time */ }); }
  const l = [...there.keys()].filter(n => n.endsWith('-1') && !using.has(n.slice(0, -2))); if (l.length > 1) { document.fonts.delete(there.get(l[0])); there.delete(l[0]); } await put(file, b); // each of them takes some 20 MB in Safari: one or two that are not in use may stay
});
let using = new Set();
const fileOf = id => (FACES[id] || FACES.ming).han, parts = id => { const f = FACES[id] || FACES.ming; return [f.latin, f.han + '-0'].filter(Boolean); };
/** Some faces share their Chinese characters and differ in the Latin letters alone. */ const latin = t => /[!-~\u00a1-\u024f]/.test(t), DOUBLES = ['didone', 'italic', 'narrow'];
/** The list for these words: where they have no Latin letters, each of those stands in it once, or choosing another one would change nothing. id: the one they have, it is always there */
export const choices = (id, t) => latin(t) || !t.trim() ? LIST : LIST.filter(([x]) => x === id || (fileOf(x) !== fileOf(id) && !DOUBLES.includes(x)));
const used = w => [...new Set(w.list.filter(b => !b.k && !b.off).map(b => b.f))];

/** Are these words set in that font? */ export const uses = (w, name) => used(w).some(id => parts(id).includes(name) || fileOf(id) + '-1' === name);

/* ---------- for the typesetting ---------- */
const made = new Map();
/** What the browser has to be told, and the measures of its letters. A name with ~ behind it: the face of the phone that stands in. up(c): the form for columns of this sign, or null */
export function faceOf(id) {
  let m = made.get(id); if (m) return m; const lone = id.endsWith('~'), f = FACES[lone ? id.slice(0, -1) : id] || FACES.ming, { han } = f, list = [f.latin, ...(lone ? [] : [han + '-1', han + '-0'])].filter(n => n && there.has(n)), all = list.includes(han + '-1'), some = list.includes(han + '-0') && STARTERS[han];
  made.set(id, m = { cap: f.cap, top: f.top || .88, foot: f.foot || .12, low: f.low, bold: f.bold || 0, tight: lone ? 0 : f.tight || 0, css: px => `${f.weight} ${px}px ${[...list.map(own), f.plain].join(', ')}`, up: c => { const i = c.length === 1 ? UPRIGHT.indexOf(c) : -1; return i >= 0 && (all || (some && some.includes(c))) && !NONE[han]?.includes(c) ? String.fromCharCode(0xe000 + i) : null; } }); return m;
}
const HAN = /[\u2e80-\uffef\u{20000}-\u{3ffff}]/u, PICTURE = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0f]/u /* none of our fonts has them: the phone does */, SPELL = /[\u3105-\u312f\u31a0-\u31bf]/; // bopomofo: seen only while somebody types
/** Can it show this? Not as long as only its small file is there and that lacks a character. */
export const shows = (id, t) => { const f = FACES[id] || FACES.ming, { han } = f; return there.has(han + '-1') || ![...t].some(c => c.trim() && (f.latin ? HAN.test(c) : c > '~') && !SPELL.test(c) && !PICTURE.test(c) && !STARTERS[han]?.includes(c)); };
/** Are the letters there that these words are set in, but for the rare ones? What cannot be had does not count: the phone has letters, too. */
export const ready = w => { using = new Set(used(w).map(fileOf)); return used(w).every(id => parts(id).every(n => there.has(n) || failed.has(n))); };
/** What could not be had is asked for once more, beside everything else; it comes through onfont. -> is anything missing? */
export const retry = w => { const l = [...new Set(used(w).flatMap(parts))].filter(n => !there.has(n) && failed.has(n)); for (const n of l) if (!paused(n)) small(n).catch(() => { /* later */ }); return l.length > 0; };
export const bring = w => Promise.allSettled(used(w).flatMap(parts).map(small));
/** All faces, for the list and the cards */ export const starters = () => Promise.allSettled(LIST.flatMap(([id]) => parts(id)).map(small));
/** Somebody begins to write in it: the whole of it. */ export const fetchAll = id => whole(fileOf(id));
/** Characters that are not there yet -> a promise for them, or null. It fails at once where they could not be had a moment ago. */
export const lack = w => { const l = new Set(w.list.filter(b => !b.k && !b.off && !shows(b.f, String(b.t ?? ''))).map(b => fileOf(b.f))); return l.size ? Promise.all([...l].map(whole)) : null; };
