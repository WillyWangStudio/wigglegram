// Steps a person takes, for the scenarios.
import { open, wait, ready, account, UA_SAFARI, UA_APP } from './emu.mjs'; export { wait, account };
const S = '/tmp/huangpian/shots/'; export const PICS = ['b0.jpg', 'b1.jpg', 'b2.jpg'].map(n => S + n);
export async function person(url, opt = {}) {
  const o = await open({ url, quiet: true, scale: 1, ...opt }), { page, log } = o; const p = { ...o, f: null };
  p.start = async (ms = 1500) => { p.f = await ready(page); await wait(ms); return p.f; };
  p.shoot = async (files = PICS) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), p.f.click('text=相簿')]); await fc.setFiles(files); await p.f.waitForSelector('.edit', { timeout: 40000 }); await wait(700); };
  p.back = async () => { await p.f.click('[aria-label="回到相機"]'); await p.f.waitForSelector('.shoot'); await wait(700); };
  p.roll = async () => { await p.f.click('text=底片匣'); await wait(1500); return p.f.evaluate(() => document.querySelector('dialog[open]').innerText.replace(/\n+/g, ' | ')); };
  p.shut = async () => { await p.f.click('dialog[open] [aria-label="關閉"]'); await wait(400); };
  p.toast = () => p.f.evaluate(() => document.querySelector('.toast.on')?.textContent || '');
  p.toasts = async ms => { const seen = []; for (const end = Date.now() + ms; Date.now() < end; await wait(120)) { const t = await p.toast().catch(() => ''); if (t && seen.at(-1) !== t) seen.push(t); } return JSON.stringify(seen); };
  p.asks = () => p.f.evaluate(() => [...document.querySelectorAll('.note')].map(n => n.innerText.replace(/\n+/g, ' | ')));
  p.newest = () => p.f.evaluate(async () => { const { works } = await import(new URL('js/store.js', location.href)), l = await works.list(); return l.map(w => [w.id, w.kind, w.edit.look, w.thumb ? 'thumb' : 'no thumb', works.stored(w.id) ? 'in account' : 'NOT in account'].join(' ')); });
  /** The next visit on an iPhone: the browser has dropped what the page kept. */
  p.next = async (ms = 2500) => { await p.f.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); }); await page.reload(); await wait(700); return p.start(ms); };
  /** Refuse calls to the platform: what = 'upload' | 'asset delete' | 'set' | 'query' | 'delete'; times = how often. */
  p.refuse = async (what, status, times = 1e9, body = { error: 'refused by the test' }, path = /./) => { let n = 0; const hits = []; const re = /^(upload|asset delete)$/.test(what) ? (what === 'upload' ? /api\/frame\/blob\/.*\/upload/ : /api\/frame\/blob\/.*\/delete/) : /api\/frame\/db\/.*\/call/; const h = async r => { const hit = /blob/.test(r.request().url()) || (q => q.verb === what && path.test(q.path || q.collection || ''))(JSON.parse(r.request().postData() || '{}')); if (hit && n < times) { n++; hits.push(r.request().url().split('/').slice(-2).join('/').slice(0, 30) + ' ' + (JSON.parse(/db/.test(r.request().url()) ? r.request().postData() || '{}' : '{}').path || '').split('/').slice(-2).join('/')); return status ? r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }) : r.abort(); } return r.fallback(); }; await page.route(re, h); return { hits, get n() { return n; }, stop: () => page.unroute(re, h) }; };
  p.slow = async (re, ms) => { await page.route(re, async r => { await wait(ms); await r.continue().catch(() => {}); }); };
  return p;
}
