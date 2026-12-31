# What GitHub Pages serves, made out of site/: python3 -I tests/tree.py <folder>     (tests/publish.sh puts it online, tests/host.mjs answers in the same way)
# There every file may be ten minutes old, in the browser and on the way, and nothing can be said against it. So that nobody gets the files of two versions, each version lies in a folder of its own, v/<version>/, and the page names it in the
# address of all of its parts, just as sw.js does it for a page that comes out of the phone. A page that was opened before an update goes on with its own folder: publish.sh keeps the last ones.
# Beside it lies, under its plain name, only what is asked for in that way: the page, sw.js, the 25 MB (they never change), what the Home Screen and a chat ask for, and the page for a wrong address with its style.
import os, re, sys, shutil, hashlib, base64
home = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); site = os.path.join(home, 'site'); out = sys.argv[1]; read = lambda n: open(os.path.join(site, n), encoding='utf-8').read()
def write(n, text): os.makedirs(os.path.dirname(os.path.join(out, n)) or '.', exist_ok=True); open(os.path.join(out, n), 'w', encoding='utf-8').write(text)
def lay(n, to): os.makedirs(os.path.dirname(os.path.join(out, to)), exist_ok=True); shutil.copyfile(os.path.join(site, n), os.path.join(out, to))
def once(a, b, text): assert text.count(a) == 1, (a[:80], text.count(a)); return text.replace(a, b)
page, sw = read('index.html'), read('sw.js'); V = re.search(r'<meta name="version" content="(\w+)">', page)[1]; assert f", V = '{V}'" in sw, 'run tests/public.py first'
if os.path.exists(out) and os.listdir(out): sys.exit(out + ' is not empty')
start = re.search(r'<script type="module">(.*?)</script>', page, re.S)[1]; own = start.replace("'./js/", f"'./v/{V}/js/"); mark = lambda s: 'sha256-' + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()  # the rules of the page name this script by its hash
write('index.html', once('href="css/', f'href="v/{V}/css/', once(start, own, page).replace(mark(start), mark(own)))); write('sw.js', once("const AT = '';", f"const AT = 'v/{V}/';", sw)); write('.nojekyll', '')
files = re.findall(r"^  '([^']+)': '[0-9a-f]{64}',$", re.search(r'const FILES = \{\n(.*?)\};', sw, re.S)[1], re.M); net = re.findall(r"'([^']+)'", re.search(r'const NET = \[(.*?)\]', sw)[1])
for n in files: lay(n, f'v/{V}/{n}')
for n in net + ['404.html', 'share.jpg', 'css/app.css'] + [n for n in files if re.match(r'icons/|app\.webmanifest$', n)]: lay(n, n)
print(V, sum(len(f) for _, _, f in os.walk(out)), 'files')
