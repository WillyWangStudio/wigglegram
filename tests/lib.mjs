// A small file server and a phone-sized Chromium for the browser tests.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), scratch = process.env.SCRATCH || '/tmp/huangpian';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.gif': 'image/gif', '.txt': 'text/plain', '.webm': 'video/webm', '.heic': 'image/heic' };
/** rule(path, method, request): 'cut' ends the line without an answer, 'hang' never answers */
export async function serve({ base = root, headers = {}, rule } = {}) {
  const s = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]), act = rule?.(p, q.method, q); if (act === 'hang') return; if (act === 'cut') return void q.socket.destroy(); const f = p.startsWith('/scratch/') ? path.join(scratch, p.slice(9)) : path.join(base, p.endsWith('/') ? p + 'index.html' : p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end('no'); }
    const type = types[path.extname(f).toLowerCase()]; if (!type && !p.startsWith('/scratch/')) { r.statusCode = 415; return r.end('unsupported media type'); } // claude.ai does not hand out .bin, .dat and the like
    r.setHeader('content-type', type || 'application/octet-stream'); r.setHeader('cache-control', 'no-store'); for (const [k, v] of Object.entries(headers)) r.setHeader(k, v); fs.createReadStream(f).pipe(r);
  }).listen(0); await new Promise(r => s.on('listening', r)); return { url: 'http://localhost:' + s.address().port, close: () => { s.closeAllConnections?.(); s.close(); } };
}
/** launch: how the browser itself is started. folder: where it keeps what it writes down, for a test that looks in there */
export async function phone({ width = 393, height = 720, scheme = 'light', scale = 1.5, args = [], quiet = false, launch = {}, folder = null, ...more } = {}) {
  const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'), start = { args: ['--use-fake-ui-for-media-stream', ...args], ...launch }, looks = { viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme, hasTouch: true, isMobile: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei', acceptDownloads: true, ...more };
  const browser = folder ? await chromium.launchPersistentContext(folder, { ...start, ...looks }) : await chromium.launch(start), context = folder ? browser : await browser.newContext(looks), page = await context.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); if (!quiet) console.log('  [console]', m.text().slice(0, 400)); } }); page.on('pageerror', e => { errors.push(e.message); console.log('  [error]', e.message, (e.stack || '').split('\n')[1] || ''); });
  return { browser, context, page, errors };
}
