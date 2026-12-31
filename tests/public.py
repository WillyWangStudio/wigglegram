# What the public address needs to know about the files of the page: the hash of the two scripts that stand in index.html (vercel.json lets no others run there), and the list, the headers and the version for site/sw.js.
# Where index.html has a line for the rules (<meta http-equiv="Content-Security-Policy">, only the public page has), they are written there too: then they hold also when a host sends the page without its headers.
# index.html bears two marks. rules: of the headers. A phone that has the page already asks "has it changed?", and only with a yes does it get the new headers. version: of all files and headers together.
# python3 -I tests/public.py          writes all of it
# python3 -I tests/public.py check    only says whether it is up to date
import re, os, sys, json, hashlib, base64
home = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); site = os.path.join(home, 'site'); read = lambda p: open(p, 'rb').read(); sha = lambda b: hashlib.sha256(b if isinstance(b, bytes) else b.encode()); stale = []
def put(path, new, old):
    if new == old: return
    stale.append(os.path.relpath(path, home))
    if sys.argv[1:] != ['check']: open(path, 'w', encoding='utf-8').write(new)
def once(find, new, text): text, n = re.subn(find, lambda m: new, text, flags=re.S); assert n == 1, (find, n); return text
page = os.path.join(site, 'index.html'); was = html = read(page).decode(); scripts = re.findall(r'<script(?: type="module")?>(.*?)</script>', html, re.S); assert len(scripts) == 2 and "'./js/" in scripts[1] and html.count('href="css/') == 1  # these addresses sw.js changes
rules = os.path.join(home, 'vercel.json'); old = read(rules).decode(); marks = ' '.join("'sha256-" + base64.b64encode(sha(s).digest()).decode() + "'" for s in scripts); new = once(r"'sha256-[^']*'(?: 'sha256-[^']*')*", marks, old); put(rules, new, old)
heads = {h['key']: h['value'] for h in json.loads(new)['headers'][0]['headers']}; mine = re.compile(r'(<meta http-equiv="Content-Security-Policy" content=")[^"]*(">)'); html = mine.sub(lambda m: m[1] + re.sub(r'; *frame-ancestors [^;]*', '', heads['Content-Security-Policy']) + m[2], html)  # who may frame the page cannot be said in there
mark = sha(json.dumps(json.loads(new)['headers'])).hexdigest()[:12]; html = once(r'<meta name="rules" content="[^"]*">', f'<meta name="rules" content="{mark}">', html); html = once(r'<meta name="version" content="[^"]*">', '<meta name="version" content="">', html)
sw = os.path.join(site, 'sw.js'); old = read(sw).decode(); net = set(re.findall(r"'([^']+)'", re.search(r'const NET = \[(.*?)\]', old)[1])); found = []
for d, _, names in os.walk(site): found += [os.path.relpath(os.path.join(d, n), site).replace(os.sep, '/') for n in names]
extra = [n for n in found if re.search(r'(^|/)(share\.jpg|404\.html)$', n)]; found = sorted(n for n in found if n != 'sw.js' and n not in net and n not in extra)
files = {n: sha(html if n == 'index.html' else read(os.path.join(site, n))).hexdigest() for n in found}; block = r"const FILES = \{\n.*?\};\nconst HEAD = \{.*?\};\nconst RULES = [^;]*;"; version = sha(json.dumps([files, mark, once(block, '', old)])).hexdigest()[:12]
html = html.replace('<meta name="version" content="">', f'<meta name="version" content="{version}">'); put(page, html, was); files['index.html'] = sha(html).hexdigest()
new = once(block, 'const FILES = {\n' + ''.join(f"  '{n}': '{h}',\n" for n, h in files.items()) + f"}};\nconst HEAD = {json.dumps(heads)};\nconst RULES = '{mark}', V = '{version}';", old); put(sw, new, old)
size = sum(os.path.getsize(os.path.join(site, n)) for n in found); print(('NOT up to date: ' if sys.argv[1:] == ['check'] else 'written: ') + ', '.join(stale) if stale else 'up to date', f'({len(found)} files, {size / 1e6:.1f} MB)'); sys.exit(bool(stale) and sys.argv[1:] == ['check'])
