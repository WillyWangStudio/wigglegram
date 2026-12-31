// The finished video in the save sheet when iOS refuses to play without a tap (Low Power Mode), and when it plays. node tests/lowpower.mjs <out>
import { serve, phone } from './lib.mjs'; const out = process.argv[2]; const wait = ms => new Promise(r => setTimeout(r, ms));
const s = await serve(), { browser, page, errors } = await phone({ height: 664, scale: 1 });
for (const low of [false, true]) {
  if (low) await page.addInitScript(() => { const p = HTMLMediaElement.prototype.play; let tap = 0; addEventListener('click', () => { tap = performance.now(); }, true); HTMLMediaElement.prototype.play = function () { return performance.now() - tap < 300 ? p.call(this) : Promise.reject(new DOMException('no tap', 'NotAllowedError')); }; Object.defineProperty(HTMLMediaElement.prototype, 'autoplay', { set() {}, get: () => false }); });
  await page.goto('about:blank'); await page.goto(s.url + '/site/index.html'); await page.waitForSelector('.shoot .film'); await wait(2500); await page.click('.chip'); await page.waitForSelector('.edit'); await wait(1200); await page.click('.edit .more'); await page.waitForFunction(() => document.querySelector('.sheet .btn.wide') && !document.querySelector('.sheet .btn.wide').disabled, null, { timeout: 60000 }); await wait(900);
  const st = () => page.evaluate(() => { const v = document.querySelector('.preview video'), b = document.querySelector('.preview .play'); return { low: !v.autoplay, time: +v.currentTime.toFixed(2), paused: v.paused, still: !!document.querySelector('.preview .wait'), button: !b.hidden }; });
  console.log(JSON.stringify(await st())); await page.screenshot({ path: `${out}/lp${low ? 1 : 0}.png` }); if (low) { await page.click('.preview .play'); await wait(700); console.log('tapped', JSON.stringify(await st())); await page.screenshot({ path: `${out}/lp2.png` }); }
}
console.log('errors', errors.length, errors[0] || ''); await browser.close(); s.close();
