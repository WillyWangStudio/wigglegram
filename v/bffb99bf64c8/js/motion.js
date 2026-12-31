// The rhythm of a wigglegram, in ticks of 1/30 s, so that preview, video and GIF show the same thing.
export const TICK = 1000 / 30, SMOOTH = 24;
/** Which view is on at every tick of one loop. motion: { hold (ticks per view), order, count } */
export function loopOf(n, { hold = 3, order = 'pingpong', count = 4 } = {}) {
  hold = Math.max(1, Math.round(hold)); if (n < 2) return new Uint8Array(Math.max(1, hold));
  if (count >= SMOOTH) { // a swing like a pendulum: there and back in a second at the usual speed
    const T = Math.max(12, Math.round(hold * 10)), out = new Uint8Array(T);
    for (let i = 0; i < T; i++) { const p = order === 'pingpong' ? (1 - Math.cos(2 * Math.PI * i / T)) / 2 : i / T; out[i] = Math.min(n - 1, Math.round(p * (n - 1))); }
    return order === 'reverse' ? out.reverse() : out;
  }
  let seq = [...Array(n).keys()]; if (order === 'pingpong') seq = seq.concat(seq.slice(1, -1).reverse()); else if (order === 'reverse') seq.reverse();
  return Uint8Array.from(seq.flatMap(v => Array(hold).fill(v)));
}
/** Runs of equal views: [[view, ticks], ...] */
export function runs(loop) { const o = []; for (const v of loop) o.length && o[o.length - 1][0] === v ? o[o.length - 1][1]++ : o.push([v, 1]); return o; }
/** What a video is built from: one loop, or a few when they are very short. */
export const turnOf = loop => Math.ceil(15 / loop.length) * loop.length;
/** Ticks of a clip of about `seconds`, always whole turns, so that it repeats without a jump, and never under 3 s (shorter clips are refused by some apps). */
export const clipLength = (loop, seconds) => { const t = turnOf(loop); return Math.max(Math.ceil(90 / t), Math.round(seconds * 30 / t)) * t; };
