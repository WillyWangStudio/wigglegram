// What the page still asks the net for between the picture and the file. claude.ai lets no browser keep the files of a page, so every line is a trip to the server
// (from Taiwan perhaps a fifth of a second), and one after the other they add up. Nothing should be listed after "photo".
// node bench/requests.mjs [one,many2,clip] [base]
import path from 'node:path'; const S = '/tmp/huangpian', base = process.argv[3] ? path.resolve(process.argv[3]) : path.resolve(import.meta.dirname, '..'), ways = (process.argv[2] || 'one,many2,clip').split(',');
const { serve, phone } = await import(path.join(base, 'tests/lib.mjs')), s = await serve({ base }), wait = ms => new Promise(r => setTimeout(r, ms)), rounds = +(process.env.ROUNDS || 2);
for (const way of ways) {
  const { browser, page, errors, context } = await phone({ height: 740, scale: 1 }); let t0 = 0, name = 'start', on = false; const log = [];
  context.on('request', q => { const u = q.url(); if (on && !/^(blob|data):/.test(u) && !u.includes('/scratch/')) log.push(`${name} +${Date.now() - t0} ms  ${u.split('/site/')[1] || u}`); }); const at = n => { name = n; t0 = Date.now(); };
  await page.addInitScript(() => addEventListener('click', e => { const a = e.target.closest?.('a[download]'); if (a) { e.preventDefault(); window.__file = performance.now(); } }, true));
  if (way === 'one') { await page.goto(s.url + '/site/#mode-one'); await page.evaluate(async () => { const { settings } = await import('/site/js/store.js'); settings.set('seen.one', 1); }); await wait(500); await page.goto('about:blank'); }
  await page.goto(s.url + '/site/#mode-' + (way === 'one' ? 'one' : way === 'clip' ? 'clip' : 'many')); await page.waitForSelector('.shoot .film'); await page.evaluate(async () => { window.__app = (await import('/site/js/app.js')).app; }); await wait(6000); on = true;
  const press = async files => { at('shutter'); const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('.shutter')]); await wait(4000); at('photo'); await c.setFiles(files); };
  for (let r = 0; r < rounds; r++) {
    console.log(`\n${way}, round ${r + 1}`); log.length = 0; await page.evaluate(() => { window.__file = 0; });
    if (way === 'one') await press([`${S}/shots/b${1 + r}.jpg`]); else if (way === 'clip') await press([`${S}/pics/clip.mp4`]);
    else { const n = +way.slice(4); for (let i = 0; i < n; i++) { await press([`${S}/pics/v${1 + i}.jpg`]); await page.waitForFunction(k => document.querySelectorAll('.tray .shot').length === k, i + 1); } await wait(1500); at('develop'); await page.click('.tray .btn:last-child'); }
    await page.waitForFunction(() => { const t = __app.stage; return !!document.querySelector('.edit') && t.player.n > 1 && t.wait.hidden && !t.pending; }, null, { timeout: 120000, polling: 50 }); await wait(300); at('save'); await page.click('.save .btn:not(.more)');
    for (let i = 0; i < 400 && !await page.evaluate(() => window.__file); i++) { await wait(100); if (await page.evaluate(() => /做好了/.test(document.querySelector('.toast.on')?.innerText || ''))) await page.click('.save .btn:not(.more)'); }
    console.log(log.join('\n') || 'nothing'); at('back'); await page.click('.edit .bar .tool'); await page.waitForSelector('.shoot .film'); await wait(2500);
  }
  console.log('errors', errors.length); await browser.close();
}
s.close();
