// The net fails for a moment while the parts that a later tap needs are coming in: the clip still opens and moves, and its file is made. node tests/late.mjs <clip> [webkit|-] [cut|hang]
//   cut: a second without a net, right when the later modules are asked for. Safari remembers modules that failed (js/part.js).   hang: workers' scripts that are never answered.
import { serve, phone } from './lib.mjs'; import fs from 'node:fs'; import { webkit, wait, scratchUrl } from './wk.mjs';
const [clip, engine] = process.argv.slice(2); let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok ' : 'BAD', what, more); };
const headers = { 'content-security-policy': JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers[0].headers.find(h => h.key === 'Content-Security-Policy').value }; // the strictest place where the page lives: only files may run there
const RULES = {
  cut() { let since = 0; const lost = new Set(); return { lost, rule: (p, m) => { if (m !== 'GET' || !/\/js\/(media\/(?!save|pick|bare)|export\.js)/.test(p)) return; since ||= Date.now(); if (Date.now() - since < 1000) { lost.add(p.split('/').pop()); return 'cut'; } } }; },
  hang() { const lost = new Set(); let n = 0; return { lost, rule: p => { if (/engine\/worker\.js$/.test(p) && !n++ || /gif\.worker\.js$/.test(p)) { lost.add(p.split('/').pop()); return 'hang'; } } }; }
};
for (const way of (process.argv[4] || 'cut,hang').split(',')) {
  const { rule, lost } = RULES[way](), s = await serve({ rule, headers }), url = s.url + '/site/#mode-clip'; let w, b, run;
  if (engine === 'webkit') { w = await webkit(); await w.go(url); await w.until('return !!document.querySelector(".shoot .film")', 15000); await w.prepare([scratchUrl(clip)]); run = code => w.later(code); }
  else { b = await phone({}); await b.page.goto(url); await b.page.waitForSelector('.shoot .film'); run = code => b.page.evaluate(`(async () => { ${code} })()`); }
  const until = async (code, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(200)) { const v = await run(code); if (v && !String(v).startsWith('ERR')) return v; } return null; }, tap = sel => run(`const e = document.querySelector(${JSON.stringify(sel)}); e?.click(); return !!e;`);
  await run(`window.__app = (await import(new URL('js/app.js', location.href).href)).app; window.__facts = (await import(new URL('js/env.js', location.href).href)).facts; return true;`); await wait(5000); // the later modules have been asked for
  if (w) await tap('.shutter'); else { const [c] = await Promise.all([b.page.waitForEvent('filechooser'), b.page.click('.shutter')]); await c.setFiles(clip); }
  const again = `const n = [...document.querySelectorAll('.note .btn')].find(b => /再試一次/.test(b.textContent)); n?.click();`, t = Date.now(); let asked = 0; const moves = await until(`if (document.querySelector('.note .btn') && !document.querySelector('.edit')) { ${again} } return !!document.querySelector('.edit') && window.__app.stage.player.n > 1;`, 60000); ok(`${way}: the clip moves`, !!moves, `after ${((Date.now() - t) / 1000).toFixed(1)} s, lost: ${[...lost].join(' ')}`);
  const made = await until(`return window.__facts['最近的輸出']`, 60000); ok(`${way}: its video is ready before anybody has asked for it`, /^mp4/.test(made || ''), made || 'no');
  if (way === 'hang') { await run(`document.querySelector('.note .btn:last-child')?.click(); return true;`); await wait(400); await tap('.edit .more'); await until(`return !!document.querySelector('.sheet.on')`, 5000); await run(`[...document.querySelectorAll('.sheet .seg button')].find(b => /GIF/.test(b.textContent)).click(); return true;`); const gif = await until(`const f = window.__facts['最近的輸出']; return /^gif/.test(f) && f;`, 60000); ok('hang: the GIF without its worker', !!gif, gif || 'no'); }
  if (w) await w.quit(); else await b.browser.close(); s.close();
}
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
