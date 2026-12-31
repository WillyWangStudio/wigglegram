// The public page without a net (not on claude.ai, see js/offline.js). At the first visit everything the page is made of is put away in the phone, each file only if it is what it should be (sha256).
// From then on the page comes from there: at once, and in flight mode too. A request for anything else, or one that would send something, does not leave the phone.
// The browser asks for this file whenever the page is opened. A new one brings its own list, fetches only what has changed, and takes over as soon as the browser lets it: the next visit begins with the new version.
// No page gets parts of two versions, whenever that happens: the page that is handed out here asks for its parts under v/<version>/ (see front), and whichever worker answers by then gives the files of that version.
// They stay in the phone as long as a page of it is open (see tidy).
const FILES = {
  'app.webmanifest': '77ee782b3b1c58ddd33438a0b4d1194341ec642fa29b2517680f5cbdedeb8c54',
  'css/app.css': 'd7a89746ba84a7aed1b3e44aeebb614740121d3a829ae5fe63f3ad0dd38419cb',
  'icons/180.png': '50cd3287c15a85ffa0dbe56817a2193bcdb3677428ed75ff54b7bf50e23ec558',
  'icons/192.png': 'bf0ceede7692fc61b5f71d9033781618c1be36868b34ea613c512269b9676dc4',
  'icons/512.png': 'f5d57c7d4a6747119752ef5cb193e619e671e81c53441435a866be765ddaaac9',
  'icons/icon.svg': 'c44d03eeca4dd2cf3deadce903067b10d709e75f4b7becaeda4bd59d9bf170f9',
  'icons/mask.png': 'b352b1e3eefb510a1f27a8ad9f843a64ba0e3fb87c7e1dffe27f64cd6759bff3',
  'index.html': 'ec2414b0330069ebf9b293873cf7801fceaabaeb9a3cefa18fcaa71bd6fbce23',
  'js/app.js': '194c70f31bb784c8c4f3b28b796e47633edce160c9c026b5258dcdb7fb5aef2d',
  'js/cloud.js': '5cb8cad484cf41ef2fcd9835e939fe1464bede7e7fa283c9f80dace6d77e2612',
  'js/depth/dav2s-relaxed.wasm': 'a5e18910cfae145008073fa5721493c81b7e0ea8d5c3bc08c6fdcb13f7625b8b',
  'js/depth/dav2s.wasm': '35761635f94fdbe32c958da8e5670ed27aab5a196c4b7e2ae38cbc197f392498',
  'js/depth/net.js': '5396bda859e049f871f71d660304ccf5c95941129aacd4d9dacaa8a8c97554aa',
  'js/depth/numbers.js': '5492043505fbbfa14e5992488f6795b9a447a22582633313195304537b47c02d',
  'js/depth/paint.wasm': 'ff27dcc7b1f4cbdb5cd8adb5659e1044650bbc73289619a1c6398062600036e9',
  'js/depth/single.js': 'a691cda91db03cbe33668a29df53097c6e2c8e2b592bd9ba4c7ab0f9294dd034',
  'js/depth/wiggle3d.js': '0a43f7083d729d59b49eefd818cc9d979e85bf30b523da47d1f64ca1f5134b1f',
  'js/depth/worker.js': 'e60619207dc80a4a32958ce0a0995527ead969a7de2731ed6a6d2cb0dad6955d',
  'js/develop.js': '93265326a115bb61a4c3845134e9a35eb9e46a32cfb5c3ca98028582aaab9275',
  'js/diag.js': '756952c7ce44d574dffeb7842b68f693a0e9928b2283d52af6bec7c323d33b6f',
  'js/engine/align.js': 'f85a1332a7970b01b26be4e637b27144e8fa6f8636b536f3fe82452876a906f0',
  'js/engine/client.js': 'fdc50a1e0dae237884481bfd4a5888e48d2d9327464c27ff0ccaf753892c4895',
  'js/engine/image.js': 'dcd77f667d7b3dc46634182415f04848ae573ffc3d9b5151755264ffe5923c90',
  'js/engine/kernels.js': '69641c4bcc6086780b39d72a33fe1a1227822be27534fc3659c57ad1427c02a7',
  'js/engine/kernels.wasm.js': 'c4aa1738d664bfee28f9860c62186e77151b3036960197939a933aa75d926d1e',
  'js/engine/plan.js': '1134bed25d50495084d097ea3dde952b786fb576676013a24ac5108200e8ef2a',
  'js/engine/solve.js': '207ba4e51cc7516dfce3b37c7aabcfba2ad077c8a0990fb14aaad87cb439c719',
  'js/engine/track.js': 'a91aa6449194ef792a49b3779c032967d090a368d60da09c4c5334ee116b8e31',
  'js/engine/worker.js': '80e372aa40c33384fe381271ece5319ba887e6e53b2860cd4d4679f6e9c45ae2',
  'js/env.js': '32a7b89a758b39944cc53450f5fa9d786f65c8b8b473c78a42047dd5174cc646',
  'js/export.js': 'f45d85467eaaf810d051d32711b4a14715a14bb5451d9e9d1411f3b990216766',
  'js/film/colour.js': '1bef98927e2a7dd36e0bf9476e36dc56ec973b89e1a69008244a0f2f838f7789',
  'js/film/frame.js': '2d2dd591c43aa2de7287b7f0c28ff520789f6101cf41b364a0ae630faf3ad3ea',
  'js/film/grain.js': '2d555cbba7beb66ac7cf95c7457e9dabadc62cb37b6939f9820e987437a4eb44',
  'js/film/looks.js': '9dceb25e8105ffe1120b4042abccb65d2742a007a754cc233f7a6aa4676de2a4',
  'js/film/renderer.js': 'ed1557827b86512884b2277da4df0cbc59ea15f5ad53c18059233a505436e3d1',
  'js/home.js': 'd25191e6766b548926ee286389ed9831bc004deeb9372bf3ed4875c6f838d5fe',
  'js/main.js': 'd9d7635c23433655e8e1fd08ca359b745bcb1448aefc4eb71077d2a00dccbde0',
  'js/media/bare.js': 'a0d35b4fd5fd47f83b752dab81083bec83bb23ae55ebab1d1fc209ebe9ad5e74',
  'js/media/clip.js': 'ae549f1e1e12cb203ff13cdd11cc2be162d2fbd3b3b9e92e82373f52f83061a8',
  'js/media/gif.js': '754cddebbb1add72a62c8ae37a132f5bacdb130be5ac4bc8240dfa03428f29e7',
  'js/media/gif.worker.js': '6a91465fc46aaac7d8f09cb49d2cbca910fc9068789fe8ceb24ac561fc6282ce',
  'js/media/hdr.js': '3d4db4393104f0a27cb92964c03366324291c1ac7dacfc8c205d043a3bd6974c',
  'js/media/live.js': '5ad77c2c8b99d5a79855372bb27907ae4353e4e24d820fb39a30d38c38d4e882',
  'js/media/mediabunny-lite.min.js': '65ac99eb5e01cdbcce88b14f10bde57ad27a4abd89d99c703efbcf89ae6d04ce',
  'js/media/mp4.js': '181e051ae481e7be25befec690272204d6d962b3800b3d78ce031b6cec792846',
  'js/media/pick.js': '35e280df51747a04c0dd8e70209fe0d807743203a5c6853fb3ae1e6b928bbeef',
  'js/media/pixels.js': 'c8a9fb2de54d45c6eac78f6d1c14c141f45ac43a59302cfd029ec07e3302eb70',
  'js/media/rear.js': '2b71986567ec9db8ff730bc26f6293a19bc6464edd0a73ed33b1d744375793af',
  'js/media/save.js': 'cd075f1772ed87f7665f0b5a11f875903876e922f0fd4ea5cb0cfe1788627eb5',
  'js/motion.js': '897db6d5326ecf865933cdec5fbdaa1701667c4b6cf359d357e07635687bd391',
  'js/offline.js': 'ffc97f9091e1bf04a75298bc9cd779dd24eccc3f588e0732f9bf1fcee46ed232',
  'js/pace.js': 'e7d5fa8e2b693ca44b680dec9500d0ccd2f2fdde70df5aaf3ce9b876af1f5cff',
  'js/pack.js': '7da24d3e78d9f854a5f61d2c004fe17d0eb1ee0116039fd94d2384bb97a77279',
  'js/part.js': 'ed898df81ae2d33f8a723908a46ee59e0005d9c4a0e1fa71dfee35d8cde1cead',
  'js/player.js': '6bdac0236d0392287671c896a243f627328d6ea740f959bef7e8cf07848e69b2',
  'js/sample.js': '59b46c1e5c06c85e9562b1b83751687a79fe65d64e2f41058c32a20c992583b6',
  'js/store.js': 'b70d127e3a0039bc884c01768ff5b7a5a7aa4d4ebd5b0c2e5791a6dd5ffb8d50',
  'js/ui/busy.js': '912b71beb2c08a5690e02866bfc9f7f8a1e8b6e12e67089c2766c307854a9d19',
  'js/ui/canister.js': '60b3ec30bd44fc8915517b779269726f8eea67b83d4bac4c3c70f025156c61a6',
  'js/ui/dial.js': '7875e142ffba8d68a5e2ddef11b2f63637623e55b9cf3c301f7de9e46a89e1e3',
  'js/ui/dom.js': '98d8bd9b503db35e5794d207a2ad4c4bc068994d63ac117c4ac0932d2bfd9ef1',
  'js/ui/edit.js': 'aaf141091c09835e8623e48334b5eecbd36544327e9a804b933af5a3b363be11',
  'js/ui/export.js': '97a3011796137762e273524df051d59e3deb75234c461c0da331d4245366f53d',
  'js/ui/films.js': '3b236d7e6781aa6b16e67ff3da2cc5a322d4ef8baa030ee78718c91e3389f913',
  'js/ui/help.js': '0d331308107bdd1e2af0b9cb7f122885ec2578f10997d97bd57fc826e013f48b',
  'js/ui/icons.js': '7575a669ae1a8debde68ec40b48e77e4394a78f0a86d87642432fcb0f20bb612',
  'js/ui/keep.js': 'b27feae43d25b44b44bce232908167f6c0bda74a151e58c53335f327686ca0fd',
  'js/ui/privacy.js': 'e5444214ccd41fc0abfe9d374e8724307a506fa5b8539cd9a773f8cafebd2a1c',
  'js/ui/roll.js': 'cd6291540bc0467df9e62b9aa3d98116f77121fda9ea64d9d92a91aae850ccd0',
  'js/ui/sheet.js': '7733350ed1357619f211403a53974567eede65bd959364dc6ca56b523d25bb2e',
  'js/ui/shelf.js': 'c2218f22c4e26ad78521fb12df0a966ea503fc29c906cfeed3b9cd841ffa866a',
  'js/ui/shoot.js': '689ab8cc28df0b6771c8863fdfb8c4a99ae9e39ece9ec0e14f2c7118b6ca1007',
  'js/ui/stage.js': '323a5069f53fb87fab6ea4d7c8130854e876b24dd6ed119ca7b4c5035a81cb2d',
  'sample/table.json': '88acffc72d0f0ddb0807f54896c5b83bc1677f2d8685d9e154901d6aef5105b4',
};
const HEAD = {"Content-Security-Policy": "default-src 'none'; script-src 'self' 'sha256-/nC/lhBLGr7/8yaq5K4inYHKEvsm+RG9arQ5d0VQbzk=' 'sha256-bWdBSg1PmZy3TYT4cgGIomZbkzVXuWQG3qew2hWxnmk=' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; font-src data:; connect-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'", "Connection-Allowlist": "(response-origin \"intent://willywangstudio.github.io/wigglegram/#Intent;scheme=https;end\")", "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), clipboard-read=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=(), bluetooth=(), usb=(), serial=(), hid=(), midi=(), payment=(), idle-detection=(), local-fonts=()", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY", "Cross-Origin-Opener-Policy": "same-origin"};
const RULES = 'a98ba322157f', V = '65513cf48d3d'; // written by tests/public.py. HEAD: the headers in vercel.json, that is the rules for the page. Every copy gets them from here, so it has them also when the host has sent none. RULES: the mark of them, for they are kept with the files, and new ones need new copies. V: of all of it together
const NET = ['js/depth/dav2s-weights.wasm', 'licenses.txt']; // too big to fetch before somebody needs it (js/depth/numbers.js keeps it), and seldom read
const AT = 'v/65513cf48d3d/'; // where the host has the files of this version: beside the page, or in a folder of their own, v/<version>/ (tests/tree.py)
const BOX = 'page', ROOT = self.registration.scope, LIST = Object.fromEntries(Object.entries(FILES).map(([n, h]) => [n, `${ROOT}${n}?${h}-${RULES}`])), listAt = v => `${ROOT}v/${v}`; // LIST: under which address each file lies in the box
const digest = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b)), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

/** One file from the net into the box. must: it has to be there afterwards. Otherwise it is enough to have it once: a phone without room still gets its page. */
async function bring(name, must = false) {
  const r = await fetch(AT ? ROOT + AT + name : name === 'index.html' ? ROOT : ROOT + name, { cache: 'no-cache', credentials: 'omit' });
  if (!r.ok) throw Object.assign(new Error(`${name}: ${r.status}`), { other: !!AT && r.status === 404 }); // the host does not keep that folder any more
  const bytes = await r.arrayBuffer(); if (hex(await digest(bytes)) !== FILES[name]) throw Object.assign(new Error(`${name} is not what it should be`), { other: true });
  const headers = new Headers(HEAD), type = r.headers.get('content-type'); if (type) headers.set('content-type', type);
  const copy = new Response(bytes, { headers }); try { await (await caches.open(BOX)).put(LIST[name], copy.clone()); } catch (e) { if (must) throw e; } return copy;
}
/** The browser may have thrown one away, or not get at its own store: then from the net. */
const give = async name => { let r = null; try { r = await (await caches.open(BOX)).match(LIST[name]); } catch { /* no store */ } return r || bring(name); };
/** A file for a page of another version that is still open. What the phone does not have lies in that version's own folder, where the host gives each one its own (AT): so it is with a page of a first visit that is older than this file. Only by the
 *  names that this version knows as well, so that nothing can be written into the address. */
async function other(v, name) {
  try { const box = await caches.open(BOX), list = await (await box.match(listAt(v)))?.json(), r = list?.[name] && await box.match(list[name]); if (r) return r; } catch { /* no store */ }
  const r = AT && Object.hasOwn(FILES, name) && /^[0-9a-f]{12}$/.test(v) && await fetch(`${ROOT}v/${v}/${name}`, { credentials: 'omit' }), type = r && r.ok && r.headers.get('content-type'); if (!type) return new Response('', { status: 404 });
  const headers = new Headers(HEAD); headers.set('content-type', type); return new Response(await r.arrayBuffer(), { headers });
}
/** The page itself. Its rules allow the script that stands in it by its hash, so with other addresses in there it needs another hash. Is its style gone, and the net has another one? Then the whole version has to go, see leave(). */
async function front() {
  const [r] = await Promise.all([give('index.html'), give('css/app.css').catch(e => { if (e.other) throw e; })]), page = await r.text(), headers = new Headers(r.headers), mark = async s => 'sha256-' + btoa(String.fromCharCode(...await digest(new TextEncoder().encode(s))));
  const start = /<script type="module">([^]*?)<\/script>/.exec(page)[1], own = start.replaceAll("'./js/", `'./v/${V}/js/`), k = 'content-security-policy', was = await mark(start), now = await mark(own); headers.set(k, headers.get(k).replace(was, now));
  return new Response(page.replace(start, () => own).replace(was, now) /* the same rules stand in the page */.replace('href="css/', `href="v/${V}/css/`), { headers });
}

/** The phone has thrown the page away, and the net has a newer one by now: nothing here fits it. So this worker goes, and the page is asked for once more, from the net itself. By an address of its own: for the same one with a # in it the browser would only look for that place on the page. */
async function leave(x) { if (!x.other) throw x; await self.registration.unregister(); return new Response('<!doctype html><meta http-equiv="refresh" content="0;url=./?">', { headers: { ...HEAD, 'content-type': 'text/html; charset=utf-8' } }); }

/** Which versions have a page open: each page holds a lock with the name of its version (js/offline.js), one that asks for its parts by their plain names holds 'plain'. null: an old browser, it cannot tell. */
const held = async () => navigator.locks ? (await navigator.locks.query()).held.map(l => l.name) : null, windows = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length;
/** One at a time: a new version that looks which files are there already, and the tidying up. */
const alone = f => navigator.locks ? navigator.locks.request('box', f) : f();
/** Takes over, unless there is a page of the first visit: that one asks for plain names, and the answers have to stay those of its own version. n: how many pages may be open where locks are not known. times: it may be on its way out just now, so it
 *  is looked at again, once a second */
async function go(n, times = 1) { for (; ; await new Promise(r => setTimeout(r, 1000))) { const l = await held(); if (l ? !l.includes('plain') : await windows() <= n) return self.skipWaiting(); if (!--times) return; } }
/** v: the version of the page that asks */
async function tidy(v) {
  const l = await held() || (v === V && await windows() < 2 ? [] : null), { installing, waiting } = self.registration; if (!l || installing || waiting) return;
  const box = await caches.open(BOX), keep = new Set(); for (const n of new Set([V, ...l])) { const list = n === V ? LIST : await (await box.match(listAt(n)))?.json(); if (list) for (const u of [listAt(n), ...Object.values(list)]) keep.add(u); }
  for (const q of await box.keys()) if (!keep.has(q.url)) await box.delete(q);
}

const rangeOf = q => { const r = q.headers.get('range'); return /^bytes=\d+-$/.test(r) ? { range: r } : {}; }, plain = q => q.mode === 'navigate' || [...q.headers].every(([k, v]) => k === 'accept' ? v === '*/*' : k === 'range' && rangeOf(q).range);
self.addEventListener('install', e => e.waitUntil((async () => {
  await alone(async () => {
    const box = await caches.open(BOX), have = new Set((await box.keys()).map(q => q.url)), left = Object.keys(FILES).filter(n => !have.has(LIST[n]));
    await Promise.all(Array.from({ length: 6 }, async () => { for (let n; (n = left.pop());) await bring(n, true); })); await box.put(listAt(V), new Response(JSON.stringify(LIST)));
  }); await go(0);
})()));
self.addEventListener('message', e => {
  const [what, v] = e.data;
  if (what === 'go') e.waitUntil(go(1, 8)); // this version waits, and a page has begun that does not mind
  if (what === 'tidy') e.waitUntil(alone(() => tidy(v)));
  if (what === 'take') e.waitUntil((v === V ? self.clients.claim() : Promise.resolve()).then(() => e.ports[0].postMessage(v === V))); // a page that came from the net, of the same files: what it still needs comes from here
});
self.addEventListener('fetch', e => {
  const { url, method, mode } = e.request, path = url.startsWith(ROOT) ? url.slice(ROOT.length).split(/[?#]/)[0] : null, [, v = V, name] = /^(?:v\/(\w+)\/)?(.*)$/.exec(path || 'index.html'), answer = p => e.respondWith(method === 'HEAD' ? p.then(r => new Response(null, { status: r.status })) : p);
  if (path === null || !/^(GET|HEAD)$/.test(method)) return e.respondWith(Response.error());
  if (NET.includes(path) && url === ROOT + path) return plain(e.request) ? undefined : answer(fetch(url, { headers: rangeOf(e.request), cache: e.request.cache, credentials: 'omit' })); // the browser does that itself. With words of its own hung onto it the question is asked anew, without them
  if (mode === 'navigate' && name !== path && path) return e.respondWith(Response.redirect(ROOT)); // the folder of a version is no address of the page
  if (v !== V) return answer(other(v, name));
  if (mode === 'navigate' && (name === 'index.html' || !Object.hasOwn(FILES, name))) return e.respondWith(name === 'index.html' ? front().catch(leave) : Response.redirect(ROOT));
  answer(Object.hasOwn(FILES, name) ? give(name) : Promise.resolve(new Response('', { status: 404 })));
});
