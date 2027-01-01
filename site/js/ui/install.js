// What a friend needs: how the page gets onto the Home Screen of an iPhone (Apple lets no page ask for that, so this says what to tap, in the words that stand there), and the address as a code for the camera of another phone.
import { h, ico, svg, toast } from './dom.js';
import { sheet } from './sheet.js';
import { part } from '../part.js';
import { works, trace, tray } from '../store.js';
import { plain, wayOut, ios, poor, PHONE } from '../env.js';
import { have, can, curtain, inward, ICON } from '../install.js';
const ua = navigator.userAgent;
/** A key as it looks in the phone's own menus. One with no word on it has a name all the same, for those who hear the page. */
const NAMES = { dots: '更多', lines: '頁面選單', share: '分享', more: '選單' }, key = (icon, text = '', cls = '') => h('span.key' + (text ? '' : '.round') + cls, text ? {} : { role: 'img', 'aria-label': NAMES[icon] }, icon && ico(icon), text);
/** Has Safari one of the two layouts (設定 › App › Safari › 標籤頁) whose share button stands in the lower middle, 下方 or 上方, or is it 精簡? That shows in how many points its bars give back when they shrink: 精簡 40, the others 94 and more, in iOS 26 as in 27.
 *  But when Safari has only just been started, it often does not tell the page these two sizes, and both are the whole glass for as long as the page lives. Then by what the bars cover now, the line with the clock too: 精簡 118 on an iPhone SE and 145 to 160 on the long ones, the others 172, and 199 to 220. */
function tall() {
  const e = h('i'), high = u => { e.style.height = '100' + u; return e.offsetHeight; }, k = screen.width / innerWidth; e.style.cssText = 'position:fixed;top:0;visibility:hidden'; document.body.append(e); const give = (high('lvh') - high('svh')) * k; e.remove();
  return give ? give > 70 : screen.height - innerHeight * k > (screen.height / screen.width < 1.9 ? 145 : 180);
}
/** -> { list: [[what to do, the key, a word more], …], at: where on the glass the first key is }
 *  Safari says its true number only behind "Version/", and its share button moves: up to 18 it stands in the lower middle, in 26 behind three dots in the corner, in 27 behind the lines at the left end of the address; but still in the lower middle for who has
 *  chosen another layout than 精簡 (tests/touch has looked at each). With the phone on its side all of that is elsewhere: no arrow then. Nor on the short glass of an iPhone Duo, where the lines come first in each of the three layouts. Chrome has it beside the address. */
function steps() {
  const v = Math.max(+/Version\/(\d+)/.exec(ua)?.[1] || 0, +/ OS (\d+)_/.exec(ua)?.[1] || 0), more = v >= 26 ? '沒看到就點「檢視較多」，或往下捲' : '沒看到就往下捲', put = ['找到', key('put', '加入主畫面'), more], flat = innerWidth > innerHeight, long = Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height) > 1.7, own = flat && '畫面上就有分享按鈕的話，直接點它';
  if (!ios) return { list: [['點網址旁邊的', key('more')], ['選', key(null, '更多'), '沒有就直接看下一步'], ['選', key('put', '新增應用程式至裝置主畫面')]] }; // Firefox
  if (/CriOS/.test(ua) || v < 13 /* what it calls itself when it asks for the pages of a computer */) return { list: [['點網址旁邊的', key('share')], put, ['點右上角的', key(null, '加入', '.blue'), '也可能叫「新增」']] };
  const add = ['點右上角的', key(null, '加入', '.blue')]; if (PHONE === '平板') return { list: [['點右上角的', key('share')], put, add] };
  if (v < 26 || !flat && long && tall()) return { list: [[flat ? '點畫面上的' : '點下面中間的', key('share')], put, add], at: !flat && long && 'middle' };
  return { list: [[v > 26 ? '點網址左邊的' : flat ? '點網址旁邊的' : '點右下角的', key(v > 26 ? 'lines' : 'dots'), own], ['選', key('share', '分享')], put, add], at: !flat && long && (v > 26 ? 'left' : 'corner') };
}
/** The keys in the steps are only drawn. Whoever taps one gets an answer. */
const drawn = () => toast(`這是示範圖，請點 ${/CriOS/.test(ua) ? 'Chrome' : ios ? 'Safari' : 'Firefox'} 自己的按鈕。`, 4000);
/** The way in this browser. On an iPhone it hangs from the top: the phone's own menus come from below and would cover it. On a computer: over to the phone. */
export function way() {
  if (can() === 'phone') return pass(true); if (poor) return over(); const { list, at } = steps(), el = sheet('裝成 App', close => [
    works.brief && h('p', '看得到指南針的話先點它，改用 Safari 打開再裝。這個小視窗一關，拍的就不見了。'), ios && stay(),
    h('ol.steps', { onclick: e => e.target.closest('.key') && drawn() }, list.map(([say, k, more]) => h('li' + (more ? '.two' : ''), h('span', say), k, more && h('small', more)))), // in the order in which they are read out
    h('p.dim', '裝好後從主畫面打開。開過一次就不用網路，「單張」要先用過一次。'),
    h('button.btn', { type: 'button', onclick: () => { close(); have(); toast('好，之後從主畫面點「晃片」打開。', 5000); } }, '我裝好了'),
    at && h('i.aim.' + at, { 'aria-hidden': 'true', onclick: drawn }, ico('down'))
  ], { cls: '.way' + (ios && PHONE === '手機' ? '.top' : ''), onclose: () => setTimeout(() => { if (document.activeElement === document.body) document.querySelector('.bar .get:not([hidden]), .bar [aria-label="傳給朋友"]:not([hidden])')?.focus({ preventScroll: true }); }) /* who hears the page goes on from there */ }); if (ios) { inward(); if (!document.querySelector('link[rel=apple-touch-startup-image]')) setTimeout(() => curtain().catch(() => {}), 600); } return face(el);
}
const face = el => { el.querySelector('h2').prepend(h('img', { src: ICON, alt: '', width: 40, height: 40 })); return el; };
/** The app on an iPhone, and another browser anywhere, has a storage of its own: what has been taken here does not go along (only said to somebody who has taken something), and neither does 不留底. An iPhone clears what a page has stored when nobody has touched
 *  it for a while, and from now on they use the app. */
function stay() {
  const own = trace.none(), n = tray.all.length, e = h('span', { hidden: true }, `這裡拍的不會跟過去，${!works.lasting || trace.held() ? '關掉網頁就沒了。' : ios ? `${/CriOS/.test(ua) || poor ? '這個瀏覽器' : 'Safari '}過一陣子也會清掉。` : ''}喜歡的先存到${PHONE}。`), p = h('p', { hidden: !n && !own }, e, n > 0 && `還有 ${n} 張沒沖洗，先沖洗再裝。`, own && '「不留底」也不會跟過去，裝好後要再打開一次。');
  works.list().then(l => { if (l.length) e.hidden = p.hidden = false; }).catch(() => {}); return p;
}
const copy = async (url, said) => { try { await navigator.clipboard.writeText(url); toast(said); } catch { toast(url, 9000); } };
/** Over to Safari or Chrome on the same phone, out of a browser that makes no proper app of a page. The way to Safari is not documented, and some phones of Samsung are said to ask all the same which browser it shall be: so the address can be copied as well. */
function over() {
  const to = ios ? 'Safari' : 'Chrome'; return face(sheet('裝成 App', () => [
    h('p', ios ? '這個瀏覽器裝不好，用 Safari 就可以。' : '三星瀏覽器現在裝不好，用 Chrome 就可以。'), h('a.btn.main', { href: wayOut() }, `用 ${to} 打開`),
    h('button.btn', { type: 'button', onclick: () => copy(plain(), `網址複製好了，到 ${to} 貼上。`) }, ico('copy'), '複製網址'),
    h('p.dim', !ios && '手機問要用哪個打開時，選 Chrome。', `按了沒反應的話，複製網址，到 ${to} 貼上。在 ${to} 裡點右上角的「裝成 App」就好。`), stay()], { cls: '.way' }));
}
/** The address, for somebody else. LINE opens one that ends like this in the phone's real browser: in its own nothing can be saved. mine: for the phone of the person who sits at this computer */
export async function pass(mine = false) {
  const url = plain() + '?openExternalBrowser=1', { qrPicture } = await part('ui/qr'), code = svg(qrPicture(url)); code.setAttribute('aria-label', '這個網站的 QR 碼');
  const give = () => copy(url, mine ? '網址複製好了。' : '網址複製好了，貼給朋友就行。'), send = async () => { try { await navigator.share({ title: document.title, url }); } catch (e) { if (e?.name !== 'AbortError') give(); } };
  return sheet(mine ? '裝到手機' : '傳給朋友', () => [
    h('div.code', code), h('p.mid', mine ? '用手機的相機掃，打開後點右上角的「裝成 App」。' : '朋友在旁邊：用相機掃這個。'),
    h('div.row', !mine && navigator.share && h('button.btn.main', { type: 'button', onclick: send }, ico('share'), '傳連結'), h('button.btn' + (mine || navigator.share ? '' : '.main'), { type: 'button', onclick: give }, ico('copy'), '複製網址')),
    h('p.dim', mine ? '不用登入。照片只在手機裡處理，不會上傳。' : '朋友打開就能用，不用登入，也可以裝成 App。每個人拍的只在自己的手機裡，你們互相看不到。')
  ]);
}
