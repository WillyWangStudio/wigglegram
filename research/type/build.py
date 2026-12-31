#!/usr/bin/env python3
"""Makes the fonts of the text feature: python3 -I research/type/build.py <folder with the sources> [names ...]
Needs fonttools and brotli. What the sources are, where they come from and under which licence: sources.md beside this file.
For each face there are up to three files in site/type/: the Latin letters (a cut of its own, a little larger where it stands beside Chinese), a small one with just the characters of the ready-made layouts,
which lies in the phone like the rest of the page, and the whole one, which is only fetched when somebody begins to write in that face. All of them are renamed inside, as the licence asks for."""
import hashlib, io, json, os, re, subprocess, sys
from fontTools import subset
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from refit import Flat, contours_to_glyph, trim
ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = os.path.join(ROOT, 'site', 'type'); WORKER = os.path.join(ROOT, 'site', 'sw.js'); SRC = sys.argv[1]; ONLY = sys.argv[2:]
# Latin: which cut, and how much larger than drawn. The optical size of the Didone is fixed: left to the browser its hairlines would fall apart in a small picture, and lines would break differently on screen and in the file.
LATIN = {
    'didone': ('latin/bodonimoda/BodoniModa-opsz-wght.ttf', {'opsz': 18, 'wght': 500}, 1),
    'italic': ('latin/bodonimoda/BodoniModa-Italic-opsz-wght.ttf', {'opsz': 18, 'wght': 420}, 1),
    'heavy': ('latin/bodonimoda/BodoniModa-opsz-wght.ttf', {'opsz': 14, 'wght': 700}, 1.06),
    'serif': ('latin/cormorantgaramond/CormorantGaramond-wght.ttf', {'wght': 600}, 1.16),
    'sans': ('latin/jost/Jost-wght.ttf', {'wght': 600}, 1.08),
    'light': ('latin/jost/Jost-wght.ttf', {'wght': 500}, 1.08),
    'black': ('latin/archivoblack/ArchivoBlack-Regular.ttf', None, 1),
    'narrow': ('latin/anton/Anton-Regular.ttf', None, 1.1),
}
# Chinese: the source, and in which faces it is used (js/film/type.js)
CHINESE = {
    'ming-m': ('mincho/genryu/GenRyuMin2TW-M.otf', ['ming']), 'ming-h': ('mincho/genryu/GenRyuMin2TW-H.otf', ['heavy', 'didone', 'italic']),
    'goth-m': ('gothic/genyog/GenYoGothic2TW-M.otf', ['goth']), 'goth-b': ('gothic/genyog/GenYoGothic2TW-B.otf', ['sans']), 'goth-h': ('gothic/genyog/GenYoGothic2TW-H.otf', ['black', 'narrow']),
    'round': ('hand/huninn/Huninn-Regular.ttf', ['round']), 'hand': ('hand/chenyuluoyan/ChenYuluoyan-2.0-Thin.ttf', ['hand']),
}
# The handwriting was traced from paper: many more points than its curves need, and no kana. So new curves are laid along the old ones (refit.py), never further off than 4 thousandths of the square, on a grid of 250: half the file, and half of what it takes in the phone.
# What it has not got comes from a second hand: [the source, how large beside the first one, how much higher]
SECOND = {'hand': ('hand/zenkurenaido/ZenKurenaido-Regular.ttf', .8, 25)}; LEAN = 4; GRID = 4
SAMPLE = '永字文寫的好日子'  # shown in the list of faces
letters = [*range(0x20, 0x7f), *range(0xa0, 0x180), 0x192, 0x218, 0x219, 0x21a, 0x21b, 0x2bc, 0x2c6, 0x2da, 0x2dc, 0x1e9e, 0x2013, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2022, 0x2030, 0x2032, 0x2033, 0x2039, 0x203a, 0x2044, 0x20ac, 0x2116, 0x2122, 0x2212, 0x00d7, 0x2014, 0x2026]
# Beside Chinese a dash and an ellipsis are whole squares wide, and other signs for that reason (clean() in js/film/words.js).
SIGNS = [0x2015, 0x2025, 0x22ef, 0x30fb]
TYPE = os.path.join(ROOT, 'site/js/film/type.js'); UPRIGHT = re.search(r"const UPRIGHT = '([^']+)'", open(TYPE, encoding='utf-8').read())[1]
def forms(f, *tags):
    """What a feature puts in the place of a glyph."""
    m = {}; g = f['GSUB'].table if 'GSUB' in f else None
    for r in g.FeatureList.FeatureRecord if g else []:
        if r.FeatureTag not in tags: continue
        for i in r.Feature.LookupListIndex:
            for s in g.LookupList.Lookup[i].SubTable:
                s = getattr(s, 'ExtSubTable', s)
                if s.LookupType == 1: m.update(s.mapping)
    return m
def lining(f):
    """Figures as high as capitals, for beside Chinese the old ones look small and sunk (29歲, 036), and a canvas cannot ask for the others."""
    m = forms(f, 'lnum')
    for t in f['cmap'].tables:
        if t.isUnicode() and t.format != 14: t.cmap.update({c: m[n] for c, n in t.cmap.items() if 0x30 <= c <= 0x39 and n in m})
def columns(f):
    """The forms for writing from top to bottom, which a canvas cannot ask for, get an address of their own: U+E000 and up, in the order of UPRIGHT. -> the signs that have one"""
    m = forms(f, 'vert', 'vrt2'); cmap = f.getBestCmap()
    found = {c: m[cmap[ord(c)]] for c in UPRIGHT if cmap.get(ord(c)) in m}
    for t in f['cmap'].tables:
        if t.isUnicode() and t.format != 14: t.cmap.update({0xe000 + UPRIGHT.index(c): n for c, n in found.items()})
    return found
def make(path, chars, name, loc=None, scale=1, kern=False):
    f = TTFont(path, recalcTimestamp=False)
    if loc: f = instancer.instantiateVariableFont(f, loc, inplace=True)
    if kern: lining(f)
    o = subset.Options(); o.hinting = False; o.desubroutinize = True; o.notdef_outline = True; o.name_IDs = [0, 13, 14]; o.name_languages = [0x409]; o.legacy_kern = False; o.layout_features = ['kern', 'mark', 'mkmk', 'ccmp'] if kern else []
    o.drop_tables += ['DSIG', 'FFTM', 'STAT', 'BASE', 'VORG', 'vhea', 'vmtx', 'GDEF_', 'meta', 'MATH'] + ([] if kern else ['GSUB', 'GPOS', 'GDEF'])
    if not kern: chars = [*chars, *(0xe000 + UPRIGHT.index(c) for c in columns(f) if ord(c) in set(chars))]
    s = subset.Subsetter(o); s.populate(unicodes=chars); s.subset(f)
    if scale != 1: assert 'glyf' in f; f['head'].unitsPerEm = round(f['head'].unitsPerEm / scale)
    title = 'Darkroom ' + name.replace('-', ' ').title(); n = f['name']
    for i, t in ((1, title), (2, 'Regular'), (3, title), (4, title), (6, title.replace(' ', ''))): n.setName(t, i, 3, 1, 0x409)
    if 'CFF ' in f: c = f['CFF '].cff; c.fontNames = [title.replace(' ', '')]; d = c.topDictIndex[0]; [setattr(d, k, title) for k in ('FullName', 'FamilyName') if hasattr(d, k)]
    f.flavor = 'woff2'; b = io.BytesIO(); f.save(b); return f, b.getvalue()
def draw(name, chars):
    """One font out of both hands, with new curves. -> like make()"""
    title = 'Darkroom ' + name.title(); glyphs = {}; cmap = {}; wide = {}; said = []; path, scale, high = SECOND[name]
    for k, (path, scale, high) in enumerate([(CHINESE[name][0], 1, 0), (path, scale, high)]):
        f = TTFont(os.path.join(SRC, path)); up = columns(f); best = f.getBestCmap(); gs = f.getGlyphSet(); u = 1000 * scale / f['head'].unitsPerEm; said.append(f['name'].getDebugName(0))
        for c in [c for c in chars if c in best and c not in cmap]:
            for a in [c] + ([0xe000 + UPRIGHT.index(chr(c))] if chr(c) in up else []):
                g = f'{"ab"[k]}{best[a]}'; cmap[a] = g
                if g in glyphs: continue
                p = Flat(gs); gs[best[a]].draw(TransformPen(p, (u, 0, 0, u, 0, high))); q = glyphs[g] = contours_to_glyph([trim(*q) for q in p.out], LEAN, GRID); q.recalcBounds(None); wide[g] = (round(gs[best[a]].width * u / GRID), q.xMin if q.numberOfContours > 0 else 0)
    f = TTFont(os.path.join(SRC, CHINESE[name][0]), lazy=True); u = 1000 / f['head'].unitsPerEm / GRID; o = FontBuilder(1000 // GRID, isTTF=True); empty = contours_to_glyph([], LEAN, GRID); order = ['.notdef', *glyphs]; o.setupGlyphOrder(order); o.setupCharacterMap(cmap); o.setupGlyf({'.notdef': empty, **glyphs}); o.setupHorizontalMetrics({'.notdef': (500 // GRID, 0), **wide})
    o.setupHorizontalHeader(ascent=round(f['hhea'].ascent * u), descent=round(f['hhea'].descent * u)); o.setupOS2(sTypoAscender=round(f['hhea'].ascent * u), sTypoDescender=round(f['hhea'].descent * u), usWinAscent=round(f['OS/2'].usWinAscent * u), usWinDescent=round(f['OS/2'].usWinDescent * u)); o.setupPost(keepGlyphNames=False)
    o.setupNameTable({'copyright': ' '.join(said), 'familyName': title, 'styleName': 'Regular', 'uniqueFontIdentifier': title, 'fullName': title, 'psName': title.replace(' ', ''), 'licenseDescription': f['name'].getDebugName(13) or 'SIL Open Font License 1.1', 'licenseInfoURL': 'https://openfontlicense.org'}, mac=False)
    f = o.font; f.flavor = 'woff2'; b = io.BytesIO(); f.save(b); return f, b.getvalue()
def write(name, f, b): open(os.path.join(OUT, name + '.woff2'), 'wb').write(b); print('%-12s %6d glyphs %8d bytes' % (name, f['maxp'].numGlyphs, len(b)), flush=True)
os.makedirs(OUT, exist_ok=True); words = json.loads(subprocess.run(['node', os.path.join(HERE, 'words.mjs')], check=True, capture_output=True).stdout); starters = {}; whole = {}; none = {}
for name, (path, loc, scale) in LATIN.items():
    if not ONLY or name in ONLY: write(name, *make(os.path.join(SRC, path), letters, name, loc, scale, True))
for name, (path, faces) in CHINESE.items():
    src = os.path.join(SRC, path); has = set(TTFont(src, lazy=True).getBestCmap()); own = name in ('round', 'hand'); second = name in SECOND and TTFont(os.path.join(SRC, SECOND[name][0]), lazy=True); more = set(second.getBestCmap()) - has if second else set(); up = {*columns(TTFont(src)), *(c for c in (columns(second) if second else []) if ord(c) in more)}; has |= more; cut = (lambda s, l, n: draw(n, l)) if second else make
    mine = {ord(c) for f in faces for c in words.get(f, '') + SAMPLE if own or ord(c) > 0x2e7f or ord(c) in SIGNS} | ({c for c in letters if c < 0x7f} if own else set()); lost = [chr(c) for c in mine - has]
    if lost: print(name, 'does not have', ''.join(sorted(lost)))
    starters[name] = ''.join(sorted(chr(c) for c in mine & has if c > (0x7e if own else 0x2e7f))); none[name] = ''.join(c for c in UPRIGHT if c not in up)
    if ONLY and name not in ONLY: continue
    write(name + '-0', *cut(src, sorted(mine & has), name)); everything = [int(l.split()[0][2:], 16) for l in open(os.path.join(HERE, 'characters.txt'), encoding='utf-8')]
    f, b = cut(src, sorted({*everything, *SIGNS} & has), name); write(f'{name}-1-{hashlib.sha256(b).hexdigest()[:8]}', f, b) # a piece of its sum is in the name: another font is another address, and a page of before still finds its own
W = open(WORKER, encoding='utf-8').read(); net = [p[5:-6] for p in re.findall(r"'(type/[\w-]+-1-\w+\.woff2)'", W)]
for name in CHINESE:
    l = [n for n in (p[:-6] for p in os.listdir(OUT)) if n.startswith(name + '-1-')]; l.sort(key=lambda n: os.path.getmtime(os.path.join(OUT, n + '.woff2'))); b = open(os.path.join(OUT, l[-1] + '.woff2'), 'rb').read(); whole[name] = [len(b), hashlib.sha256(b).hexdigest()]
    if l[-1] not in net: W = re.sub(r"(const NET = \[[^\]]*)\]", lambda m: f"{m[1]}, 'type/{l[-1]}.woff2']", W) # the one of before stays there and on the list for as long as a version that asks for it is served (ARCHITECTURE.md)
open(WORKER, 'w', encoding='utf-8').write(W)
t = open(TYPE, encoding='utf-8').read(); table = lambda d: '{\n' + ',\n'.join(f"  '{n}': {v}" for n, v in d.items()) + '\n}'; quoted = lambda d: {n: f"'{s}'" for n, s in d.items()}
for what, text in (('STARTERS', table(quoted(starters))), ('WHOLE', table({n: f"[{s}, '{h}']" for n, (s, h) in whole.items()})), ('NONE', '{ ' + ', '.join(f"{n if n.isalnum() else chr(39) + n + chr(39)}: '{s}'" for n, s in none.items() if s) + ' }')):
    t, k = re.subn(r'(?s)\b' + what + r' = \{.*?\};', lambda m: f'{what} = {text};', t); assert k == 1, what
open(TYPE, 'w', encoding='utf-8').write(t)
