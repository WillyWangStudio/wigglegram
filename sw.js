// The public page without a net (not on claude.ai, see js/offline.js). At the first visit everything the page is made of is put away in the phone, each file only if it is what it should be (sha256).
// From then on the page comes from there: at once, and in flight mode too. A request for anything else, or one that would send something, does not leave the phone.
// The browser asks for this file whenever the page is opened. A new one brings its own list, fetches only what has changed, and takes over as soon as the browser lets it: the next visit begins with the new version.
// No page gets parts of two versions, whenever that happens: the page that is handed out here asks for its parts under v/<version>/ (see front), and whichever worker answers by then gives the files of that version.
// They stay in the phone as long as a page of it is open (see tidy).
const FILES = {
  'app.webmanifest': '77ee782b3b1c58ddd33438a0b4d1194341ec642fa29b2517680f5cbdedeb8c54',
  'css/app.css': '4a55b8b5a35e23d2df5e6aa8a6d8cc18a1ee5d2554729fe059f1e5dae56b4799',
  'icons/180.png': '50cd3287c15a85ffa0dbe56817a2193bcdb3677428ed75ff54b7bf50e23ec558',
  'icons/192.png': 'bf0ceede7692fc61b5f71d9033781618c1be36868b34ea613c512269b9676dc4',
  'icons/512.png': 'f5d57c7d4a6747119752ef5cb193e619e671e81c53441435a866be765ddaaac9',
  'icons/icon.svg': 'c44d03eeca4dd2cf3deadce903067b10d709e75f4b7becaeda4bd59d9bf170f9',
  'icons/mask.png': 'b352b1e3eefb510a1f27a8ad9f843a64ba0e3fb87c7e1dffe27f64cd6759bff3',
  'index.html': '9f936052665da543f46bec00e6536db4c5c88853f57cc92b7b16649b286461b0',
  'js/app.js': '1ac1325872a7a526ce57b26f12d5abe681d2624d8f284918bc3f3db6360d567e',
  'js/cloud.js': '5cb8cad484cf41ef2fcd9835e939fe1464bede7e7fa283c9f80dace6d77e2612',
  'js/depth/dav2s-relaxed.wasm': 'a5e18910cfae145008073fa5721493c81b7e0ea8d5c3bc08c6fdcb13f7625b8b',
  'js/depth/dav2s.wasm': '35761635f94fdbe32c958da8e5670ed27aab5a196c4b7e2ae38cbc197f392498',
  'js/depth/net.js': 'cdf585fed1429f6e52e748a79a7ad3cc3c097cd67871a9561fd2482cd3184e59',
  'js/depth/numbers.js': '5492043505fbbfa14e5992488f6795b9a447a22582633313195304537b47c02d',
  'js/depth/paint.wasm': 'e3f9ec80b5afe955d86bb2fba4a323d27d4e54284c7a30e0665651c9580ca897',
  'js/depth/single.js': 'a82b9e6425976ff58baafe69c00a8f196a265aa73ed08ec969d85de752e5e4ae',
  'js/depth/wiggle3d.js': 'dfac4af24c6f787b47323406e4b54f41a2012d2c7b1aa8d05c16aace4d1b9593',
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
  'js/export.js': 'f692a05e95d9ccf450f6e804b791cfd8c0ba311e23dea1300b7d44ffd740f086',
  'js/film/colour.js': '1bef98927e2a7dd36e0bf9476e36dc56ec973b89e1a69008244a0f2f838f7789',
  'js/film/frame.js': 'a8e43095ec7927ffcaa5716e91781cfdf4f3409f20dfdc6e348e408292864a74',
  'js/film/grain.js': '2d555cbba7beb66ac7cf95c7457e9dabadc62cb37b6939f9820e987437a4eb44',
  'js/film/looks.js': '9dceb25e8105ffe1120b4042abccb65d2742a007a754cc233f7a6aa4676de2a4',
  'js/film/renderer.js': '836ef2d7b3e3974fab61f43dfc3422e3b346bb3f7197f6b8f72f71623fe88d99',
  'js/film/sheets.js': '2e50216a735c1741d685ef58b46ce035518656e66b88f969fef48a8486536813',
  'js/film/type.js': '73690960518b1eb8b213746f4f96c4c71e00442753ba617a743f31807c3e9278',
  'js/film/words.js': 'eec691d0dd4728613b838d866e9ff51a910fbff18a8f1c7411b6b0bf651bff44',
  'js/home.js': 'd25191e6766b548926ee286389ed9831bc004deeb9372bf3ed4875c6f838d5fe',
  'js/main.js': '68daee745ff652fff846b2dd08ef45fca73da4c71995bd50a6b6a848a90c5de5',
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
  'js/store.js': 'bbec793f89a2798d10c0acffb18cdf2d8a780bc708aa3785153fb22402191d40',
  'js/ui/busy.js': '912b71beb2c08a5690e02866bfc9f7f8a1e8b6e12e67089c2766c307854a9d19',
  'js/ui/canister.js': '60b3ec30bd44fc8915517b779269726f8eea67b83d4bac4c3c70f025156c61a6',
  'js/ui/dial.js': '7875e142ffba8d68a5e2ddef11b2f63637623e55b9cf3c301f7de9e46a89e1e3',
  'js/ui/dom.js': '5ba50b093be0d50514d44ff7707904b5c1e7e72605f8e97871f78ff4ebabd907',
  'js/ui/edit.js': '0b475d07b0b881de16ea90747d603bf850065103638faed6e8570e0555dabaa2',
  'js/ui/export.js': '97a3011796137762e273524df051d59e3deb75234c461c0da331d4245366f53d',
  'js/ui/films.js': '3b236d7e6781aa6b16e67ff3da2cc5a322d4ef8baa030ee78718c91e3389f913',
  'js/ui/help.js': '5d6548657e78c4ab88537e99a4036bd8d2c24aa9034f548047b20bbed659be33',
  'js/ui/icons.js': '068cd2c8cb1f7600932a65c56caa4ae2ccdfd912f49852cb20e9a72eec9358ed',
  'js/ui/keep.js': '848656752b7ec4d67a892a23fadeb66e1d444dbfb0e6fa8ded5e8fe7878678d8',
  'js/ui/privacy.js': '5e4c7f849b9a959d5e1c03577720715b1e39eeb3bddd452fb747e5dc4c339a18',
  'js/ui/roll.js': '34432c1340163cc86f8416f01aeb503ffba510d6ed90ed8074bd48852917fc6d',
  'js/ui/sheet.js': '7733350ed1357619f211403a53974567eede65bd959364dc6ca56b523d25bb2e',
  'js/ui/shelf.js': 'c2218f22c4e26ad78521fb12df0a966ea503fc29c906cfeed3b9cd841ffa866a',
  'js/ui/shoot.js': '689ab8cc28df0b6771c8863fdfb8c4a99ae9e39ece9ec0e14f2c7118b6ca1007',
  'js/ui/stage.js': '6aa0cd2611de25cb77a50c11eec48c76723ff2d28bca0863a88e8bec49e15db9',
  'js/ui/words.js': '6ae3fe48b6bf650aaf267f21ae40eaf35ab40ca19c69f11d176393faeeacacf0',
  'sample/table.json': '88acffc72d0f0ddb0807f54896c5b83bc1677f2d8685d9e154901d6aef5105b4',
  'type/black.woff2': 'afdc3020721df07df5e59e66e9b909ad4d0bb6f5ed2b59af91177b0fbb0b0894',
  'type/didone.woff2': 'adf86d1129d041faab4803a2f0546a626a609e8b53adaebb0e112ee0503cc90e',
  'type/goth-b-0.woff2': 'cece9ba35dfe7daaf4b0bedb924dbe23d402863be64abeacb8a9bd1b51fd3986',
  'type/goth-h-0.woff2': '9fd7162d812650cd75a83727caa36914e33e0878e3c91b03d57c4ce683b287d9',
  'type/goth-m-0.woff2': 'c4641f8a2f3dd2dc23e7a413f255fbae0d1408da152aa2f42ffc1ea39550be9b',
  'type/hand-0.woff2': '41b7c03a1c96feda54febd8544412a6b91283d2bcc7c51a39d3522638b2ff099',
  'type/heavy.woff2': '85aadb663fd46454ac33ec970ffbd1df9d88be460fa3950d6530fbff0e6958a4',
  'type/italic.woff2': '0bc723773bcf1d3911056df1b6657ebfcb18821146f7c9762851f05cb5ebc34f',
  'type/light.woff2': '595cd3e6ded90f921460252837b9b6a4f52af89b27752e1c585205bbf40c9926',
  'type/ming-h-0.woff2': 'b457a660049b4f5c8e6a3fc9422ed7acbbb912e6979c93ccfc83c18b0dc199d4',
  'type/ming-m-0.woff2': '1143c889f3382e00ac444fd48c3fe5eace3718fc65152a08a97b3880b73e3f09',
  'type/narrow.woff2': '5c6f438ce7b03a68da0fd1ad86e2f4299721eca014057f7da93698e43517597b',
  'type/round-0.woff2': '7d4e419f48804c313b41a8454a2bf295262c98ec6cc7bd7e2f522dec570db559',
  'type/sans.woff2': '1658f002aaa13501c999d42310df04e492c45a882335e21b891c61ba7fca0458',
  'type/serif.woff2': 'caf5c4602ff75a00fe715f1e4bf1b8e18c5b667e272fd93f5a7315a0cd9ed463',
};
const HEAD = {"Content-Security-Policy": "default-src 'none'; script-src 'self' 'sha256-/nC/lhBLGr7/8yaq5K4inYHKEvsm+RG9arQ5d0VQbzk=' 'sha256-XTzUKd8RwykJunrKNlKhSVPsiQfVjXBjMRkBCP8nx8A=' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; font-src data:; connect-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'", "Connection-Allowlist": "(response-origin \"intent://willywangstudio.github.io/wigglegram/#Intent;scheme=https;end\")", "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), clipboard-read=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=(), bluetooth=(), usb=(), serial=(), hid=(), midi=(), payment=(), idle-detection=(), local-fonts=()", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY", "Cross-Origin-Opener-Policy": "same-origin"};
const RULES = 'f0b9d17795d9', V = '7e8d2447f8b4'; // written by tests/public.py. HEAD: the headers in vercel.json, that is the rules for the page. Every copy gets them from here, so it has them also when the host has sent none. RULES: the mark of them, for they are kept with the files, and new ones need new copies. V: of all of it together
const NET = ['js/depth/dav2s-weights.wasm', 'licenses.txt', 'type/ming-m-1-95a50048.woff2', 'type/ming-h-1-4374cb75.woff2', 'type/goth-m-1-188e8652.woff2', 'type/goth-b-1-ed2f0e7f.woff2', 'type/goth-h-1-48e5ae36.woff2', 'type/round-1-d9a4703e.woff2', 'type/hand-1-84a2d216.woff2']; // too big to fetch before somebody needs it (js/depth/numbers.js keeps it), and seldom read
const AT = 'v/7e8d2447f8b4/'; // where the host has the files of this version: beside the page, or in a folder of their own, v/<version>/ (tests/tree.py)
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
