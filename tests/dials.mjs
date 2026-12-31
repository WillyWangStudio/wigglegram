// Every control of the light table does something that can be seen on the screen, and going back brings the old picture back.
// node tests/dials.mjs <outdir> <photo> <clip> <photo,photo,photo,photo> [webkit] [film,film]
// The controls are worked as a person does it (tabs, rail, dial, segments); the picture is what a screenshot shows.
import { serve, phone } from './lib.mjs'; import { webkit, scratchUrl } from './wk.mjs'; import fs from 'node:fs'; import path from 'node:path';
const [out, photo, clip, photos, engine = '', only = 'holiday,none,push,ccd'] = process.argv.slice(2), wk = engine === 'webkit'; fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (yes, ...a) => { if (!yes) bad++; console.log(yes ? 'ok ' : 'BAD', ...a); }, pad = (s, n) => String(s).padEnd(n);

/* ---------- a name in a shader that hides a setting of the same name: the setting then does nothing, or worse, and nobody is told ---------- */
const js = path.resolve(import.meta.dirname, '../site/js'), files = fs.readdirSync(js, { recursive: true }).filter(f => f.endsWith('.js')); let shaders = 0;
for (const f of files) for (const [, code] of fs.readFileSync(path.join(js, f), 'utf8').matchAll(/`([^`]*?\bvoid main\(\)[^`]*)`/g)) {
  shaders++; const head = [...code.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g)].flatMap(m => m[1].split(',').map(s => s.trim().replace(/\[.*/, ''))), body = code.replace(/\b(uniform|in|out)\s[^;]+;/g, '').replace(/\$\{[^}]*\}/g, '0'), own = new Set();
  for (const [, list] of body.matchAll(/\b(?:float|int|bool|[iub]?vec[234]|mat[234])\s+([a-zA-Z_][^;{]*?)[;{]/g)) { let depth = 0, part = ''; for (const c of list + ',') { if (c === '(' || c === '[') depth++; if (c === ')' || c === ']') depth--; if (c === ',' && depth <= 0) { own.add(part.trim().replace(/^(?:float|int|bool|[iub]?vec[234])\s+/, '').match(/^\w+/)?.[0]); part = ''; } else part += c; } }
  const both = head.filter(n => own.has(n)); if (both.length) ok(false, f, 'a local name hides the setting', both.join());
}
ok(shaders > 8, shaders, 'shaders: no setting is hidden by a local name');

/* ---------- a page in either engine ---------- */
const s = await serve(), W = 393, H = 740; let page, w, browser, errors; const at = s.url + '/site/index.html', nap = ms => new Promise(r => setTimeout(r, ms));
if (wk) { w = await webkit({ width: W, height: H, script: 120000 }); } else ({ browser, page, errors } = await phone({ width: W, height: H, scale: +(process.env.SCALE || 1) }));
const run = async (code, ...a) => { const r = wk ? await w.later('a.pop(); /* the answer of the driver */ ' + code, ...a) : await page.evaluate(([code, a]) => (0, eval)(`(async (...a) => { ${code} })`)(...a), [code, a]); if (typeof r === 'string' && r.startsWith('ERR ')) throw new Error(r); return r; };
const until = async (code, ms = 90000) => { for (const end = Date.now() + ms; Date.now() < end; await nap(120)) if (await run(code)) return true; throw new Error('never: ' + code.slice(0, 120)); };
const SETUP = `
  const { app } = await import('/site/js/app.js'); window.app = app; const css = new CSSStyleSheet(); css.replaceSync('.cap,.spot,.toast,.saving,.finder .tool{visibility:hidden!important}'); document.adoptedStyleSheets = [css]; // the rules of the page let no other style in
  window.$ = (q, t) => [...document.querySelectorAll(q)].find(e => !t || e.textContent.trim().startsWith(t)); window.two = () => new Promise(r => setTimeout(r, 25)); // no waiting for frames: without a graphics card they are slow, and a screenshot makes one
  window.calm = async () => { for (let i = 0; i < 3; i++) { await two(); await app.stage.calm(); } while (!app.stage.wait.hidden) await two(); await two(); };
  window.key = async (k, n = 1) => { const d = $('.ctl .dial'); d.focus(); for (let i = 0; i < n; i++) d.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); await calm(); return { now: +$('.ctl .dial').getAttribute('aria-valuenow'), says: $('.ctl .dial').getAttribute('aria-valuetext') }; };
  window.open = async (tab, id) => { $('.dock [data-tab=' + tab + ']').click(); await two(); const b = $('.rail [data-id="' + id + '"]'); if (!b) return null; b.click(); await calm(); const d = $('.ctl .dial'); return d ? { min: +d.getAttribute('aria-valuemin'), max: +d.getAttribute('aria-valuemax'), now: +d.getAttribute('aria-valuenow'), says: d.getAttribute('aria-valuetext') } : { seg: [...document.querySelectorAll('.ctl .seg button')].map(b => b.dataset.v), text: $('.ctl').innerText.trim() }; };
  window.rail = async tab => { $('.dock [data-tab=' + tab + ']').click(); await two(); return [...document.querySelectorAll('.rail button')].map(b => [b.dataset.id, b.innerText.trim().replace(/\\s+/g, ' ')]); };
  window.pick = async v => { $('.ctl .seg [data-v="' + v + '"]').click(); await calm(); };
  window.loop = () => { const p = app.stage.player; return [...p.loop].join(''); };
  window.shots = {}; window.diff = async (name, b64, from) => { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' })), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data; shots[name] = d; const e = shots[from]; if (!e) return null; if (e.length !== d.length) return [99, 1]; let sum = 0, seen = 0, n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { const x = Math.abs(d[i] - e[i]) + Math.abs(d[i + 1] - e[i + 1]) + Math.abs(d[i + 2] - e[i + 2]); sum += x / 3; if (x > 18) seen++; } return [sum / n, seen / n]; };`;
/** What the screen shows of the finder now, against an earlier look: [mean difference in steps of 256, share of the picture that differs visibly]. */
async function look(name, from) {
  if (!wk) await page.screenshot({ clip: { x: 0, y: 0, width: 4, height: 4 } }); let b64; if (wk) b64 = await run(`const c = document.querySelector('.finder').getBoundingClientRect(); window.__c = [c.x, c.y, c.width, c.height]; return 1;`) && await w.call('GET', w.B + '/screenshot'); else { const c = await run(`const c = $('.finder').getBoundingClientRect(); return [c.x, c.y, c.width, c.height];`); b64 = (await page.screenshot({ clip: { x: c[0], y: c[1], width: c[2], height: c[3] } })).toString('base64'); }
  if (process.env.KEEP) fs.writeFileSync(`${out}/${name}.png`, Buffer.from(b64, 'base64')); return run('return diff(...a)', name, b64, from || '');
}
async function bring(way, list) {
  if (wk) { await w.go(at + '#mode-' + way); await nap(300); await w.go('about:blank'); await w.go(at + '#mode-' + way); await nap(1800); await w.prepare(list.map(scratchUrl)); } else { await page.goto('about:blank'); await page.goto(at + '#mode-' + way); await page.waitForSelector('.shoot .film'); await nap(1300); } // the page looks after one second whether it stands: with its own `app`, that SETUP takes
  await run(SETUP); await until(`return !!$('.shoot .btn, .shoot button', '相簿') || !!$('[aria-label="相簿"]')`);
  if (wk) await run(`($('.shoot button', '相簿') || $('[aria-label="相簿"]')).click()`); else { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=相簿')]); await c.setFiles(list); }
  if (way === 'many' && list.length < 4) await until(`const b = $('.tray .btn'); if (b && !b.disabled && !b.hidden) { b.click(); return true; } return false;`);
  await until(`return !!$('.edit') && app.stage.wait.hidden && (app.stage.plan?.views.length || 0) > 1 && !app.stage.pending`); await run(`app.stage.onedition = () => {}; return 1`); /* no file is made ahead after each change: here that takes the time of ten changes */ await nap(900); await run(`$('.play').click(); await calm(); return 1`); // paused: the same view stays on
}

/* ---------- the sliders ---------- */
const SEEN = (d, k = 1) => d && (d[0] >= .9 * k || d[1] >= .008 * k), say = d => d ? `${d[0].toFixed(1)}/${(d[1] * 100).toFixed(1)}%` : '-', table = [];
async function sliders(name) {
  for (const tab of ['tone', 'feel']) for (const [id, label] of await run('return rail(a[0])', tab)) {
    const d = await run('return open(...a)', tab, id); await look('was'); const row = [name, label, `${d.min}…${d.max} at ${d.now}`]; let good = d.max > d.min;
    for (const [end, page, far] of [['End', 'PageUp', d.max - d.now], ['Home', 'PageDown', d.now - d.min]]) { // from its place to each end, by way of the middle
      const step = (d.max - d.min) / (id === 'ev' ? 80 : d.min < 0 ? 100 : 50), half = Math.round(far / step / 20); if (far < .12 * (d.max - d.min)) { row.push('no room'); continue; }
      let mid = null; if (half >= 1) { await run('return key(...a)', page, half); mid = await look('mid', 'was'); } const v = await run('return key(...a)', end), all = await look('end', 'was'), last = half >= 1 ? await look('end2', 'mid') : null;
      const k = /^grain/.test(id) && end === 'Home' ? .3 : 1, fine = SEEN(all, k) && (!mid || SEEN(mid, .22 * k)) && (!last || SEEN(last, .2 * k)); /* less grain than a film with little of it cannot be a large change */ if (!fine) good = false; row.push(`${end} ${v.says}: ${say(mid)} ${say(all)} ${say(last)}${fine ? '' : ' <<<'}`); await run(`return key('Delete')`);
    }
    const back = await look('back', 'was'), same = await run('return open(...a)', tab, id); if (!(back[0] < .25) || same.now !== d.now) { good = false; row.push(`does not come back: ${say(back)} ${same.now}`); } ok(good, pad(row[0], 12), pad(row[1], 6), row.slice(2).join(' | ')); table.push(row);
    if (id === 'leak') { await run(`await key('End'); return 1`); await look('leak'); await run(`$('.ctl [aria-label="換一種漏光"]').click(); await calm(); return 1`); ok(SEEN(await look('leak2', 'leak')), name, 'another light leak'); await run(`return key('Delete')`); }
  }
}
const film = id => run(`$('.dock [data-tab=film]').click(); await two(); const b = $('.edit .film[data-id="' + a[0] + '"]'); b.click(); await calm(); return app.edit.look`, id);

/* ---------- movement and frame ---------- */
async function motion(name, way) {
  const items = (await run(`return rail('motion')`)).map(x => x[0]), n0 = await run('return app.stage.plan.views.length');
  if (way !== 'many') { const seen = []; for (const v of (await run(`return open('motion', 'count')`)).seg) { await run('return pick(a[0])', v); seen.push(await run('return loop()')); } ok(new Set(seen).size === seen.length, name, '鏡頭數: every choice moves in its own way', seen.map(x => x.length).join()); await run('return pick(a[0])', '4'); } else ok(/張/.test((await run(`return open('motion', 'count')`)).text), name, '鏡頭數 says how many photos there are', n0);
  const hold = await run(`return open('motion', 'hold')`), slow = await run(`await key('Home'); return loop()`), fast = await run(`await key('End'); return loop()`); ok(slow.length > fast.length * 2, name, '速度', slow.length, fast.length, 'ticks'); await run(`return key('Delete')`);
  const order = [], q = await run(`return open('motion', 'order')`); for (const v of q.seg) { await run('return pick(a[0])', v); order.push(await run('return loop()')); } if (n0 > 2) { ok(new Set(order).size === 3, name, '方向', order.join(' ')); await run('return pick(a[0])', 'pingpong'); } else ok(/兩格/.test(q.text), name, '方向 says why it is not offered', q.text);
  if (items.includes('strength')) { // how far the first and the last view are apart
    const swing = `const r = app.stage.renderer, n = app.stage.plan.views.length, x = r.read(0).rgba, y = r.read(n - 1).rgba; let t = 0; for (let i = 0; i < x.length; i += 4) t += Math.abs(x[i + 1] - y[i + 1]); return t / x.length * 4;`, d = await run(`return open('motion', 'strength')`), usual = await run(swing); await look('was'); const most = await run(`return key('End')`), big = await run(swing), a1 = await look('end', 'was'); await run(`return key('Home')`); const small = await run(swing), a2 = await look('low', 'was');
    ok(small < .7 * usual && (big > 1.12 * usual || most.now <= d.now * 1.05), name, '立體感', [small, usual, big].map(x => x.toFixed(1)).join(' < '), 'dial to', most.says, say(a1), say(a2)); await run('return key(a[0])', 'Delete');
  }
  await run(`return open('motion', 'spot')`); await look('was'); const tap = (x, y) => run(`const c = app.stage.canvas.getBoundingClientRect(), e = t => new PointerEvent(t, { bubbles: true, pointerId: 1, button: 0, clientX: c.x + a[0] * c.width, clientY: c.y + a[1] * c.height }); app.stage.el.setPointerCapture = () => {}; app.stage.canvas.dispatchEvent(e('pointerdown')); app.stage.canvas.dispatchEvent(e('pointerup')); await calm(); return JSON.stringify(app.edit.motion.spot);`, x, y);
  const pivots = new Set(); let most = [0, 0]; for (const [x, y] of [[.5, .12], [.5, .55], [.15, .9], [.85, .5]]) { await tap(x, y); pivots.add(await run(`return (app.stage.plan.pivot ?? app.stage.plan.rho0).toFixed(3)`)); const d = await look('spot', 'was'); if (d[0] > most[0]) most = d; } ok(pivots.size > 1 && SEEN(most), name, '主體: another place stands still', [...pivots].join(), say(most));
  await run(`const b = $('.ctl .btn', '自動'); b.click(); await calm(); return 1`); ok((await look('back', 'was'))[0] < .3, name, '主體 自動 brings it back');
  if (items.includes('at')) { const d = await run(`return open('motion', 'at')`); if (d.min == null) ok(/位移都用上了/.test(d.text), name, '視角 says why it is not offered'); else { await look('was'); await run(`return key('End')`); const a = await look('end', 'was'); await run(`return key('Home')`); const b = await look('low', 'was'); ok(SEEN(a) || SEEN(b), name, '視角', say(a), say(b)); await run(`const b = $('.ctl .btn', '自動'); if (b) b.click(); await calm(); return 1`); } }
}
async function frame(name) {
  const shape = 'const c = app.stage.canvas; return (c.width / c.height).toFixed(2)', a = await run(`return open('frame', 'aspect')`), seen = []; for (const v of a.seg) { await run('return pick(a[0])', v); seen.push(await run(shape)); } ok(new Set(seen).size === seen.length, name, '比例', a.seg.map((v, i) => v + '=' + seen[i]).join(' ')); await run('return pick(a[0])', 'shot');
  const b = await run(`return open('frame', 'border')`), pics = []; for (const v of b.seg) { await run('return pick(a[0])', v); pics.push([v, await look('b-' + v, 'b-none')]); } ok(pics.slice(1).every(p => SEEN(p[1])), name, '邊框', pics.slice(1).map(p => p[0] + ' ' + say(p[1])).join(', ')); await run('return pick(a[0])', 'none');
  await run(`return open('frame', 'date')`); await look('was'); await run(`return pick('on')`); const on = await look('on', 'was'); await run(`const t = $('.ctl input'); t.value = "'24 1 2"; t.dispatchEvent(new Event('change', { bubbles: true })); await calm(); return 1`); const other = await look('other', 'on'); await run(`return pick('off')`); const off = await look('off', 'was'); ok(on[1] > .0004 && other[1] > .0002 && off[0] < .3, name, '日期', say(on), say(other), say(off));
  await run(`return open('frame', 'zoom')`); await look('was'); const z = await run(`return key('End')`), big = await look('zoom', 'was'); await run(`return key('Delete')`); ok(SEEN(big) && (await look('back', 'was'))[0] < .3, name, '縮放', z.says, say(big));
}

/* ---------- go ---------- */
try {
  if (photo && photo !== '-') { await bring('one', [photo]); for (const f of only.split(',')) { ok(await film(f) === f, 'film', f); await sliders(f); } await film('holiday'); await motion('單張', 'one'); await frame('單張'); }
  if (clip && clip !== '-') { await bring('clip', [clip]); await film('mint'); await motion('影片', 'clip'); await sliders('影片 mint'); await frame('影片'); }
  if (photos && photos !== '-') { await bring('many', photos.split(',')); await film('lamp'); await motion('多張', 'many'); await sliders('多張 lamp'); }
  if (!wk) { // with the finger, while it plays: the picture follows the drag and stays after it
    await run(`$('.play').click(); await two(); return open('tone', 'temp')`); await run(`const p = app.stage.player; window.__drawn = 0; const f = app.stage.renderer.setRecipe; app.stage.renderer.setRecipe = function (...a) { __drawn++; return f.apply(this, a); }; return 1`);
    const c = await run(`const c = $('.ctl .dial').getBoundingClientRect(); return [c.x + c.width / 2, c.y + c.height / 2]`), before = await run(`const r = app.stage.renderer.read(0).rgba; window.__was = r; return 1`); await page.mouse.move(...c); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(c[0] - i * 9, c[1]); await nap(30); }
    const mid = await run(`const r = app.stage.renderer.read(0).rgba; let t = 0; for (let i = 0; i < r.length; i += 4) t += Math.abs(r[i] - __was[i]); return [t / r.length * 4, __drawn, app.stage.player.now]`); await page.mouse.up(); await run('return calm()'); const end = await run(`const r = app.stage.renderer.read(0).rgba; let t = 0; for (let i = 0; i < r.length; i += 4) t += Math.abs(r[i] - __was[i]); return [t / r.length * 4, app.edit.adj.temp]`); ok(mid[0] > 1.5 && mid[1] >= 4 && end[0] > 1.5 && end[1] > .1, 'dragging 色溫 while it plays: during the drag', mid[0].toFixed(1), 'drawn', mid[1], 'times, after it', end[0].toFixed(1), 'at', end[1]);
  }
} catch (e) { ok(false, 'stopped:', e.stack?.split('\n').slice(0, 3).join(' ')); if (page) await page.screenshot({ path: out + '/stopped.png' }).catch(() => {}); else await w.shot(out + '/stopped.png').catch(() => {}); }
const said = wk ? await w.errors() : errors.filter(e => !/404/.test(e)); ok(!said?.length, 'errors of the page:', (said || []).slice(0, 5).join(' / ') || 'none');
console.log(bad ? `${bad} BAD` : 'all good'); wk ? await w.quit() : await browser.close(); s.close(); process.exit(bad ? 1 : 0);
