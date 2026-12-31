# Lists every module that the page loads at its start in index.html, so that the phone fetches them all at once and not in five rounds.
# python3 -I tests/preload.py          rewrites the list
# python3 -I tests/preload.py check    only says whether it is up to date
import re, os, sys
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site'); seen = []
def visit(p):
    if p in seen: return
    seen.append(p); text = open(os.path.join(root, p), encoding='utf-8').read()
    for m in re.finditer(r'^\s*(?:import|export)\s*(?:[\w*{][^;\'"]*?\bfrom\s*)?[\'"](\.[^\'"]+)[\'"]', text, re.M): visit(os.path.normpath(os.path.join(os.path.dirname(p), m[1])))
visit('js/main.js')
# The modules that a later tap needs come through part() in js/part.js. Such a one may import only what is there from the start, or a phone that lost the net for a moment cannot ask for it again.
code = {os.path.relpath(os.path.join(d, n), root).replace(os.sep, '/'): open(os.path.join(d, n), encoding='utf-8').read() for d, _, ns in os.walk(os.path.join(root, 'js')) for n in ns if n.endswith('.js') and '.min.' not in n}
want = {m for t in code.values() for m in re.findall(r"\bpart\('([\w/.-]+)'\)", t)} - {'sample', 'pack'}; have = re.findall(r"'([^']+)'", re.search(r'const LATER = \[(.*?)\]', code['js/main.js'])[1]) # those two: asked for by themselves, and only when there is no work yet
if set(have) != want: print('LATER in js/main.js should hold', sorted(want), 'and holds', have); sys.exit(1)
for f in sorted(want | {'sample', 'pack'}):
    for m in re.finditer(r'^\s*import\s*(?:[\w*{][^;\'"]*?\bfrom\s*)?[\'"](\.[^\'"]+)[\'"]', code.get(f'js/{f}.js', ''), re.M):
        got = os.path.normpath(os.path.join('js', os.path.dirname(f), m[1]))
        if got not in seen: print(f'js/{f}.js imports {got}, which is not there from the start: ask for it with part()'); sys.exit(1)
page = os.path.join(root, 'index.html'); old = open(page, encoding='utf-8').read()
# As imports of one script, not as <link rel="modulepreload">: with those Safari does not even ask again for a file that failed when the page is loaded anew.
block = '<!-- modules of the start, written by tests/preload.py -->\n<script type="module">\n' + ''.join(f"import './{p}';\n" for p in seen) + '</script>\n<!-- end of modules -->\n'
new = re.sub(r'<!-- modules of the start.*?<!-- end of modules -->\n', lambda m: block, old, flags=re.S)
if sys.argv[1:] == ['check']: print('up to date' if new == old else 'NOT up to date'); sys.exit(new != old)
open(page, 'w', encoding='utf-8').write(new); print(len(seen), 'modules')
