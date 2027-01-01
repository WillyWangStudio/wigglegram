// The alignment engine off the main thread. The small frames of a work stay in memory here, so that
// moving a slider only costs plan().
import { reduce, analyse, subset, plan, lockPivot, cropFor, subjectSpot, markOf, folded, unfolded } from './align.js';
import { Tracks } from './track.js';

const works = new Map(); // id -> { small: [...], a }
const KEEP = 2, MOST = 5; // so many are kept; more only while they are still coming in: a set in the tray, a clip and the shot in the finder may do that at once
let canvas = null, g = null, last = {}; // last: { id, a }, an analysis that came with plan()

function pixels(src) { // ImageBitmap -> what the analysis needs; the bitmap is freed
  if (!canvas) { canvas = new OffscreenCanvas(src.width, src.height); g = canvas.getContext('2d', { willReadFrequently: true, alpha: false }); }
  if (canvas.width !== src.width || canvas.height !== src.height) { canvas.width = src.width; canvas.height = src.height; }
  g.drawImage(src, 0, 0); const { width: w, height: h } = src; src.close?.();
  return reduce(g.getImageData(0, 0, w, h).data, w, h);
}
const remember = (id, w) => { works.delete(id); works.set(id, w); for (const [k, v] of works) if (k !== id && works.size > (v.a ? KEEP : MOST)) works.delete(k); };

const complete = (w, a) => w.small.length === a?.N && !w.small.includes(undefined);

/** A sweep is followed while it still comes in: every frame after the middle one brings one step forwards in time and one backwards. */
function followOn(w) {
  const { small, total, ahead } = w, ref = total >> 1; if (!total || w.a || !small[ref]) return;
  if (!ahead) w.ahead = new Tracks(small, ref, true, total); else if (ahead.alive) { ahead.step(); ahead.step(); }
}

const jobs = {
  /** Small frames arrive one by one (about 640 px on the long side), each is reduced and freed at once. total: how many a sweep will have. */
  feed({ id, i, frame, total }) { const w = works.get(id) || { small: [], a: null }; w.small[i] = pixels(frame); w.total = total; remember(id, w); return true; },
  analyse({ id, kind }, tell) {
    const w = works.get(id); if (!w) throw new Error('unknown work'); if (w.small.includes(undefined)) w.small = w.small.filter(Boolean);
    const { ahead } = w; w.ahead = null; w.a = analyse(w.small, { kind, onProgress: tell, ahead }); return folded(w.a);
  },
  /** Keep only these frames, in this order. */
  subset({ id, keep }) {
    const w = works.get(id); w.small = keep.map(i => w.small[i]); w.a = subset(w.a, keep);
    setTimeout(() => { if (!w.planned && works.has(id)) jobs.plan({ id, opts: {} }); }, 50); return true; // the first plan takes ten times as long as the next ones, because its code is new to the browser: better now, while the frames are printed
  },
  /** A stored work comes back: its small frames were fed before. false: some of them are missing, because this worker is new or other works came in between. */
  adopt({ id, analysis }) { const w = works.get(id); if (!w || !complete(w, analysis)) { works.delete(id); return false; } w.a = unfolded(analysis); remember(id, w); return true; },
  /** With all its frames? */
  has({ id }) { return !!works.get(id)?.a; },
  /** mark: which analysis is meant. null: it is not here and must come along. */
  plan({ id, analysis, mark, opts }) {
    const w = works.get(id); if (analysis) last = { id, a: unfolded(analysis) }; const a = [w?.a, last.id === id && last.a].find(a => a && (!mark || markOf(a) === mark)); if (!a) return null;
    const p = plan(a, opts), auto = a.ok && !p.flat ? subjectSpot(a, p.rho0) : { x: .5, y: .5 };
    if (w && a.ok && complete(w, a)) { w.planned = true; const l = lockPivot(a, p, w.small, opts.spot || null); p.moved = l.moved; p.crop = cropFor(p, opts); }
    p.spot = opts.spot || auto; return p;
  },
  forget({ id }) { works.delete(id); return true; }
};

self.onmessage = async ({ data: { n, job, args } }) => {
  try { self.postMessage({ n, ok: await jobs[job](args, p => self.postMessage({ n, p })) }); if (job === 'feed') followOn(works.get(args.id)); }
  catch (e) { self.postMessage({ n, error: String(e?.message || e) }); }
};
postMessage({ n: 0 }); // the scripts are there
