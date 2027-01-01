// The pictures that Chrome on Android shows when it asks whether the page shall be installed, and those of the short ways behind the icon (site/store/, named in site/app.webmanifest): made with the page itself and its own example. By hand, when the look of the page has changed: node tests/store.mjs
// What Chrome asks of them: 320 to 3840 pixels a side, no side longer than 2.3 times the other, all of the same shape. Small ones: Chrome on Android loads all four on the first visit, before it offers the page as an app at all, and shows them no wider than 400 pixels.
import { host } from './host.mjs'; import { phone } from './lib.mjs'; import { execFileSync as run } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const to = path.resolve(import.meta.dirname, '../site/store'), h = await host(), W = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(to, { recursive: true });
const { browser, page, errors } = await phone({ width: 400, height: 870, scale: 1, userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36' }); let n = 0;
await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })); // as an app of its own
const shot = async () => { await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.classList.remove('on'))); await W(300); const f = `${to}/${++n}.png`; await page.screenshot({ path: f }); run('ffmpeg', ['-v', 'error', '-y', '-i', f, '-q:v', '6', f.replace('.png', '.jpg')]); fs.unlinkSync(f); };
await page.goto(h.url.replace(/\/?$/, '/')); await page.waitForSelector('.shoot .film'); await W(2500); await shot();
await page.click('.chip'); await page.waitForSelector('.edit .film'); await W(3500); await page.locator('.edit .film').filter({ hasText: '薄荷' }).click(); await W(2600); await shot();
await page.click('.edit [data-tab=text]'); await page.waitForSelector('.cards .card'); await W(1500); await page.locator('.cards .card').filter({ hasText: '封面' }).click(); await W(3500); await shot();
await page.click('.edit [data-tab=tone]'); await W(900); await shot();
console.log(n, 'pictures', errors);
// and the small ones beside the words that come when the icon is held: one sign of ui/icons.js each, large enough for a round mask
const { icon } = await import('../site/js/ui/icons.js'), small = await browser.newPage({ viewport: { width: 192, height: 192 } });
for (const [name, sign] of [['one', 'camera'], ['clip', 'video'], ['roll', 'roll']]) { await small.setContent(`<body style="margin:0;height:192px;background:#dcd8d0;display:grid;place-items:center;color:#171614"><div style="width:96px;height:96px">${icon(sign).replace('<svg', '<svg style="width:96px;height:96px;display:block"')}</div>`); await small.screenshot({ path: path.join(to, name + '.png') }); }
await browser.close(); h.close();
