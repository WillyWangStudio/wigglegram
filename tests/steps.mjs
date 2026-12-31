// Every step of every dial changes the recipe: on every film, with the other dials at rest and with each of them turned far to one side. A dead stretch is a dial that "does nothing". node tests/steps.mjs [film,film]
// Recipes only (resolve), no picture: tests/weak.mjs and tests/dials.mjs look at what can be seen.
import { LOOKS, ADJ, adjBase, dialFor, resolve, lookById } from '../site/js/film/looks.js';
const only = process.argv[2]?.split(','), films = LOOKS.filter(l => !only || only.includes(l.id)), KEYS = Object.keys(ADJ); let bad = 0, steps = 0; const lines = [];
/** Is the dial offered at all with this edit? As in ui/edit.js. */
const offered = (k, id, adj) => { const f = lookById(id).film; return !(k === 'strength' && f.neutral) && !((k === 'sat' || k === 'chroma') && f.bw) && !(k === 'grainSize' && !(resolve(id, adj).grain.amount > 0)); };
const recipe = (id, adj) => JSON.stringify(resolve(id, adj), (k, v) => typeof v === 'number' ? +v.toFixed(7) : v);
/** -> [dead steps, all steps, where they are] of dial k of a film, on top of adj */
function walk(id, k, adj) {
  const d = dialFor(k, id, adj), at = v => recipe(id, { ...adj, [k]: d.keep(v) }), n = Math.round((d.max - d.min) / d.step); let was = at(d.min), dead = 0, where = [];
  for (let i = 1; i <= n; i++) { const now = at(d.min + i * d.step); if (now === was) { dead++; where.push(i); } was = now; } return [dead, n, where.length ? `${where[0]}…${where.at(-1)}` : ''];
}
for (const { id, name } of films) for (const k of KEYS) {
  const ways = [['', {}]]; for (const o of KEYS) if (o !== k) for (const v of [ADJ[o].min, (ADJ[o].min + ADJ[o].base) / 2, (ADJ[o].max + ADJ[o].base) / 2, ADJ[o].max]) if (v !== ADJ[o].base) ways.push([`${o} ${v}`, { [o]: v }]);
  for (const [say, o] of ways) { const adj = { ...adjBase(), ...o }; if (!offered(k, id, adj)) continue; const [dead, n, where] = walk(id, k, adj); steps += n; if (dead > n * .06) { bad++; lines.push(`${id} ${name}: ${k}${say ? ' with ' + say : ''}: ${dead} of ${n} steps change nothing (${where})`); } }
}
for (const l of lines.slice(0, 60)) console.log('BAD', l); console.log(`${films.length} films, ${steps} steps`, bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
