// The iPhone widget (claude/widget) and this page: every key opens the page at its public address, in the phone's browser and never in Claude, and the page shows what the key says.
// A tap on the widget loads the page anew, so each key is tried that way, as somebody who was here before; a few also on a first visit, and while the page is open. node tests/widget.mjs <outdir>
import { host } from './host.mjs'; import { checks } from './page.mjs'; import { phone } from './lib.mjs'; import fs from 'node:fs'; import vm from 'node:vm';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const { check, fail, end } = checks(), near = f => new URL(f, import.meta.url), file = [near('../claude/widget/widget.js'), near('../widget/widget.js')].find(f => fs.existsSync(f));
const HOME = /property="og:url" content="([^"]+)"/.exec(fs.readFileSync(near('../site/index.html'), 'utf8'))[1];

/* ---------- the widget's code, with nodes that only remember what they were made of ---------- */
const made = Symbol('node'), isNode = x => !!x?.[made], g = { console };
const node = (type, first) => (...list) => { const n = { [made]: true, type, props: {}, kids: [], text: '' }; for (const x of list.flat(9)) if (isNode(x)) n.kids.push(x); else if (typeof x === 'string' || typeof x === 'number') { if (first && !(first in n.props)) n.props[first] = x; else n.text += x; } else if (x && typeof x === 'object') Object.assign(n.props, x); return n; };
for (const t of ['VStack', 'HStack', 'ZStack', 'Text', 'Rectangle', 'Circle', 'Path', 'Button']) g[t] = node(t); g.Icon = node('Icon', 'name'); g.Link = node('Link', 'url');
vm.createContext(g); vm.runInContext(fs.readFileSync(file, 'utf8'), g); const of = name => vm.runInContext(name, g), widget = of('widget'), links = new Map();
const walk = (n, in_ = null) => { if (n.type === 'Link') { in_ = n.props.url; if (!links.has(in_)) links.set(in_, new Set()); } if (in_ && n.text) links.get(in_).add(n.text); n.kids.forEach(k => walk(k, in_)); };
for (const [family, width, height] of [['small', 162, 162], ['medium', 342, 162], ['large', 342, 358], ['extraLarge', 342, 554], ['extraWide', 742, 358]]) for (const hour of [3, 7, 12, 16, 20]) for (const step of [0, 5]) {
  const now = new Date(2027, 0, 1, hour).getTime(), state = { slot: of('slotOf')(now), step }; walk((family === 'extraWide' ? widget.extraWide : widget.render)({ state, family, width, height, now }));
}
const names = new Map([...of('FILMS'), ...of('SETS')].map(f => [f.id, f.name])), modes = new Map([...of('WAYS').map(m => [m.id, m.name]), ['mode-sweep', '掃拍']]);
check('no key leads anywhere but to this page', [...links.keys()].filter(u => !u.startsWith(HOME + '#')), []); const ids = [...links.keys()].map(u => u.slice(HOME.length + 1));
check('all films, all sets, all ways to shoot, the works, and the page itself', ids.slice().sort(), [...names.keys(), ...modes.keys(), 'roll', 'shoot'].sort());
for (const [id, name] of [...names, ...modes, ['roll', '底片匣']]) check('the words on ' + id, [...links.get(HOME + '#' + id) || []].some(t => t === name || t.endsWith('・' + name)), true);

/* ---------- the page ---------- */
const h = await host(), at = h.url.replace(/\/?$/, '/'), seen = page => page.evaluate(() => ({ film: document.querySelector('.film[aria-selected=true] > span')?.innerText.trim(), mode: document.querySelector('.modes [aria-checked=true]')?.innerText.trim(), sheet: document.querySelector('dialog[open] h2')?.innerText ?? null, screen: document.querySelector('.screen')?.classList[1], hash: location.hash }));
/** What has to be true once this key has done its work */
const want = id => s => s.hash === '' && s.screen === 'shoot' && (id === 'roll' ? s.sheet === '底片匣' : s.sheet === null) && (!names.has(id) || (s.film || '').startsWith(names.get(id))) && (!modes.has(id) || s.mode === modes.get(id));
const shows = async (page, id, tag) => { let s; for (let n = 0; n < 60; n++) { s = await seen(page).catch(() => ({})); if (want(id)(s)) return check(tag + id, true, true); await page.waitForTimeout(250); } check(tag + id, s, names.get(id) || modes.get(id) || id); };
const open = async (page, id) => { await page.goto('about:blank'); await page.goto(at + '#' + id); await page.waitForSelector('.shoot .film', { timeout: 30000 }); };
for (const id of ['film-lamp', 'set-night', 'mode-clip', 'mode-sweep', 'roll']) { const { browser, page, errors } = await phone({ height: 740 }); try { await open(page, id); await shows(page, id, 'first visit: '); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/first-${id}.png` }); check('first visit: no error with ' + id, errors, []); } catch (e) { fail(e); } finally { await browser.close(); } }
{ const { browser, page, errors } = await phone({ height: 740 }); try {
  await open(page, 'shoot'); await shows(page, 'shoot', 'the page alone: ');
  for (const id of ids) { await open(page, id); await shows(page, id, 'again: '); }
  await open(page, 'shoot'); for (const id of ['film-vivid', 'mode-many', 'film-vivid', 'roll', 'set-zine', 'mode-one']) { await page.evaluate(id => { location.hash = id; }, id); await shows(page, id, 'while it is open: '); }
  check('no error', errors, []);
} catch (e) { fail(e); } finally { await browser.close(); } }
h.close(); end();
