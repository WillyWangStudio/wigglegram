// A module that a later tap needs, also when the net was away for the moment in which it came. Safari remembers a module that did not load until the page is opened again, but only under its address:
// the same file with another ending is asked for anew. That is enough because such a file imports nothing but modules of the start (tests/preload.py looks after that). What else it needs it asks for here, too.
const turn = new Map();
/** name: the file below js/, without its ending. -> what it exports */
export async function part(name) {
  for (let left = 2; ; left--) { const n = turn.get(name) || 0; try { return await import(new URL(`./${name}.js${n ? '?' + n : ''}`, import.meta.url).href); } catch (e) { if ((turn.get(name) || 0) === n) turn.set(name, n + 1); if (!left) throw e; } }
}
