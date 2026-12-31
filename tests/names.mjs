// Every name that the code uses exists, and no code hides in a comment: node tests/names.mjs
// index.html has a few global functions of its own (here, app, got ...). A name that got lost in a module would quietly mean one of those, so only what an empty page and a worker bring counts as global.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { serve } from './lib.mjs';
const need = createRequire('/opt/node-tools/node_modules/'), { Linter } = need('eslint'), { chromium } = need('playwright'), root = path.resolve(import.meta.dirname, '..', 'site'); let bad = 0;
const s = await serve(), browser = await chromium.launch(), page = await browser.newPage(); await page.goto(s.url + '/no'); const names = await page.evaluate(async () => { const all = o => { const s = []; for (; o; o = Object.getPrototypeOf(o)) s.push(...Object.getOwnPropertyNames(o)); return s; }, w = new Worker(URL.createObjectURL(new Blob([`const all = ${all}; postMessage(all(self))`]))); return [...all(window), ...await new Promise(r => { w.onmessage = e => r(e.data); })]; }); await browser.close(); s.close();
const rules = Object.fromEntries('no-undef no-redeclare no-dupe-keys no-unreachable no-const-assign no-self-assign no-dupe-else-if no-func-assign no-import-assign no-duplicate-case no-unsafe-negation use-isnan valid-typeof no-dupe-args'.split(' ').map(r => [r, 2]));
const lint = new Linter({ configType: 'flat' }), config = { languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: Object.fromEntries(names.filter(n => /^[A-Za-z_$][\w$]*$/.test(n) && n !== 'constructor').map(n => [n, 'readonly'])) }, rules };
const code = /(^|[;{}] ?)(const|let|return|await) .*[=(;]|\b(const|let) \w+ = |=> \{|\)\) (return|await|const)/, files = fs.readdirSync(root, { recursive: true }).filter(f => /\.js$/.test(f) && !/\.min\.js$/.test(f));
for (const f of files) {
  const text = fs.readFileSync(path.join(root, f), 'utf8'), lines = text.split('\n'); for (const m of lint.verify(text, config)) { bad++; console.log('BAD', `${f}:${m.line}:${m.column}`, m.message); }
  for (const c of lint.getSourceCode()?.getAllComments() || []) if (c.type === 'Line' && lines[c.loc.start.line - 1].slice(0, c.loc.start.column).trim() && code.test(c.value)) { bad++; console.log('BAD', `${f}:${c.loc.start.line}`, 'code in a comment:', c.value.trim().slice(0, 160)); }
}
console.log(files.length, 'files,', names.length, 'names of the browser,', bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0);
