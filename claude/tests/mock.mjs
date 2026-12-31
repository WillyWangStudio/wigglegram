// The storage part of claude.ai for tests: claude.use('db' | 'user' | 'assets' | 'downloads'), kept in this process so that it outlives a reload. As strict as the real one where that matters.
/** share: what mockClaude gave for another context, for a second page with the same account. me.down: this one has no net. me.rule(op, path or type): { code } is the answer to it, { hold } none ever. */
export async function mockClaude(context, { delay = 60, live = true, share = null } = {}) {
  const docs = share?.docs || new Map(), files = share?.files || new Map(), log = [], me = { docs, files, log, delay, down: false }; let n = 0, busy = new Set(); // me.delay: ms until an answer, may be changed at any time
  await context.exposeFunction('__m', async (op, a, b) => {
    await new Promise(r => setTimeout(r, me.delay)); if (me.down) throw new Error('unavailable'); const h = me.rule?.(op, op === 'upload' ? b : a); if (h?.hold) return new Promise(() => {}); if (h?.code) { log.push([op, a, h.code]); return { no: { code: h.code, message: h.code } }; } log.push([op, a]);
    if (op === 'list') return [...docs].filter(([k]) => k.startsWith(a + '/') && !k.slice(a.length + 1).includes('/')).map(([k, v]) => ({ id: k.slice(a.length + 1), v }));
    if (op === 'get') return docs.has(a) ? { v: docs.get(a) } : null;
    if (op === 'set') { if (busy.has(a)) throw new Error('two writes at once: ' + a); busy.add(a); try { if (a.split('/').length % 2) throw new Error('odd path ' + a); if (b.length > 262144) throw new Error('too big ' + a); await new Promise(r => setTimeout(r, me.delay)); docs.set(a, JSON.parse(b)); } finally { busy.delete(a); } return true; }
    if (op === 'update') { if (!docs.has(a)) return { no: { code: 'invalid_argument', message: 'no such document' } }; const into = (x, y) => { for (const [k, v] of Object.entries(y)) x[k] = v && x[k] && [v, x[k]].every(o => typeof o === 'object' && !Array.isArray(o)) ? into({ ...x[k] }, v) : v; return x; }; docs.set(a, into({ ...docs.get(a) }, JSON.parse(b))); return true; }
    if (op === 'delete') { docs.delete(a); return true; }
    if (op === 'upload') { const id = 'asset-' + (++n); files.set(id, { type: b, data: Buffer.from(a, 'base64') }); return { id, url: '/_blob/' + id, sizeBytes: files.get(id).data.length, contentType: b }; }
    if (op === 'assets') { let bytes = 0; for (const f of files.values()) bytes += f.data.length; return { assets: [...files.keys()].map(id => ({ id })), usage: { files: files.size, bytes, maxFiles: 5000, maxBytes: 2e9 } }; }
    if (op === 'unasset') { files.delete(a); return true; }
  });
  await context.route('**/_blob/*', r => { const f = files.get(r.request().url().split('/').pop()); f ? r.fulfill({ status: 200, contentType: f.type, body: f.data }) : r.fulfill({ status: 404, body: 'no' }); });
  await context.addInitScript(live => {
    const __m = async (...a) => { const x = await window.__m(...a); if (x?.no) throw x.no; /* a plain object, as in the real one */ return x; };
    const freeze = v => { if (v && typeof v === 'object') Object.values(v).forEach(freeze); return Object.freeze(v); }, plain = (v, at = '') => { if (v === undefined || typeof v === 'function' || typeof v === 'bigint' || (typeof v === 'number' && !Number.isFinite(v)) || ArrayBuffer.isView(v) || v instanceof Blob) throw new TypeError('not plain JSON at ' + at); if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) plain(x, at + '/' + k); return JSON.stringify(v); };
    const snap = (id, v) => ({ id, exists: v !== null, data: () => v === null ? undefined : freeze(v), metadata: { fromCache: false } }), doc = p => ({ id: p.split('/').pop(), get: async () => { const r = await __m('get', p); return snap(p.split('/').pop(), r ? r.v : null); }, set: async v => __m('set', p, plain(v)), update: async v => __m('update', p, plain(v)), delete: async () => __m('delete', p) });
    const collection = p => { if (p.split('/').length % 2 === 0) throw new Error('that path names a document: ' + p); return { doc: id => doc(p + '/' + id), get: async () => ({ docs: (await __m('list', p)).map(r => snap(r.id, r.v)), metadata: { fromCache: false } }) }; };
    const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    const spaces = { db: { collection, doc }, user: { id: async () => 'u_test', isOwner: async () => true }, assets: { upload: async (b, o) => { if (b.size > 32 * 1048576) throw Object.assign(new Error('too large'), { code: 'too_large' }); return __m('upload', await b64(b), o?.type || b.type); }, list: async () => __m('assets'), delete: async id => __m('unasset', id) }, downloads: { save: async ({ filename, data }) => { (window.__saved ||= []).push({ filename, size: data.size, type: data.type }); } }, permissions: { state: async () => live ? 'prompt' : 'unavailable' } };
    window.claude = Object.freeze({ hot: Object.freeze({ data: {}, snapshot() {}, ready: f => f({}) }), use: async name => { await new Promise(r => setTimeout(r, 80)); return spaces[name] ? Object.freeze(spaces[name]) : null; } });
  }, live);
  return me;
}
