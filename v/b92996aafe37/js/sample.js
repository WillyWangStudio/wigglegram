// The example in the finder on the first day: six lenses in front of one table.
// Rendered for this page from Khronos glTF sample models, all of them public domain (CC0). Made by research/make-sample.mjs
import { part } from './part.js';
export async function sample() {
  const r = await fetch(new URL('../sample/table.json', import.meta.url)); if (!r.ok) throw new Error('sample ' + r.status);
  const { unpack } = await part('pack'), { frames, analysis, extra } = unpack(await r.text()); return { id: 'sample', created: Date.now(), kind: 'video', w: frames[0].w, h: frames[0].h, frames, analysis, extra, sample: true };
}
