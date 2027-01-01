# The private version of this page, made out of the public one: python3 -I claude/build.py <new folder>
# It runs as an artifact inside Claude, keeps works in the person's own account there, and has no address of its own. The folder that this writes is a whole project: its tests run in it, those of the account too.
# What belongs to one person is not in this repository, which is public: the address of the artifact, and the ids under which it keeps the numbers of the depth network. They stand in claude/ids.json (see ids.example.json), and git leaves that file alone. Without it the page works all the same, but cannot lead from the Claude app to Safari.
# What goes into the artifact are the files of <new folder>/site, except the ones that only a public address has: LEAVE.
import json, os, re, shutil, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); out = os.path.abspath(sys.argv[1]); LEAVE = ['404.html', 'app.webmanifest', 'share.jpg', 'sw.js', 'icons/', 'store/']
if os.path.exists(out) and os.listdir(out): sys.exit(out + ' is not empty')
if (out + os.sep).startswith(root + os.sep): sys.exit('not inside of this project: it is public')
ids = os.path.join(here, 'ids.json'); ids = json.load(open(ids, encoding='utf-8')) if os.path.exists(ids) else {'home': '', 'parts': []}
def change(name, *pairs):
    path = os.path.join(out, name); text = open(path, encoding='utf-8').read()
    for find, new in pairs: text, n = re.subn(find, lambda m: new, text, flags=re.S); assert n == 1, (name, find, n)
    open(path, 'w', encoding='utf-8').write(text)
for d in ('site', 'tests', 'bench', 'research'): shutil.copytree(os.path.join(root, d), os.path.join(out, d), ignore=shutil.ignore_patterns('__pycache__', 'publish.sh', 'tree.py'))
for f in ('ARCHITECTURE.md', 'vercel.json'): shutil.copy(os.path.join(root, f), out)
for d in ('site', 'tests', 'widget'): shutil.copytree(os.path.join(here, d), os.path.join(out, d), dirs_exist_ok=True)
line = lambda name, more='': rf'<meta {name}="{more}[^"]*"[^>]*>\n'
change('site/index.html', (line('http-equiv', 'Content-Security-Policy'), ''),  # claude.ai has its own rules, and puts scripts of its own into the page
    (r'(?<=</title>\n)', '<meta name="claude:search" content="用 iPhone 拍照，做成會左右晃動的立體 wigglegram。拍前或拍後都能換底片風格，顆粒、漏光、色調、晃動速度都能細調，調好可以存成自己的底片。照片上可以放中文或英文字，有雜誌封面、直書、週刊、書腰、字幕、手寫等版型，字體、顏色、大小、位置都能改。完成後輸出 MP4 影片、GIF 或底片條，存進手機相簿。">\n'),
    *((line('name', n), '') for n in ('robots', 'referrer')), *((rf'<meta property="{p}" [^>]*>\n', '') for p in ('og:url', 'og:image', 'og:image:width', 'og:image:height')))
change('site/js/home.js', (r"HOME = ''", f"HOME = '{ids['home']}'")); change('site/js/depth/numbers.js', (r'const PARTS = \[\]', 'const PARTS = [' + ', '.join(f"'{i}'" for i in ids['parts']) + ']'))
change('site/404.html', (r'href="/[^"]*css/app\.css"', 'href="/css/app.css"'), (r'href="/[\w-]+/">', 'href="/">')); change('vercel.json', *((rf'intent://[^#]+/#Intent;scheme=https;{e}', f'intent://*.vercel.app/#Intent;scheme=https;{e}') for e in ('end', 'package')))
change('ARCHITECTURE.md', (r'## The account inside claude\.ai\n.*?(?=\n## )', open(os.path.join(here, 'account.md'), encoding='utf-8').read().rstrip('\n') + '\n'))
for f in ('tests/links.mjs', 'widget/widget.js'): change(f, ('@HOME@', ids['home']))
for f in ('preload.py', 'public.py'): subprocess.run([sys.executable, '-I', os.path.join(out, 'tests', f)], check=True)
files = sorted(os.path.relpath(os.path.join(d, n), os.path.join(out, 'site')).replace(os.sep, '/') for d, _, ns in os.walk(os.path.join(out, 'site')) for n in ns); print(len([f for f in files if not f.startswith(tuple(LEAVE))]), 'files for the artifact, out of', os.path.join(out, 'site'))
