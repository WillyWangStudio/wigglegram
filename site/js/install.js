// The page as an app: an icon on the Home Screen, the whole glass, no net needed. On Android and on a computer the browser lets the page ask for it. On an iPhone only the person can do it, in the menu of the browser: ui/install.js shows the way.
import { inClaude, framed, insideOf, standalone, ios, poor, PHONE } from './env.js';
import { settings, works, trace } from './store.js';
import { toast } from './ui/dom.js';
import { say } from './app.js';
import { part } from './part.js';
export const ICON = new URL('../icons/192.png', import.meta.url).href;
const ears = new Set(), tell = () => { for (const f of ears) f(); }, here = !inClaude && !framed && !standalone && insideOf === null; let done = false;
/** What the browser has offered. The first script in index.html catches it, since it may come before this file. It is good for one question. */
const offer = () => globalThis.offer?.prompt ? globalThis.offer : null;
/** How one gets the app in this browser. ask: one tap. way: step by step, in the browser's own menu. phone: this is a computer, and the page is made for phones. '': it is the app already, it cannot be one here, or the browser has not said anything (Chrome is silent when it is installed).
 *  Samsung's browser offers it too, but then the phone warns of what it has built (env.js: poor). */
export const can = () => !here ? '' : PHONE === '電腦' ? 'phone' : ios || poor || /Firefox\//.test(navigator.userAgent) ? 'way' : offer() ? 'ask' : '';
/** The same for somebody who does not have it yet. */
export const how = () => done || settings.get('seen.install') === 'done' ? '' : can();
/** Is it one by now, as far as this page can know? */
export const there = () => standalone && !inClaude || done || settings.get('seen.install') === 'done';
/** f runs whenever one of them may have changed. -> a function that ends that */
export const watch = f => { ears.add(f); return () => ears.delete(f); };
export async function go() {
  const how = can(); if (opening || !how) return; if (!settings.get('seen.install')) { settings.set('seen.install', 1); tell(); } if (how !== 'ask') return open('way'); const e = offer(); globalThis.offer = null; tell(); // it is used up: a second tap must not end in the steps for another browser
  try { await e.prompt(); if ((await e.userChoice).outcome === 'accepted') soon(); } catch (x) { console.warn(x); } tell(); // after a "no" Chrome offers it again at once
}
/** Chrome says "installed" as soon as it has asked for the package; until that is on the phone it can take a minute, and some phones put it only into the list of apps. */
function soon() { if (done) return; if (PHONE === '電腦') return void toast('裝好了。', 4000); /* the phone has nothing yet: that button stays */ done = true; globalThis.offer = null; tell(); toast(`安裝中，最久要一分鐘。裝好後從主畫面或 App 清單點「晃片」打開${works.lasting && !trace.held() ? '，這裡拍的也在裡面' : ''}。`, 9000); }
/** When the part behind the button takes its time, the tap is answered all the same. */
let opening = false; const open = async what => { opening = true; let said = false; const wait = setTimeout(() => { said = true; toast('準備中…', 30000); }, 900); try { await (await part('ui/install'))[what](); if (said) toast(''); } catch (e) { toast(say(Object.assign(e, { code: 'part' })), 6000); } finally { clearTimeout(wait); opening = false; } };
/** The address, for somebody else. */
export const pass = () => opening || open('pass');
/** It is there, whoever says so: the person, or the browser. */
export const have = () => { done = true; settings.set('seen.install', 'done'); tell(); };
/** What an iPhone shows from the tap on the icon until the page has drawn itself. Without it the glass is black and then white (tests/touch has seen it). It takes the picture out of the page at the moment in which the page is put onto the Home Screen, and only one that is
 *  as large as the glass to the point: so it is made here, for this one. The ground is the one of the page (#app), the icon stands where Android puts it by itself. */
export async function curtain() {
  const k = devicePixelRatio, w = Math.round(Math.min(screen.width, screen.height) * k), t = Math.round(Math.max(screen.width, screen.height) * k), c = document.createElement('canvas'), g = c.getContext('2d'), s = 112 * k, img = new Image(), ground = [...getComputedStyle(document.getElementById('app')).backgroundImage.matchAll(/(rgba?\([^)]*\))\s*([\d.]+)?/g)];
  img.src = new URL('../icons/512.png', import.meta.url).href; await img.decode(); c.width = w; c.height = t; const sky = g.createLinearGradient(0, 0, 0, t); ground.forEach(([, tone, at], i) => sky.addColorStop(at ? at / 100 : i && 1, tone)); g.fillStyle = sky; g.fillRect(0, 0, w, t);
  g.beginPath(); g.roundRect((w - s) / 2, (t - s) / 2, s, s, s * .225); g.clip(); g.drawImage(img, (w - s) / 2, (t - s) / 2, s, s); let l = document.querySelector('link[rel=apple-touch-startup-image]'); if (!l) { l = document.createElement('link'); l.rel = 'apple-touch-startup-image'; document.head.append(l); } l.href = c.toDataURL('image/png'); c.width = 0;
}
/** The icon, out of its file into the page itself: iOS 27 fetches the file, and some phones then show a grey tile with a letter all the same. What stands in the page they take (others have tried it on real ones: github.com/eduviictor/cockpit/pull/8). */
export const inward = async () => { const l = document.querySelector('link[rel=apple-touch-icon]'); if (!l || l.href.startsWith('data:')) return; try { const b = await (await fetch(l.href)).blob(), f = new FileReader(); if (b.type === 'image/png') { f.onload = () => { l.href = f.result; }; f.readAsDataURL(b); } } catch { /* no net: then the file it is */ } };
/** That holds the page for a tenth of a second: not while the camera runs or something is developed. The steps (ui/install.js) do not wait for it. */
const draw = () => { if (document.hidden || document.querySelector('.finder video,.busy')) return void setTimeout(draw, 3000); curtain().catch(e => console.warn(e)); };
if (here && ios) { setTimeout(inward, 2500); setTimeout(draw, 4000); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw); }
if (here) { addEventListener('offer', tell); addEventListener('appinstalled', soon); }
