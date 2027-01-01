// What becomes of the photos on the public page, in plain words, and the two things a person can do about it. Every sentence here is held to by a test: tests/privacy.mjs, tests/offline.mjs.
import { h, toast } from './dom.js';
import { sheet, confirm } from './sheet.js';
import { works, trace, tray } from '../store.js';
import { DEVICE, PHONE, HERE, END, standalone } from '../env.js';
/** Whose machine the page lies on: at each public address it says so itself. */
const HOST = { 'github.io': 'GitHub ', 'vercel.app': 'Vercel ' }[location.hostname.split('.').slice(-2).join('.')] || '別人的主機';
const FAIL = '這個瀏覽器現在不讓我清。關掉其他開著晃片的分頁再試一次，或到瀏覽器的設定清除網站資料。';
export function privacySheet({ closed } = {}) {
  const none = h('button.check', { type: 'button', role: 'checkbox', 'aria-checked': trace.none(), onclick: turn }, h('span', '不留底', h('small', `拍的東西只留到${END}為止${standalone && PHONE !== '電腦' ? '，回主畫面不算關掉' : ''}。借別人的${PHONE}用，打開這個。`)));
  async function turn() {
    const on = !trace.none(), n = on ? (await works.list().catch(() => [])).length : 0, waiting = tray.all.length; // with works to delete the page begins anew, and photos that are not developed yet go with it
    if (n && !await confirm('打開不留底？', `${HERE}裡的 ${n} 件作品${waiting ? `和還沒沖洗的 ${waiting} 張照片` : ''}會馬上刪掉，救不回來。喜歡的先存到${PHONE}。`, '打開並刪掉', true)) return;
    none.setAttribute('aria-checked', on); none.disabled = true; const ok = await trace.set(on); none.disabled = false; none.setAttribute('aria-checked', trace.none()); if (!ok) return toast(FAIL, 8000); if (n) return location.reload(); toast(on ? `打開了。拍的東西只留到${END}，我的底片和設定會留著。` : `之後拍的會留在${HERE}裡。` + (trace.held() ? `剛才拍的一樣只留到${END}，要留就先存到${PHONE}。` : ''), 6500);
  }
  async function wipe() {
    if (!await confirm('全部清掉？', `${HERE}裡的作品、我的底片和設定都會刪掉，救不回來。已經存到${PHONE}的影片和照片不受影響。${trace.none() ? '「不留底」會繼續開著。' : ''}`, '全部清掉', true)) return;
    if (await trace.wipe()) location.reload(); else toast(FAIL, 8000);
  }
  return sheet('你的照片', () => [
    h('p.big', `只在${DEVICE}裡處理，沒有上傳。`),
    h('p', '拍照、換底片、打字、做影片都在你手上算。這個網站只放程式，沒有收照片的地方。' + (navigator.serviceWorker ? '打開過一次之後，關掉網路照樣能拍、能存，「單張」要先用過一次。' : '')),
    h('ul',
      h('li', h('b', '連不出去'), '：網頁被鎖住，只能讀自己的程式檔，連不到別的網站。沒有廣告、追蹤和 cookie。'),
      h('li', h('b', '不留位置'), '：照片裡記的地點、拍攝時間和手機型號，一進來就拿掉。存出去的檔案只有做好的時間，給相簿排順序用。'),
      h('li', h('b', '留在哪裡'), `：作品和你寫的字只留在${HERE}裡，方便你之後再改。做這個網站的人看不到，拿${DEVICE}打開這一頁的人看得到。`),
      h('li', h('b', '主機知道的'), `：網頁放在 ${HOST}上。跟所有網站一樣，它看得到、也會記下你的 IP 位址（猜得出在哪個城市）、瀏覽器種類和打開的時間。字體第一次用才下載，它也看得到是哪一個。照片和你寫的字，它都看不到。`)),
    none, h('button.btn.danger', { type: 'button', onclick: wipe }, '全部清掉')
  ], { onclose: closed });
}
