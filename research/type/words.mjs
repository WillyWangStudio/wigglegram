// Which characters the ready-made words need, by face: node research/type/words.mjs > words.json. build.py makes the small fonts out of that.
import { LAYOUTS, says, make } from '../../site/js/film/sheets.js'; import { clean } from '../../site/js/film/words.js';
const need = {}, add = (f, t) => { const s = need[f] ||= new Set(); for (const c of t) if (c.trim()) s.add(c); };
for (const l of LAYOUTS) for (const tongue of ['zh', 'en']) for (let say = 0; say < says(l.id, tongue); say++) for (let day = 0; day < 366; day += say ? 200 : 1) for (const b of make(l.id, { tongue, say, date: new Date(2028, 0, 1 + day) }).list) if (!b.k) add(b.f, clean(b.t));
process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(need).map(([f, s]) => [f, [...s].sort().join('')]))));
