// The rendered views -> site/sample/table.json, through the same code that a real sweep goes through: node research/make-sample.mjs <folder with 00.png …>
import { serve, phone } from '../tests/lib.mjs'; import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2], names = fs.readdirSync(dir).filter(f => /^\d+\.png$/.test(f)).sort(), s = await serve(), { browser, page } = await phone(); await page.goto(s.url + '/tests/blank.html');
const data = names.map(n => fs.readFileSync(path.join(dir, n)).toString('base64'));
const out = await page.evaluate(async data => {
  const { developShots, toJpeg, decode, verdict } = await import('/site/js/develop.js'), { Engine } = await import('/site/js/engine/client.js'), { pack } = await import('/site/js/pack.js'), shots = [];
  for (const [i, d] of data.entries()) { const b = await (await fetch('data:image/png;base64,' + d)).blob(), im = await createImageBitmap(b); shots.push({ blob: await toJpeg(im, im.width, im.height, .86), w: im.width, h: im.height, t: i * .1 }); }
  const w = await developShots(shots, new Engine()), a = w.analysis, file = await pack({ frames: w.frames, analysis: a, extra: null }); return { text: await file.text(), verdict: verdict(w), n: w.frames.length, ok: a.ok, parallax: a.parallax, kb: w.frames.map(f => Math.round(f.blob.size / 1000)) };
}, data);
fs.mkdirSync('site/sample', { recursive: true }); fs.writeFileSync('site/sample/table.json', out.text); console.log({ ...out, text: out.text.length }); await browser.close(); s.close();
