// How to shoot, what works where, and a page of facts for when something does not.
import { h, ico, toast } from './dom.js';
import { sheet } from './sheet.js';
import { note } from './busy.js';
import { appView, inClaude, insideOf, ios, standalone, stuck, plain, wayOut, DEVICE, PHONE, HAND, HELD, MAKE } from '../env.js';
import { works, settings } from '../store.js';
import { pace } from '../pace.js';
import { HOME } from '../home.js';
import { privacySheet } from './privacy.js';
export function helpSheet() {
  const facts = h('pre', '檢查中…'), more = h('div', { hidden: true }, facts, h('button.btn.small', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(facts.textContent); toast('複製好了'); } catch { toast('長按文字就能複製'); } } }, '複製'));
  sheet('怎麼拍', () => [
    !inClaude && h('div.row', h('button.btn.small', { type: 'button', onclick: () => privacySheet() }, '你的照片去哪了'), h('button.btn.small', { type: 'button', onclick: pass }, ico('share'), '傳給朋友')),
    h('h3', '會晃的關鍵：平移'), h('ol', h('li', '主體離你 1～2 公尺，背景越遠越有立體感。'), h('li', `${HELD}往旁邊平移大約 10 公分，像在桌面上滑。手腕不要轉。`), h('li', '兩秒左右、穩穩移一次就夠，不用來回。')),
    h('h3', '四種拍法'), h('ul',
      !appView && h('li', h('b', '掃拍'), `：直接在畫面裡掃一下，${HAND}跟著光點走。`),
      h('li', h('b', '單張'), '：拍一張，或從相簿選一張，自動判斷遠近再晃動。最快，人像、食物很適合。第一次會下載約 25 MB。'),
      h('li', h('b', '多張'), '：同一個主體拍 2～4 張，每張往旁邊移 3 公分，拍到第四張會自動沖洗。真的立體，像四鏡頭相機。'),
      h('li', h('b', '影片'), `：用${ios ? ` ${MAKE} ` : '手機的'}相機 App 邊錄邊平移 2～4 秒，回來選那段影片。立體感最自然。用相機 App 錄，不要在這裡錄，網頁錄的畫質很低。`),
      appView && h('li', h('b', '掃拍'), `：直接在畫面裡掃一下。這要在 Safari 開啟才有，${inClaude ? ' Claude App ' : '這個 App '}裡不能用即時相機。`)),
    h('h3', '之後都能改'), h('p', '拍完再換底片、調色、改晃動都可以。點一下畫面，就能選一個不動的主體；長按看原片。喜歡的樣子按書籤存成自己的底片，下次一按就套用。畫面右下角的相機可以馬上再拍一張。'),
    h('h3', '放文字'), h('p', '「文字」裡有雜誌封面、直書、週刊、字幕這些版型，點一下就套上。照片上的字點一下就能改，中文、英文都可以；用手指拖就能移動，兩指可以縮放、轉向。'),
    h('h3', '存進相簿'), h('p', stuck ? `${inside}存不了檔案。用${PHONE}的瀏覽器打開這個網址，在那裡做好就能存。` : ios && inClaude && !appView ? '按紅色的「存影片」，檔案會進「檔案」的「下載項目」。在那裡點開它，按分享，選「儲存影片」就進相簿。' : ios ? `按紅色的「存影片」，在 ${MAKE} 的分享選單選「儲存影片」。畫面一動起來，影片就在背景開始做，看個一兩秒再按就不用等。` : '按紅色的「存影片」就會下載，在「下載」資料夾裡。'), !stuck && h('p', '按鈕右邊的箭頭可以改存 GIF、底片條或照片，也能選尺寸和長度。' + (ios ? 'GIF 和照片也可以長按預覽圖直接存。' : '')),
    !inClaude && !standalone && h('h3', '像 App 一樣打開'), !inClaude && !standalone && h('p', ios ? '在 Safari 按分享，選「加入主畫面」。之後從主畫面點一下就開，沒有網路也能用。主畫面上的是分開的一份，原本在 Safari 裡的作品不會跟過去。' : '在瀏覽器的選單選「加到主畫面」或「安裝」。之後從主畫面點一下就開，沒有網路也能用。'),
    appView && inClaude && HOME && h('p', h('a', { href: safariLink(), target: '_blank', rel: 'noopener' }, '在 Safari 開啟這個相機'), '（要先在 Safari 登入 Claude）'),
    h('p.dim', works.about()), h('p.dim', pace.last() + (inClaude ? '每次沖洗和出片花幾秒，會跟設定一起記下來，方便查哪裡慢。只有時間、檔案大小和機型，沒有照片。' : '每次沖洗和出片花幾秒，只記在這個瀏覽器裡，不會送出去。')),
    h('button.btn.small', { type: 'button', onclick: async e => { e.currentTarget.hidden = true; more.hidden = false; const { report } = await import('../diag.js'); facts.textContent = await report(); } }, `${DEVICE}能做什麼`), more,
    h('p.dim', '圖示 Phosphor Icons（MIT）、字體 Barlow、DSEG、Bodoni Moda、Cormorant、Jost、Archivo Black、Anton、源流明體、源樣黑體、粉圓、辰宇落雁體（OFL）、深度模型 Depth Anything V2 Small（Apache 2.0）、影片封裝 Mediabunny（MPL 2.0）、範例畫面 Khronos glTF 模型（CC0）。', ...(inClaude ? [`照片都在${PHONE}上處理。`] : [h('a', { href: 'licenses.txt', target: '_blank', rel: 'noopener' }, '授權全文'), '。']))
  ]); settings.set('seen.help', 1);
}
/** The address of the page, for somebody else. LINE opens a link that ends like this in the phone's real browser: in its own nothing can be saved. */
async function pass() {
  const url = location.origin + location.pathname + '?openExternalBrowser=1'; if (navigator.share) try { return void await navigator.share({ title: document.title, url }); } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('網址複製好了，貼給朋友就行。'); } catch { toast(url, 9000); }
}
/** The same page in Safari. claude.ai's association file keeps an address with this ending out of the Claude app. */
export const safariLink = () => (/^https:\/\/claude\.ai\/artifact\/[\w-]+/.exec(document.referrer)?.[0] || HOME) + '#no_universal_links';
const inside = insideOf ? `在 ${insideOf} 裡打開的網頁` : '在這個 App 裡打開的網頁', menu = way => `${way ? '按了沒反應的話，' : ''}到右上角或下面的選單選「用瀏覽器開啟」，或複製網址貼過去。`;
/** Said when the small browser of another app has opened the page, before anything has been made in it. stay: what the last button does */
export const outside = stay => { const url = plain(), way = wayOut(url); return note('用瀏覽器開比較好', `${inside}${stuck ? '' : '，常常'}存不了影片。先換到${PHONE}的瀏覽器再拍，這裡做的不會跟過去。${menu(way)}`, [way && ['用瀏覽器開啟', way], ['複製網址', () => copy(url)], ['留在這裡', stay, true]].filter(Boolean)); };
/** Said when it has not taken a file. What was made lies in the storage of this small browser, where no other one can get at it. */
export const refused = () => sheet('這裡存不了檔案', () => { const url = plain(), way = wayOut(url); return [h('p', `${inside}存不了檔案。用${PHONE}的瀏覽器打開，在那裡重做一次就能存。這裡做的不會跟過去。`), h('p.dim', menu(way)),
  h('div.row', way && h('a.btn.main', { href: way, target: /^https/.test(way) ? '_blank' : null, rel: 'noopener' }, '用瀏覽器開啟'), h('button.btn', { type: 'button', onclick: () => copy(url) }, '複製網址'))]; });
const copy = async url => { try { await navigator.clipboard.writeText(url); toast('網址複製好了，貼到瀏覽器打開。', 5000); } catch { toast(url, 9000); } };
