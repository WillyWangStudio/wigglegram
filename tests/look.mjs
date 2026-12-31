// node tests/look.mjs <out.png> <picture url> '<json items>' [width] [height] [show]
import { serve, phone } from './lib.mjs'; const [, , out, url, items, w = '1100', h = '900', show = '260', scale = '1'] = process.argv;
const s = await serve(), { browser, page } = await phone({ width: +w, height: +h, scale: +scale }); await page.goto(s.url + '/tests/look.html'); await page.waitForFunction('window.ready');
await page.evaluate(([u, it, show]) => sheet(u, it === 'SETS' ? SETS.map(q => ({ look: q.look, adj: q.adj, layout: { ...q.layout, date: { on: q.layout.date } }, label: q.name })) : JSON.parse(it), { show }), [url, items, +show]); await page.screenshot({ path: out, fullPage: true }); await browser.close(); s.close();
