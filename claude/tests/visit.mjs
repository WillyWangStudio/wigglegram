// A visit in the Claude app, for tests: the page in a frame, with the storage of claude.ai imitated (mock.mjs), so that it can be left and opened again.
import { serve, phone } from './lib.mjs'; import { mockClaude } from './mock.mjs';
export const APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Claude', wait = ms => new Promise(r => setTimeout(r, ms));
/** settings: what the person has answered and chosen before. before: a script for the page. rule: see serve(). delay: ms of every answer of the account. */
export async function visit({ settings = {}, delay = 60, before, rule, ...more } = {}) {
  const s = await serve({ rule }), o = await phone({ height: 740, scale: 1, userAgent: APP, ...more }), { context, page } = o, m = await mockClaude(context, { live: false, delay });
  await context.route('**/frame.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name=viewport content="width=device-width"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style><iframe src="/site/" allow="camera"></iframe>' }));
  m.docs.set('data/users/u_test/settings', { kind: 'settings', at: Date.now() - 3600e3, v: { cloud: true, 'seen.edit': 1, 'seen.one': 1, 'seen.clip': 1, 'seen.many': 1, ...settings } }); if (before) await context.addInitScript(before);
  const p = { ...o, m, f: null, bad: 0, t0: Date.now(),
    say: (...a) => console.log(((Date.now() - p.t0) / 1000).toFixed(1).padStart(6), ...a),
    ok: (what, good, more = '') => { if (!good) p.bad++; console.log(good ? 'ok ' : 'BAD', what, typeof more === 'string' ? more : JSON.stringify(more)); },
    /** Open the page. fresh: as after the app was closed: the browser has kept nothing */
    start: async (ms = 900) => { await page.goto('about:blank'); await page.goto(s.url + '/frame.html'); p.f = await (await page.waitForSelector('iframe')).contentFrame(); await p.f.waitForSelector('.shoot .film', { timeout: 60000 }); await p.f.evaluate(async () => { const at = n => new URL('js/' + n + '.js', location.href).href; window.__app = (await import(at('app'))).app; window.__store = await import(at('store')); }); await wait(ms); return p.f; },
    wipe: () => p.f.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); }),
    /** Tap something that opens the camera or the library. -> the file chooser */
    camera: async (sel = '.shutter') => (await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), p.f.click(sel)]))[0],
    closed: async () => p.f.evaluate(() => document.querySelector('input[type=file]').dispatchEvent(new Event('cancel'))),
    works: () => [...m.docs].filter(([k]) => k.includes('/lists/works/')).map(([k, v]) => ({ id: k.split('/').pop(), ...v })),
    toast: () => p.f.evaluate(() => document.querySelector('.toast.on')?.textContent || '').catch(() => ''),
    until: async (test, ms = 30000, every = 100) => { let v; for (const end = Date.now() + ms; Date.now() < end; await wait(every)) if (v = await test()) return v; return v; },
    /** The picture on the table moves, with all of its views */
    moves: () => p.f.waitForFunction(() => { const t = window.__app.stage; return !!document.querySelector('.edit') && t.player.n > 1 && t.wait.hidden && !t.pending; }, null, { timeout: 90000, polling: 50 }),
    back: async () => { await p.f.click('.edit [aria-label="回到相機"]'); await p.f.waitForSelector('.shoot .film'); await wait(500); },
    roll: async (n = 1) => { await p.f.click('.shoot .deck .side:last-child'); await p.f.waitForFunction(n => document.querySelectorAll('dialog[open] .work').length >= n, n, { timeout: 60000 }); await wait(300); },
    shut: async () => { await p.f.click('dialog[open] [aria-label="關閉"]'); await wait(400); },
    end: async () => { await o.browser.close(); s.close(); return p.bad; } };
  return p;
}
