// Import a clip, then make every kind of file and check it: node tests/export.mjs <outdir> <clip> [formats]
import { serve, phone } from './lib.mjs'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [out, clip, list = '影片,GIF,底片條,照片'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const s = await serve(), { browser, page, errors } = await phone({ height: 740, scale: 2 }), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
await page.goto(s.url + '/site/'); await page.waitForSelector('.shoot .film'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=相簿')]); await fc.setFiles(clip.split(','));
await page.waitForSelector('.edit', { timeout: 120000 }); log('edit'); await page.evaluate(() => document.querySelector('.note .plain, .note .btn')?.click()); await page.click('.edit .more'); await page.waitForSelector('.sheet.on');
for (const f of list.split(',')) {
  await page.click(`.sheet .seg button:has-text("${f}")`); await page.waitForTimeout(400); await page.waitForFunction(() => !document.querySelector('.sheet .btn.wide').disabled, null, { timeout: 120000 }); log(f, await page.textContent('.sheet .dim[role=status]')); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/export-${f}.png` });
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('.sheet .btn.wide')]), file = `${out}/${d.suggestedFilename()}`; await d.saveAs(file); log(f, file, fs.statSync(file).size);
  if (/mp4$/.test(file)) console.log(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_name,profile,level,pix_fmt,color_range,color_space,color_primaries,color_transfer,width,height,r_frame_rate,nb_read_frames,duration', '-of', 'default=nw=1', file]).toString().replace(/\n/g, ' '));
}
log('errors', errors.length); await browser.close(); s.close();
