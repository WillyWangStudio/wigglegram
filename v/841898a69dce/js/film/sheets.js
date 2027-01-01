// The ready-made layouts: where the words of a page stand, and what they say as long as nobody has written anything else. All of it is our own, no page of a real magazine. How a block is described: words.js.
// The same place has the same id in every layout (main: the title, deck: the line under it, mast: the name of the magazine ...), so what somebody has written comes along when another layout is tapped.
const M = .055, INK = '#15130f', PAPER = '#fffdf8', CREAM = '#f4efe3', RED = '#d8321f', YELLOW = '#ffe11a';
/** on top of, below, at the left of another block, by its left (0), middle (.5) or right edge (1) */
const over = (by, y, side = 0, x = 0) => ({ by, on: [side, 0], at: [side, 1], x, y: -y }), under = (by, y, side = 0, x = 0) => ({ by, on: [side, 1], at: [side, 0], x, y }), left = (x, y) => ({ at: [0, y < 0 ? 1 : 0], x, y }), right = (x, y) => ({ at: [1, y < 0 ? 1 : 0], x: -x, y }), mid = y => ({ at: [.5, y < 0 ? 1 : 0], x: 0, y });

const PAGES = [
  { id: 'cover', name: '封面', note: '時裝雜誌的封面，刊名在人後面', blocks: [
    { id: 'mast', f: 'didone', fit: 1, deep: 1, w: .89, s: .24, sp: -.012, lh: 1.1, ...mid(.05), la: { s: .32, lh: .95 }, tall: { y: .17 }, square: { y: .045, s: .16, la: { s: .2 } }, wide: { ...left(M, .055), w: 1, s: .18, la: { s: .227 } } },
    { id: 'date', f: 'sans', s: .024, sp: .06, w: .4, n: 1, ...under('mast', .022, 0, .004), la: { s: .0225 } },
    { id: 'no', f: 'sans', s: .024, sp: .06, w: .4, n: 1, ...under('mast', .022, 1, -.004), la: { s: .0225 } },
    { id: 'deck', f: 'sans', s: .038, sp: .03, lh: 1.45, w: .82, n: 2, ...left(M, -.06), la: { s: .0335, sp: 0 }, tall: { y: -.3 }, wide: { w: .75 } },
    { id: 'main', f: 'heavy', half: 1, s: .15, sp: -.01, lh: 1.1, w: .89, n: 2, ...over('deck', .034, 0, -.006), la: { s: .1265, sp: -.02, lh: .95 }, square: { s: .13, la: { s: .1085 } }, wide: { s: .13, w: .8, la: { s: .113 } } },
    { id: 'r1', f: 'sans', half: 1, s: .036, sp: .02, lh: 1.42, w: .42, n: 3, by: 'main', on: [null, 0], at: [1, 1], x: -M, y: -.05, la: { s: .0305 }, square: { off: 1 }, wide: { by: null, y: -.06, w: .38, clear: 'main' } },
    { id: 'l1', f: 'sans', half: 1, s: .036, sp: .02, lh: 1.42, w: .42, n: 3, by: 'r1', on: [null, 0], at: [0, 1], x: M, y: -.02, la: { s: .0305 }, square: { off: 1 }, wide: { off: 1, by: 'main', y: -.03 } }],
    zh: [{ mast: 'WIGGLE', date: '{y}.{mm}', no: 'NO. 36', main: '今天不修圖', deck: '光線、頭髮、心情，都照原樣', l1: 'THE COAT\n穿了三年，還在穿', r1: 'THE LAST TRAIN\n和朋友走路回家' }, { main: '普通的一天', deck: '沒有大事發生，所以記下來', l1: 'BREAKFAST\n蛋餅加蛋，再加蛋', r1: 'THE WAY HOME\n多繞一條街' }, { main: '剛好有風', deck: '頭髮亂了，也沒關係', l1: 'NO PLAN\n出門再決定', r1: 'GOOD LIGHT\n四點半以後最好看' }, { main: '好久沒這樣笑', deck: '笑什麼早就忘了，照片還在', l1: 'OLD FRIENDS\n見面只聊近況', r1: 'SECOND ROUND\n下一攤還沒想好' }],
    en: [{ mast: 'WIGGLE', date: '{MON}. {y}', no: 'NO. 36', main: 'No Retouching', deck: 'The light, the hair, the mood, as they were', l1: 'THE COAT\nThree years on, still worn', r1: 'THE LAST TRAIN\nWalking home instead' }, { main: 'A Normal Day', deck: 'Nothing happened, so we wrote it down', l1: 'BREAKFAST\nTwo eggs, then one more', r1: 'THE WALK HOME\nThe long way round' }, { main: 'A Little Wind', deck: 'The hair moved. We kept it.', l1: 'NO PLAN\nDecide outside', r1: 'GOOD LIGHT\nBest after half past four' }, { main: 'That Laugh Again', deck: 'Nobody remembers the joke', l1: 'OLD FRIENDS\nJust catching up', r1: 'SECOND ROUND\nStill undecided' }] },

  { id: 'tate', name: '直書', note: '直排的明體，一行比一行低', blocks: [
    { id: 'main', f: 'ming', v: 1, half: 1, s: .116, sp: .03, lh: 1.3, st: 1.03, w: .84, n: 3, ...right(.06, .075), la: { s: .094, sp: -.01, lh: 1.12 }, tall: { s: .125, w: .95, y: .19 }, square: { s: .1, w: .7, y: .06, la: { s: .085 } }, wide: { s: .105, w: .72, x: -.08, y: .06, la: { s: .087 } } },
    { id: 'deck', says: 'main', f: 'goth', v: 1, s: .026, sp: .08, w: .6, n: 2, by: 'main', on: [0, 1], at: [1, 1], x: -.03, y: -.02, la: { s: .024 } },
    { id: 'date', f: 'sans', s: .024, sp: .08, w: .5, n: 1, ...left(.065, -.07), la: { s: .0225 }, tall: { y: -.3 } }],
    zh: [{ main: '天氣很好\n所以出門了。', deck: 'It was sunny, so we went out.', date: '{y}.{mm}.{dd}' }, { main: '走著走著\n就到這裡了。', deck: 'We just walked, and ended up here.' }, { main: '什麼都沒做\n也是好日子。', deck: 'A day of nothing is a good day, too.' }, { main: '先拍下來\n回家再說。', deck: 'Photo first. The rest can wait.' }, { main: '風有點大\n不過剛剛好。', deck: 'A little windy. Just right, though.' }],
    en: [{ main: 'It was sunny,\nso we went out.', deck: '天氣很好　所以出門了', date: '{y}.{mm}.{dd}' }, { main: 'We just walked\nand ended up here.', deck: '走著走著　就到這裡了' }, { main: 'Doing nothing\nwas enough.', deck: '什麼都沒做　也是好日子' }, { main: 'Photo first,\ntalk later.', deck: '先拍下來　回家再說' }] },

  { id: 'weekly', name: '週刊', note: '紅色刊頭、大標、黃色直條', blocks: [
    { id: 'box', k: 'rect', w: .37, h: .165, c: RED, at: [0, 0], x: 0, y: 0, tall: { y: .17 }, square: { w: .32, h: .135 } }, { id: 'bar', k: 'rect', w: .37, h: .044, c: PAPER, ...under('box', 0), square: { w: .32, h: .04 } },
    { id: 'mast', f: 'black', fit: 1, w: .255, h: .135, s: .13, sp: -.02, lh: 1.1, c: PAPER, lies: 'box', by: 'box', on: [0, .5], at: [0, .5], x: .092, la: { s: .145 }, square: { w: .215, h: .11, s: .108, x: .082, la: { s: .124 } } },
    { id: 'week', f: 'black', v: 1, s: .036, sp: .1, w: .125, n: 1, c: PAPER, lies: 'box', by: 'mast', on: [0, .5], at: [1, .5], x: -.012, square: { s: .031, w: .1 } },
    { id: 'date', f: 'sans', s: .026, w: .34, n: 1, c: INK, lies: 'bar', by: 'bar', on: [.5, .5], at: [.5, .5], la: { s: .0204 }, square: { s: .024, w: .295, la: { s: .0176 } } },
    { id: 'deck', f: 'black', half: 1, s: .044, lh: 1.3, w: .9, n: 2, c: YELLOW, ...left(.05, -.055), la: { s: .038 }, tall: { y: -.3 } },
    { id: 'main', f: 'black', half: 1, fit: 1, w: .9, s: .23, sp: -.05, lh: 1.1, c: PAPER, ...over('deck', .026, 0, -.006), la: { s: .29, sp: -.03, lh: 1 }, square: { s: .17, la: { s: .19 } }, wide: { w: 1, s: .19, la: { s: .218 } } },
    { id: 'tag', f: 'black', s: .036, sp: .04, w: .5, n: 1, c: PAPER, bg: RED, pad: [.39, .28], ...over('main', .02, 0, .006), la: { s: .032, pad: [.39, .45] } },
    { id: 'v1', f: 'black', v: 1, s: .06, sp: .02, w: .72, n: 1, c: INK, bg: YELLOW, pad: [.2, .3], ...right(.054, .057), la: { s: .05 }, tall: { y: .227 }, square: { s: .05, w: .5, la: { s: .042 } }, wide: { w: .56 } }],
    zh: [{ mast: '晃晃', week: '週刊', date: '{m}月{d}日號　不定期出刊', main: '出去走走！', deck: '沒有目的地的二十四小時，這樣過', tag: '特集', v1: '不看地圖的一天' }, { main: '今天就吃！', deck: '排隊也值得，本刊實際走訪', tag: '特集', v1: '巷子裡的好店' }, { main: '週末太短！', deck: '兩天怎麼用，記者親自示範', tag: '特集', v1: '星期天睡到中午' }, { main: '現場直擊！', deck: '當事人表示：沒有，剛好路過', tag: '獨家', v1: '本刊記者也在場' }],
    en: [{ mast: 'SHAKY', week: '週刊', date: '{MON}. {d}, NOT QUITE WEEKLY', main: 'JUST GO OUT!', deck: 'Twenty-four hours, going nowhere', tag: 'SPECIAL', v1: 'A DAY WITHOUT MAPS' }, { main: 'EAT IT NOW!', deck: 'We stood in line, so you don’t have to', tag: 'SPECIAL', v1: 'DOWN THE ALLEY' }, { main: 'ONLY 2 DAYS!', deck: 'The weekend, tested by our reporter', tag: 'SPECIAL', v1: 'ASLEEP UNTIL NOON' }, { main: 'SPOTTED!', deck: '“I was only passing by”', tag: 'EXCLUSIVE', v1: 'OUR MAN WAS THERE' }] },

  { id: 'quiet', name: '留白', note: '小小的字，讓照片說話', blocks: [
    { id: 'deck', says: 'main', f: 'ming', s: .028, sp: .1, w: .72, n: 2, ...left(.08, -.085), la: { s: .0276, sp: .03 }, tall: { y: -.32 } },
    { id: 'main', f: 'ming', s: .044, sp: .2, lh: 1.9, w: .72, n: 3, ...over('deck', .03), la: { s: .0466, sp: .02, lh: 1.4 } },
    { id: 'date', f: 'ming', v: 1, s: .028, sp: .3, w: .4, n: 1, ...right(.08, -.085), la: { s: .0276, sp: .04 }, tall: { y: -.32 } }],
    zh: [{ main: '光，剛剛好。', deck: 'The light was just right.', date: '{月}月' }, { main: '沒有特別的事。', deck: 'Nothing in particular.' }, { main: '還想再待一下。', deck: 'Let’s stay a little longer.' }, { main: '這樣就好。', deck: 'This is enough.' }],
    en: [{ main: 'The light was just right.', deck: '光，剛剛好。', date: '{Month}' }, { main: 'Nothing in particular.', deck: '沒有特別的事。' }, { main: 'Let’s stay a little longer.', deck: '還想再待一下。' }, { main: 'This is enough.', deck: '這樣就好。' }] },

  { id: 'near', name: '散步', note: '生活雜誌，把去過的地方列出來', blocks: [
    { id: 'mast', f: 'heavy', fit: 1, deep: 1, w: .89, s: .22, sp: -.01, lh: 1.1, ...mid(.05), la: { s: .2, lh: .95 }, tall: { y: .17 }, square: { s: .18, la: { s: .163 } }, wide: { w: 1.22, s: .2, la: { s: .2 } } },
    { id: 'k1', says: 'mast', f: 'sans', s: .028, sp: .1, w: .4, n: 1, ...under('mast', .02, 0, .006), la: { s: .025, sp: .14, y: .022 } }, { id: 'k2', f: 'sans', s: .028, sp: .1, w: .4, n: 1, ...under('mast', .02, 1, -.006), la: { s: .025, sp: .14, y: .022 } },
    { id: 'circle', k: 'circle', w: .18, c: RED, ...right(M, -.05), tall: { y: -.29 }, square: { w: .16 } },
    { id: 'list', f: 'sans', s: .035, sp: .04, lh: 1.68, w: .62, n: 4, ...left(M, -.06), la: { s: .0315, sp: .01, lh: 1.75 }, tall: { y: -.3 } },
    { id: 'main', f: 'heavy', half: 1, s: .07, sp: .01, lh: 1.25, w: .89, n: 2, clear: 'circle', ...over('list', .04), la: { s: .068, sp: -.01, lh: 1.1 }, square: { s: .06, la: { s: .0566 } }, wide: { w: 1 } },
    { id: 'mark', f: 'black', s: .046, sp: .02, lh: 1.1, w: .145, n: 2, al: .5, c: PAPER, lies: 'circle', by: 'circle', on: [.5, .5], at: [.5, .5], la: { s: .04, lh: 1.2 }, square: { s: .041, w: .13, la: { s: .036 } } }],
    zh: [{ mast: '附近', k1: 'NEARBY', k2: 'ご近所さんぽ', main: '走路就會到的地方', list: '① 巷口的早餐店\n② 傍晚的河堤\n③ 半夜的便利商店', mark: '保存版' }, { main: '一個人也可以去', list: '① 二樓的舊書店\n② 沒有招牌的咖啡店\n③ 公園最裡面的長椅', mark: '保存版' }, { main: '下雨天也不錯', list: '① 騎樓下的麵攤\n② 市場二樓\n③ 朋友家的客廳', mark: '雨天版' }],
    en: [{ mast: 'NEARBY', k1: '附近', k2: 'ISSUE 36', main: 'Places you can walk to', list: '1  Breakfast on the corner\n2  The river at dusk\n3  A shop open at midnight', mark: 'KEEP\nTHIS' }, { main: 'Places to go alone', list: '1  The bookshop upstairs\n2  A café without a sign\n3  The last bench in the park', mark: 'KEEP\nTHIS' }, { main: 'Good on rainy days', list: '1  Noodles under the arcade\n2  The market, second floor\n3  A friend’s living room', mark: 'RAIN\nPROOF' }] },

  { id: 'name', name: '人物', note: '兩個大字，像人物專訪', blocks: [
    { id: 'tag', f: 'sans', s: .028, sp: .12, w: .42, n: 1, ...left(M, .0545), la: { s: .0225, y: .06 }, tall: { y: .1745, la: { y: .18 } } }, { id: 'date', f: 'sans', s: .026, sp: .1, w: .42, n: 1, ...right(M, .06), la: { s: .0225 }, tall: { y: .18 } },
    { id: 'deck', f: 'sans', s: .036, sp: .14, lh: 1.5, w: .86, n: 2, ...mid(-.065), la: { s: .0315, sp: .02 }, tall: { y: -.3 } },
    { id: 'main', f: 'heavy', s: .28, lh: 1.02, w: .89, h: .34, n: 2, ...over('deck', .034, .5), la: { s: .264, sp: -.03, lh: .9 }, tall: { s: .3, la: { s: .264 } }, square: { s: .22, h: .24, la: { s: .2075 } }, wide: { s: .24, w: 1.2, h: .26, la: { s: .2264 } } },
    { id: 'pre', f: 'italic', s: .085, sp: -.01, w: .8, n: 1, ...over('main', .026, .5), square: { s: .066 }, wide: { s: .07 } }],
    zh: [{ tag: '人物專號', date: '{y}.{mm}', pre: 'Hello again,', main: '是我', deck: '好久不見，最近還不錯' }, { pre: 'Don’t worry,', main: '沒事', deck: '就是想拍一張' }, { tag: '近況報告', pre: 'Still here,', main: '在喔', deck: '有吃飽，也有睡飽' }, { pre: 'For once,', main: '好看', deck: '這張可以當大頭貼' }],
    en: [{ tag: 'THE PORTRAIT ISSUE', date: '{MON}. {y}', pre: 'Hello again,', main: 'It’s Me', deck: 'It’s been a while. All good here.' }, { pre: 'Don’t worry,', main: 'I’m Fine', deck: 'Just wanted one good picture' }, { tag: 'STATUS REPORT', pre: 'Still here,', main: 'Hi There', deck: 'Well fed and well rested' }, { pre: 'For once,', main: 'Not Bad', deck: 'Might be my new profile picture' }] },

  { id: 'book', name: '寫真集', note: '旁邊留一條紙，像攝影集的書背', blocks: [
    { id: 'strip', k: 'rect', w: .165, h: 0, c: CREAM, at: [1, 0], x: 0, y: 0 },
    { id: 'main', f: 'ming', v: 1, s: .05, sp: .18, lh: 1.5, w: -.67, h: .135, one: .72, n: 2, c: INK, lies: 'strip', by: 'strip', on: [.5, 0], at: [.5, 0], y: .095, la: { s: .0528, sp: .01 }, tall: { w: -.99, y: .19 }, square: { w: -.59 }, wide: { w: -.59 } },
    { id: 'by', f: 'ming', v: 1, s: .028, sp: .1, w: .36, n: 1, c: INK, lies: 'strip', by: 'strip', on: [.5, 1], at: [.5, 1], y: -.16, la: { s: .0276 }, tall: { y: -.385 }, square: { w: .3, y: -.14 }, wide: { w: .3, y: -.14 } },
    { id: 'no', f: 'ming', s: .03, sp: .06, w: .13, n: 1, al: .5, c: INK, lies: 'strip', by: 'strip', on: [.5, 1], at: [.5, 1], y: -.075, la: { s: .026 }, tall: { y: -.3 } }],
    zh: [{ main: '那天的光', by: '写真・文　わたし', no: '036' }, { main: '路上' }, { main: '日子' }, { main: '慢慢來' }], en: [{ main: 'The light that day', by: 'PHOTOS BY ME', no: '036' }, { main: 'On the way' }, { main: 'Days' }, { main: 'No hurry' }] },

  { id: 'opener', name: '內頁', note: '故事的第一頁，正體配斜體', blocks: [
    { id: 'by', f: 'sans', s: .026, sp: .1, w: .6, n: 1, ...left(M, .055), la: { s: .0225, sp: .14 }, tall: { y: .173 } }, { id: 'no', f: 'didone', s: .066, w: .25, n: 1, ...right(M, .055), tall: { y: .173 } },
    { id: 'deck', f: 'goth', half: 1, s: .03, sp: .05, lh: 1.7, w: .73, n: 3, ...left(.21, -.065), la: { s: .0287, sp: .01, lh: 1.5 }, tall: { y: -.3 }, square: { x: M, y: -.055, w: .8 }, wide: { x: M, y: -.055, w: .9 } },
    { id: 'main', f: 'didone', s: .165, sp: -.02, lh: 1.15, w: .89, n: 3, by: 'main2', on: [null, 0], at: [0, 1], x: M - .004, y: -.05, square: { ...over('deck', .05, 0, -.004), s: .102, w: .43, h: .13 }, wide: { ...over('deck', .055, 0, -.004), s: .13, w: .55, h: .16 } },
    { id: 'main2', says: 'main', f: 'italic', s: .165, sp: -.015, lh: 1.15, w: .75, n: 2, ...over('deck', .062, 0, -.012), square: { by: 'main', on: [1, 1], at: [0, 1], x: .025, y: 0, s: .102, w: .43 }, wide: { by: 'main', on: [1, 1], at: [0, 1], x: .025, y: 0, s: .13, w: .55 } }],
    zh: [{ by: 'PHOTOGRAPHED BY A FRIEND', no: '36', main: 'The Long', main2: 'Way Home', deck: '下班以後，多走了兩站。\n路上什麼事也沒有，只是天色很好看。' }, { main: 'After', main2: 'the Rain', deck: '雨停了，地上還亮亮的。\n我們在騎樓下多站了一下。' }, { main: 'No One', main2: 'in a Hurry', deck: '約好的時間還早。\n先找個地方坐下來。' }, { main: 'Half Past', main2: 'Four', deck: '一天裡最好看的光，\n通常只有二十分鐘。' }],
    en: [{ by: 'PHOTOGRAPHED BY A FRIEND', no: '36', main: 'The Long', main2: 'Way Home', deck: 'Two stops farther than usual, for no reason but the colour of the sky.' }, { main: 'After', main2: 'the Rain', deck: 'It had stopped, and the street was still shining. We stayed a little longer.' }, { main: 'No One', main2: 'in a Hurry', deck: 'There was plenty of time, so we sat down somewhere first.' }, { main: 'Half Past', main2: 'Four', deck: 'The best light of the day usually lasts twenty minutes.' }] },

  { id: 'obi', name: '書腰', note: '包在下面的那一圈紙，寫推薦的話', blocks: [
    { id: 'band', k: 'rect', w: 0, h: .3, c: CREAM, at: [0, 1], x: 0, y: 0, tall: { h: .46 }, square: { h: .26 }, wide: { h: .2 } }, { id: 'line', k: 'rect', w: 0, h: .008, c: RED, by: 'band', on: [0, 0], at: [0, 0], x: 0, y: 0 },
    { id: 'main', f: 'heavy', half: 1, s: .098, lh: 1.2, w: .9, h: .13, n: 2, c: INK, lies: 'band', by: 'band', on: [null, 1], at: [0, 1], x: .046, y: -.15, la: { s: .0887, sp: -.015, lh: 1.05, x: .052 }, tall: { y: -.31 }, square: { s: .085, h: .11, y: -.13, la: { s: .0774 } }, wide: { s: .085, h: .13, w: .7, on: [null, .5], at: [0, .5], y: .004, la: { s: .0755 } } },
    { id: 'deck', f: 'heavy', s: .05, sp: .04, lh: 1.25, w: .55, h: .085, n: 2, c: RED, lies: 'band', by: 'band', on: [null, 1], at: [1, 1], x: -M, y: -.055, la: { s: .0396, sp: 0 }, tall: { y: -.215 }, square: { s: .044, h: .07, y: -.048, la: { s: .0358 } }, wide: { s: .044, w: .4, y: -.09, la: { s: .032 } } },
    { id: 'tiny', f: 'goth', s: .028, sp: .06, lh: 1.5, w: .3, n: 2, c: INK, lies: 'band', by: 'band', on: [null, 1], at: [0, 1], x: M, y: -.066, la: { s: .0194 }, tall: { y: -.226 }, square: { y: -.056 }, wide: { at: [1, 1], x: -M, y: -.042, w: .4, n: 1 } }],
    zh: [{ main: '「這張拍得不錯。」', deck: '我媽　推薦', tiny: '隨片附贈　請勿轉售' }, { main: '「不是說不要拍嗎？」', deck: '本人　抗議' }, { main: '「我也想去。」', deck: '沒去的朋友　推薦' }, { main: '「看了三次。」', deck: '路人　感動推薦' }],
    en: [{ main: '“Not bad, this one.”', deck: 'Recommended by my mother', tiny: 'NOT FOR RESALE' }, { main: '“I said no photos.”', deck: 'The person in the picture' }, { main: '“I wanted to come, too.”', deck: 'A friend who stayed home' }, { main: '“I looked at it twice.”', deck: 'A passer-by, moved' }] },

  { id: 'sub', name: '字幕', note: '像電影停在這一格', blocks: [
    { id: 'deck', says: 'main', f: 'goth', s: .034, sp: .02, lh: 1.3, w: .86, n: 2, c: PAPER, glow: [.014, .75], ...mid(-.095), la: { s: .0324, sp: .005 }, tall: { y: -.36 }, wide: { w: 1.1, y: -.07 } },
    { id: 'main', f: 'goth', s: .054, sp: .04, lh: 1.3, w: .86, n: 2, c: PAPER, glow: [.014, .75], ...over('deck', .024, .5), la: { s: .0444, sp: 0 }, wide: { w: 1.1 } }],
    zh: [{ main: '那天下午 好像特別長', deck: 'That afternoon seemed to last forever.' }, { main: '你剛剛 是不是笑了', deck: 'Did you just smile?' }, { main: '再走一下 就到了', deck: 'A little farther, and we’re there.' }, { main: '這條路 你還記得嗎', deck: 'Do you remember this road?' }, { main: '後來 誰也沒有說話', deck: 'After that, nobody said a word.' }],
    en: [{ main: 'That afternoon seemed to last forever.', deck: '那天下午 好像特別長' }, { main: 'Did you just smile?', deck: '你剛剛 是不是笑了' }, { main: 'A little farther, and we’re there.', deck: '再走一下 就到了' }, { main: 'Do you remember this road?', deck: '這條路 你還記得嗎' }, { main: 'After that, nobody said a word.', deck: '後來 誰也沒有說話' }] },

  { id: 'frame', name: '細框', note: '一圈細線，一個斜體字', blocks: [
    { id: 'main', f: 'italic', s: .12, lh: 1.15, w: .7, n: 2, ...mid(-.06), tall: { y: -.3 }, square: { s: .1 }, wide: { s: .1 } }, { id: 'deck', f: 'goth', s: .028, sp: .26, lh: 1.7, w: .78, n: 2, ...over('main', .045, .5), la: { s: .0185, sp: .2 } }, { id: 'edge', k: 'frame', x: .05, th: .0024, gap: 'main', w: .022 }],
    zh: [{ main: '{Weekday}', deck: '沒什麼事，這樣很好' }, { main: 'Slowly', deck: '慢一點，也會到' }, { main: 'Somewhere', deck: '不用說是哪裡' }, { main: 'Evenings', deck: '天黑以前的事' }], en: [{ main: '{Weekday}', deck: 'NOTHING MUCH, AND THAT’S FINE' }, { main: 'Slowly', deck: 'WE’LL GET THERE ANYWAY' }, { main: 'Somewhere', deck: 'NO NEED TO SAY WHERE' }, { main: 'Evenings', deck: 'JUST BEFORE IT GETS DARK' }] },

  { id: 'diary', name: '手寫', note: '用筆寫在照片上', blocks: [
    { id: 'main', f: 'hand', s: .118, sp: -.02, lh: 1.1, r: -5, w: .82, n: 3, c: PAPER, glow: [.012, .5], ...left(.07, -.13), la: { s: .11, sp: 0, lh: 1 }, tall: { y: -.37 }, square: { s: .103, la: { s: .095 } }, paper: { at: [0, 1], x: .02, y: .2, s: .084, r: -2, w: .7, n: 2, c: 'ink', glow: null, la: { s: .085, y: .195 } } },
    { id: 'wave', k: 'wave', w: .42, h: .05, th: .0065, c: PAPER, glow: [.012, .5], ...under('main', -.012, 0, .02), paper: { w: 0, h: 0, off: 1 } }, { id: 'date', f: 'hand', s: .065, sp: .01, r: -5, w: .4, n: 1, c: PAPER, glow: [.012, .5], ...right(.08, -.06), tall: { y: -.3 }, paper: { at: [1, 1], x: -.02, y: .15, s: .056, r: -2, c: 'ink', glow: null } }],
    zh: [{ main: '回家路上，\n順手拍的。', date: '{m}/{d} {週}' }, { main: '今天\n辛苦了。' }, { main: '差一點\n忘記拍。' }, { main: '下次\n還要再來。' }], en: [{ main: 'on the way home,\nnothing special', date: '{m}/{d} {Day}' }, { main: 'long day,\nwell done' }, { main: 'almost forgot\nto take this' }, { main: 'let’s come\nback here' }] },

  { id: 'own', name: '自己寫', note: '點照片上的字就能打字', blocks: [{ id: 'main', f: 'ming', s: .08, sp: .06, lh: 1.5, w: .84, n: 4, ...mid(-.12), la: { sp: .01, lh: 1.25 }, tall: { y: -.34 } }], zh: [{ main: '寫點什麼' }], en: [{ main: 'Say something' }] }
];

const MONTHS = 'January February March April May June July August September October November December'.split(' '), DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' '), two = n => String(n).padStart(2, '0');
/** What the date of the photo is called here and there. */
const fill = (t, d) => { const m = d.getMonth(), w = d.getDay(), v = { y: d.getFullYear(), m: m + 1, mm: two(m + 1), d: d.getDate(), dd: two(d.getDate()), MON: MONTHS[m].slice(0, 3).toUpperCase(), Month: MONTHS[m], Weekday: DAYS[w], Day: DAYS[w].slice(0, 3), 月: '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ')[m], 週: '日一二三四五六'[w] }; return t.replace(/\{([^}]+)\}/g, (_, k) => v[k]); };

/** For the cards: { id, name, note } */
export const LAYOUTS = PAGES.map(({ id, name, note }) => ({ id, name, note }));
/** How many sets of ready-made words a layout has in that language ('zh', 'en'). */
export const says = (id, tongue = 'zh') => PAGES.find(l => l.id === id)?.[tongue]?.length || 0;
/** A layout as words for an edit. date: of the photo, tongue: the language of the ready-made words, say: which set of them. */
export function make(id, { date = new Date(), tongue = 'zh', say = 0 } = {}) {
  const l = PAGES.find(l => l.id === id); if (!l) return null; const sets = l[tongue], t = { ...sets[0], ...sets[say % sets.length] }; return { set: id, tongue, say: say % sets.length, ink: null, list: l.blocks.map(b => ({ ...structuredClone(b), ...(b.k ? {} : { t: fill(t[b.id] ?? '', date) }) })) };
}
