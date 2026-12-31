// The WebGL renderer against the CPU reference in research/, film by film. node tests/film.mjs [picture] [width]
import { serve, phone } from './lib.mjs';
const NAMES = { none: null, noon: 'gold200', holiday: 'ultra400', skin: 'portra400', mint: 'mint400', shade: 'green400', lamp: 'night800', vivid: 'vivid50', clear: 'cool100', flash: 'flash800', expired: 'expired', instant: 'instant', street: 'street400', push: 'push3200', silver: 'silver', haze: 'purple', ccd: 'ccd2004' };
const s = await serve(), { browser, page } = await phone(); await page.goto(s.url + '/tests/film.html'); await page.waitForFunction('window.ready', null, { timeout: 15000 });
const pic = process.argv[2] || 'kodim04.png', w = +(process.argv[3] || 540); console.log(await page.evaluate(([u, w]) => make(u, w), [`/scratch/research/film-look/test/${pic}`, w]));
for (const [id, ref] of Object.entries(NAMES)) { const ms = await page.evaluate(id => look(id, {}, { grain: { amount: 0 } }), id); console.log(id.padEnd(8), ms.toFixed(0) + 'ms', JSON.stringify(await page.evaluate(r => against(r, { grain: { amount: 0 } }), ref))); }
await browser.close(); s.close();
