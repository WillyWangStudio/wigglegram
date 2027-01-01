// What the screens share: the open work, its edit, the edit for the next shot, own films, and the words for what can go wrong.
import { Engine } from './engine/client.js';
import { settings, presets, works, sound } from './store.js';
import { adjBase, lookById, renew, touched, SETS, LOOKS } from './film/looks.js';
import { dateText, shapeOf } from './film/frame.js';
import { webkit, ios, PHONE, HAND, HELD, END } from './env.js';

export const motionBase = () => ({ count: 4, strength: .055, at: null, spot: null, hold: 3, order: 'pingpong' });
export const layoutBase = () => ({ aspect: '3:4', border: 'none', zoom: 1, centre: null, date: { on: false, text: '' } });
export const editBase = (look = 'noon') => ({ look, preset: null, adj: adjBase(), motion: motionBase(), layout: layoutBase() });
/** Fill what an older or foreign edit does not have. */
export const whole = e => { const b = editBase(); return { ...b, ...e, ...(e?.words && { words: sound(e.words) }), adj: { ...b.adj, ...renew(e?.look, e?.adj) }, motion: { ...b.motion, ...e?.motion }, layout: { ...b.layout, ...e?.layout, date: { ...b.layout.date, ...e?.layout?.date } } }; };
/** Shape, border, date and rhythm of a set that was only tried: until the same day they stayed when a film was chosen after it, or an own film that has none of these, and nothing in the finder shows them. Nobody can have set them up by hand there. */
const leftover = e => { const own = e.preset ? findItem(e.preset) : {}; /* one that nobody knows (yet) stays as it is */ return own && !own.layout && !own.motion && SETS.some(({ look, layout: l, motion: m }) => look !== own.look /* else it may have been made from this very set, and that was on every shot since */ && l.aspect === e.layout.aspect && l.border === e.layout.border && l.date === e.layout.date.on && m.count === e.motion.count && m.hold === e.motion.hold); };
/** What is loaded in the camera: a shot keeps its own shape as long as no set and no own film asks for another one. Until the 30th of December 2026 all began at 3:4, and heads were cut off unasked. */
export const nextOf = n => { const e = whole(n); if (leftover(e)) { e.motion = motionBase(); e.layout = { ...layoutBase(), aspect: 'shot' }; } const { aspect, border, date } = e.layout; if (!findItem(e.preset)?.layout && aspect === '3:4' && border === 'none' && !date.on) e.layout.aspect = 'shot'; date.text = ''; /* each shot is stamped with its own day */ return e; };
/** Another film, set or own film for the camera. What the set or the own film before it had brought along (shape, border, date, rhythm) goes with it: nothing in the finder shows that it is still there. */
export function loadNext(edit, item) { const e = nextOf(edit); if (e.preset) { e.motion = motionBase(); e.layout = nextOf(null).layout; } return load(e, item); }
/** Turns the shot in its print, and the print with it. to: 0, 90, 180 or 270 degrees clockwise from how it was taken */
export function turnTo({ layout: l }, to) { if (((l.turn || 0) - to) % 180) l.aspect = TURN[l.aspect] || l.aspect; if (to) l.turn = to; else delete l.turn; }
const TURN = { '3:4': '4:3', '4:3': '3:4', '9:16': '16:9', '16:9': '9:16', '4:5': '5:4', '5:4': '4:5', '2:3': '3:2', '3:2': '2:3' };

export const app = {
  engine: new Engine(), stage: null, work: null, edit: null,
  /** Settles when the roll is through with changing the films of several works. */
  batch: null,
  /** Film, rhythm and frame for the next shot. */
  next: nextOf(settings.get('next', null)),
  keepNext(e = this.next) { this.next = whole(structuredClone(e)); this.next.layout.date.text = ''; const { look, preset, adj, motion, layout } = this.next; settings.set('next', { look, preset, adj, motion: { ...motion, at: null, spot: null }, layout: { ...layout, zoom: 1, centre: null } }); },
  /** The edit a new work starts with: what is loaded in the camera, turned to the shape of the shot. aimed: it was aimed at in the finder of this page, which shows 3:4. */
  startEdit(work, aimed = false) {
    const e = nextOf(structuredClone(this.next)), r = work.w / work.h, wide = r > 1, a = e.layout.aspect; e.motion.at = null; e.motion.spot = null; e.layout.zoom = 1; e.layout.centre = null; delete e.layout.turn;
    if (a === 'shot' && (aimed || Math.max(r, 1 / r) > 2.4 /* a panorama */)) e.layout.aspect = aimed ? wide ? '4:3' : '3:4' : wide ? '16:9' : '9:16'; if (TURN[a] && (/^(3:4|9:16|4:5|2:3)$/.test(a) === wide)) e.layout.aspect = TURN[a]; if (e.layout.date.on) e.layout.date.text = dateText(new Date(work.created)); return e;
  }
};

/* ---------- films, sets and own films in one form ---------- */
export function films() { return LOOKS.map(l => ({ id: l.id, kind: 'film', name: l.name, short: l.short, note: l.note, can: l.can })); }
export function sets() { return SETS.map(s => ({ ...s, kind: 'set' })); }
export function mine() { return presets.list().map(p => ({ ...p, adj: renew(p.look, p.adj), kind: 'own', short: p.name, note: `我的底片，用「${lookById(p.look).name}」調的` })); }
export function findItem(id) { return films().find(x => x.id === id) || sets().find(x => x.id === id) || mine().find(x => x.id === id); }
/** What is loaded now, for names and highlights. */
export const loaded = e => (e.preset && findItem(e.preset)) || findItem(e.look) || films()[0];
/** Put a film, a set or an own film into an edit. Returns a new edit. */
export function load(edit, item, { shot = null } = {}) {
  const e = structuredClone(edit);
  if (item.kind === 'film') { if (e.preset) e.adj = adjBase(); e.preset = null; e.look = item.id; return e; } // own corrections stay when only the film changes
  e.preset = item.id; e.look = item.look; e.adj = { ...adjBase(), ...item.adj }; if (item.motion) { const { count, hold, order, strength } = item.motion; Object.assign(e.motion, { count, hold, order }, strength != null && { strength }); }
  if (item.layout) { const { aspect, border, date } = item.layout, wide = shot ? shapeOf(e.layout, shot.w / shot.h) > 1 : false; e.layout = { ...e.layout, border: border ?? e.layout.border, aspect: aspect ? (shot && TURN[aspect] && /^(3:4|9:16|4:5|2:3)$/.test(aspect) === wide ? TURN[aspect] : aspect) : e.layout.aspect, date: { on: !!(date?.on ?? date), text: e.layout.date.text } }; if (shot && e.layout.date.on && !e.layout.date.text) e.layout.date.text = dateText(new Date(shot.created)); }
  return e;
}
/** Is the edit still what the loaded film, set or own film says? */
export function changed(e) { const it = e.preset && findItem(e.preset); if (!it) return touched(e.adj); const a = { ...adjBase(), ...it.adj }; return Object.keys(a).some(k => (e.adj[k] ?? a[k]) !== a[k]); }

/* ---------- words ---------- */
const WORDS = {
  few: '影片太短了，至少要錄 1 秒以上。', read: '這個檔案讀不出來，換一個影片或照片試試。', webgl: `這個瀏覽器沒辦法顯影（需要 WebGL2）。${webkit ? '請更新系統，或改用 Safari 開啟' : '請更新瀏覽器，或改用 Chrome 開啟'}。`, nothing: '沒有收到檔案，再選一次。', lost: '剛才離開了一下，顯影中斷了。再按一次就好。', decode: '影片讀到一半停了，可能是剛才離開了畫面。再試一次就好。', timeout: '影片讀到一半停了，可能是剛才離開了畫面。再試一次就好。',
  size: `檔案太大，${PHONE}記憶體裝不下。把影片剪短一點再試。`, huge: `這張照片的尺寸太大，${PHONE}記憶體裝不下。換一張小一點的。`, codec: ios ? '這支影片的格式讀不出來。到「設定 → 相機 → 格式」選「最相容」再錄一段。' : '這支影片的格式讀不出來。在相機的設定裡關掉「高效率（HEVC）」再錄一段，或換一段 MP4（H.264）。', depth: '單張立體沒有做成。確認網路、關掉其他分頁再試一次，或改用多張、影片。', camera: '相機沒有打開。', denied: '沒有相機權限。', encode: '影片輸出失敗，換小一點的尺寸，或改存 GIF。', storage: `${PHONE}空間不夠，這張只留到${END}為止。`, cloud: '還沒存進 Claude 帳號。網路好了會自動再存，先別關掉網頁。', cloudfull: '帳號的空間滿了。到底片匣刪掉幾張，再拍就會存。',
  model: '判斷遠近的資料沒有下載成功。確認網路後再按一次。', still: '畫面沒有動，做不出立體。', match: '這幾張對不起來，差太多了。',
  part: '網路斷了一下，有一段程式沒有載入。確認網路後再試一次，還是不行就重新打開這個網頁。'
};
/** Error -> a sentence that says what happened and what to do. */
export function say(e) { if (e?.name === 'AbortError') return ''; if (/quota|storage/i.test(e?.name + e?.message)) return WORDS.storage; if (/memory|allocation|out of/i.test(e?.message || '')) return WORDS.size; if ((e instanceof SyntaxError && !/JSON/.test(e.message)) || /import(ing|ed) .*module|module script|could not load|engine stopped/i.test(e?.message || '')) return WORDS.part; return WORDS[e?.code] || `出了點問題：${String(e?.message || e || '不明').slice(0, 90)}`; }
export const VERDICTS = {
  flat: ['這些畫面對不起來', '太模糊、太暗，或場景差太多。拍有花樣、有前後景的地方，手慢慢往旁邊移。'], still: [`${HAND}幾乎沒有移動`, '立體感來自左右位移。下次邊拍邊往旁邊平移大約 10 公分。'],
  turned: [`${HAND}是轉動，不是平移`, `轉手腕只會讓畫面跟著轉。下次身體不動，${HELD}往旁邊移。`], tiny: ['照片偏小', '放大後會有點糊。有原圖的話，改選原圖再做一次。'],
  small: ['畫質偏低', '用「錄影」直接從網頁拍的影片只有 480p。改用相機 App 錄，再從相簿選。']
};
export { works };
