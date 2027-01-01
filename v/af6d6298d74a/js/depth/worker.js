// Two kinds of work for one photo, each in a module worker of its own: the network that finds out how far away everything is ('net', 'numbers', 'depth'),
// and the painter of the other viewpoints ('paint', 'photo', 'map', 'view'). Same-origin static files only, no shared memory.
// { id, op, ... } -> { id, ... } or { id, error }, and on the way { id, progress }
import { Share, STEPS, STAGES } from './net.js';
import { Painter } from './wiggle3d.js';
// relaxed SIMD (fused multiply-add) exists from Safari 27.3; the plain build runs everywhere
const RELAXED = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 19, 1, 17, 0, 65, 0, 253, 15, 65, 0, 253, 15, 65, 0, 253, 15, 253, 133, 2, 11) /* one f32x4.relaxed_madd */;
const post = (id, m, move = []) => postMessage({ id, ...m }, move), words = e => String(e?.message || e), give = (id, code) => { try { post(id, { code }); } catch { post(id, {}); } }; // a module that cannot be handed on is compiled again the next time
async function compile(f) { const url = new URL('./' + f, import.meta.url), r = await fetch(url); if (!r.ok) throw new Error(f + ' ' + r.status); return WebAssembly.compile(await r.arrayBuffer()); }

/* ---------- the network ---------- */
/** The other half's worker, seen from here. Messages come and go in turn. */
class Mate {
  constructor(port) { this.port = port; this.late = 0; this.got = []; port.onmessage = ({ data }) => { this.got.push(data); this.wake?.(); }; port.onerror = e => { e.preventDefault?.(); this.got.push({ error: e.message || 'no second worker' }); this.wake?.(); }; }
  send(m, move = []) { this.port.postMessage(m, move); }
  /** The next message, within so many seconds (0: whenever). They are counted one by one: a page that was put to sleep just goes on. late: how long we have waited for such in all */
  async next(s = 20) {
    const t = performance.now(); if (!this.got.length) await new Promise((yes, no) => { const dog = s && setInterval(() => { if (--s < 0) { clearInterval(dog); no(new Error('the other half is silent')); } }, 1000); this.wake = () => { clearInterval(dog); yes(); }; });
    this.late += performance.now() - t; const m = this.got.shift(); if (m.error) throw new Error(m.error); return m;
  }
}
let module, fresh, numbers, share, mate; // fresh: the engine has not run this code yet, share: our part, mate: who has the other half, if there are two
/** Runs a share to its end. */
async function run(s, other, tick = () => {}) {
  let sheet; for (let i = 0; i <= STEPS; i++) { s.step(i); if (other && i < STEPS) { sheet = s.mine(sheet); other.send(sheet, [sheet]); s.theirs(sheet = await other.next()); } tick(i / STEPS * .77); }
  for (let i = 0; i < STAGES; i++) { s.stage(i); tick([.82, .83, .84, .85, .92, .95, 1][i]); } return s.result();
}
async function alone() { mate?.port.terminate(); mate = null; if (share) await share.pour(numbers, 0, 1); else share = await Share.open(module, numbers); }
/** The worker with the other half: gets its numbers, then does its share of one photo after the other. */
async function help(m) {
  const other = new Mate(self); try { const s = await Share.open(m.module, m.numbers, 1, 2); other.send('ready'); for (;;) { const { input, ph, pw } = await other.next(0); other.late = 0; s.begin(input, ph, pw); const r = await run(s, other); other.send({ ...r, late: other.late }, [r.rows.buffer]); } } catch (e) { other.send({ error: words(e) }); }
}
/** What the network says to an input, ph x pw patches. late: the part of the time that one half waited for the other */
async function look(input, ph, pw, tick) {
  const t = performance.now(); if (mate) mate.late = 0; share.begin(input, ph, pw); mate?.send({ input, ph, pw }); const a = await run(share, mate, tick); if (!mate) return { disp: a.rows, late: 0 };
  const late = mate.late, b = await mate.next(), disp = new Float32Array(a.rows.length + b.rows.length); disp.set(a.rows, a.at); disp.set(b.rows, b.at); return { disp, late: Math.max(late, b.late) / (performance.now() - t) };
}
const net = {
  /** code: the module of an earlier time, pair: with a second worker for one half. Answers with the module. */
  async net({ id, code, pair }) { if (pair) try { mate = new Mate(new Worker(import.meta.url, { type: 'module' })); } catch { /* no workers inside of workers here */ } fresh = !code; module = code || await compile(WebAssembly.validate(RELAXED) ? 'dav2s-relaxed.wasm' : 'dav2s.wasm'); if (mate) try { await mate.next(0); } catch { mate.port.terminate(); mate = null; } /* its scripts are there too: the net may swallow a request, and single.js counts the seconds until this answer */ give(id, module); },
  /** numbers: Blob, calm: nobody waits yet */
  async numbers(m) {
    numbers = m.numbers; if (mate) try { mate.send({ op: 'help', module, numbers }); [share] = await Promise.all([Share.open(module, numbers, 0, 2), mate.next(8)]); } catch (e) { console.warn('one worker', e); mate.port.terminate(); mate = null; }
    if (!mate) await alone(); if (fresh && m.calm) await look(new Float32Array(8 * 8 * 588), 8, 8); post(m.id, {}); // Safari runs new code slowly until it has been used a little: a tiny picture gets that over with. It costs more than it saves when somebody waits already
  },
  /** input: what the network looks at -> disp: bigger = nearer, any scale */
  async depth({ id, input, ph, pw }) {
    const go = () => look(input, ph, pw, progress => post(id, { progress })); let d; try { d = await go(); } catch (e) { if (!mate) throw e; console.warn('once more with one worker', e); await alone(); d = await go(); } post(id, { ...d, pair: !!mate }, [d.disp.buffer]);
  }
};

/* ---------- the painter ---------- */
let painter;
const paint = {
  /** code: the module of an earlier time. Answers with the module. */
  async paint({ id, code }) { code ||= await compile('paint.wasm'); painter = await Painter.open(code); give(id, code); },
  rehearse({ id }) { painter.rehearse(); post(id, {}); },
  /** see: answers with what the network looks at. What else the photo needs is done while that is on its way. */
  photo({ id, rgba, w0, h0, w, h, dw, dh, see }) { const input = painter.photo(rgba, w0, h0, w, h, dw, dh, see); post(id, { input }, input ? [input.buffer] : []); painter.shrink(); },
  /** disp: 0..1, dw x dh. The layers follow at once: somebody will ask for views in a moment. */
  map({ id, disp, tier, auto }) { painter.map(disp); post(id, {}); painter.layers(tier, auto); },
  view({ id, t, pivot, tier, auto }) { painter.layers(tier, auto); const { buffer } = painter.view(t, pivot); post(id, { view: buffer }, [buffer]); }
};
const ops = { ...net, ...paint };
self.onmessage = async ({ data: m }) => { if (m.op === 'help') return help(m); try { await ops[m.op](m); } catch (e) { post(m.id, { error: words(e) }); } };
postMessage({ here: true }); // the scripts are there: for the worker that has started this one
