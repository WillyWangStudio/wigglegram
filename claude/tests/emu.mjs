// Opens the emulated claude.ai viewer in a phone-sized Chromium and returns { page, frame(), ... }.
import { createRequire } from 'node:module'; import fs from 'node:fs';
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const UA_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Claude';
export const UA_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Mobile/15E148 Safari/604.1';
export async function open({ url, ua = UA_APP, width = 393, height = 760, scale = 2, scheme = 'light', args = [], quiet = false, mobile = false } = {}) {
  const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'); const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--disable-site-isolation-trials', '--disable-features=IsolateOrigins,site-per-process', ...args] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme, hasTouch: true, isMobile: mobile, locale: 'zh-TW', timezoneId: 'Asia/Taipei', acceptDownloads: true, userAgent: ua });
  const page = await context.newPage(), errors = [], t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1);
  const bare = t => t.replace(/\?[^\s:)]*/g, '');
  page.on('console', m => { if (/Unrecognized (Content-Security-Policy|feature)|GPU stall|allowfullscreen|i18n/.test(m.text() + (m.location().url || ''))) return; if (['error', 'warning'].includes(m.type())) { errors.push(m.text()); if (!quiet) console.log(at(), ' [' + m.type() + ']', bare(m.text()).slice(0, 420), bare(m.location().url || '').slice(-60)); } });
  page.on('pageerror', e => { errors.push(e.message); if (!quiet) console.log(at(), ' [pageerror]', e.message.slice(0, 300)); });
  await page.goto(url);
  const frame = async () => { for (let i = 0; i < 100; i++) { const f = page.frames().find(f => /\.frame\.localhost/.test(f.url())); if (f) return f; await wait(100); } return null; };
  return { browser, context, page, errors, at, frame, log: (...a) => console.log(at(), ...a) };
}
/** The frame of the app once a selector is there, whatever the shell does to its frames meanwhile. */
export async function ready(page, sel = '.shoot .film', ms = 25000) { for (const end = Date.now() + ms; Date.now() < end; await wait(150)) for (const f of page.frames()) if (/\.frame\.localhost|\/site\//.test(f.url())) { try { if (await f.evaluate(s => !!document.querySelector(s), sel)) return f; } catch { /* went away */ } } throw new Error('no frame with ' + sel); }
/** Makes n works from the example, as if they had been shot, through the app's own modules; keep: also into the account. */
export const seed = (f, n = 1, keep = true) => f.evaluate(async ([n, keep]) => { const at = p => new URL('js/' + p, location.href).href, { sample } = await import(at('sample.js')), { works } = await import(at('store.js')), { app } = await import(at('app.js')); const s = await sample(), ids = []; if (keep) await works.decide(true); for (let i = 0; i < n; i++) { const { sample: _, thumb: __, ...r } = s, w = { ...r, id: 'my' + (Date.now() + i).toString(36) + i, created: Date.now() + i }; w.edit = app.startEdit(w); await works.save(w); if (keep) await works.upload(w); ids.push(w.id); } return ids; }, [n, keep]);
/** What is in the account now. */
export const account = f => f.evaluate(async () => { const u = await (await claude.use('user')).id(), db = await claude.use('db'), w = await db.collection('data/users/' + u + '/lists/works').get(), d = await db.collection('data/users/' + u).get(), l = await (await claude.use('assets')).list(); return { rows: w.docs.map(x => x.id), docs: d.docs.map(x => x.id + (x.data().name ? ':' + x.data().name : '') + (x.data().gone ? ':gone' : '')), files: l.assets.map(a => a.contentType + ' ' + a.sizeBytes), usage: l.usage }; });
