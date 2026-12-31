// First look at the whole app: node tests/app.mjs <outdir> [clip] ; walks through the screens and takes pictures
import { serve, phone } from './lib.mjs'; import fs from 'node:fs';
const out = process.argv[2] || '/tmp/app', clip = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const s = await serve(), { browser, page, errors } = await phone({ height: 700, scale: 2 }), shot = n => page.screenshot({ path: `${out}/${n}.png` }), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
await page.goto(s.url + '/site/'); await page.waitForSelector('.shoot .film', { timeout: 15000 }); await page.waitForTimeout(700); await shot('1-shoot'); log('shoot');
if (clip) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=相簿')]); await fc.setFiles(clip.split(',')); log('picked'); await page.waitForTimeout(500); await shot('2-busy');
  await page.waitForSelector('.edit', { timeout: 120000 }); log('edit'); await page.waitForTimeout(2500); await shot('3-edit'); await page.evaluate(() => document.querySelector('.note .plain, .note .btn')?.click());
  for (const [i, t] of ['晃動', '調色', '質感', '版面'].entries()) { await page.click(`.dock button:has-text("${t}")`); await page.waitForTimeout(500); await shot(`4-${i}-${t}`); }
}
log('errors', errors.length); await browser.close(); s.close();
