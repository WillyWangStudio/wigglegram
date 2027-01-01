// The public page without a net (not on claude.ai, see js/offline.js). At the first visit everything the page is made of is put away in the phone, each file only if it is what it should be (sha256).
// From then on the page comes from there: at once, and in flight mode too. A request for anything else, or one that would send something, does not leave the phone.
// The browser asks for this file whenever the page is opened. A new one brings its own list, fetches only what has changed, and takes over as soon as the browser lets it: the next visit begins with the new version.
// No page gets parts of two versions, whenever that happens: the page that is handed out here asks for its parts under v/<version>/ (see front), and whichever worker answers by then gives the files of that version.
// They stay in the phone as long as a page of it is open (see tidy).
const FILES = {
  'app.webmanifest': '0b9f6685a3b23fc12422a4614ff6f697aafb99371353a2a471a93c8fe2ad41fc',
  'css/app.css': '56514725802e767f186f10fc74b588a6ed50c3b442ac2afd26107d1618eff715',
  'icons/180.png': '50cd3287c15a85ffa0dbe56817a2193bcdb3677428ed75ff54b7bf50e23ec558',
  'icons/192.png': 'bf0ceede7692fc61b5f71d9033781618c1be36868b34ea613c512269b9676dc4',
  'icons/512.png': 'f5d57c7d4a6747119752ef5cb193e619e671e81c53441435a866be765ddaaac9',
  'icons/icon.svg': 'c44d03eeca4dd2cf3deadce903067b10d709e75f4b7becaeda4bd59d9bf170f9',
  'icons/mask.png': 'b352b1e3eefb510a1f27a8ad9f843a64ba0e3fb87c7e1dffe27f64cd6759bff3',
  'index.html': 'cb13b2af964cb907f0416ec6680aafe6074026d58269c654b14aa65aff9ab708',
  'js/app.js': '25fe851461866e812fd293c8a04aac7445d2b8e94f0d39ca6703d9f1c186c09b',
  'js/cloud.js': '5cb8cad484cf41ef2fcd9835e939fe1464bede7e7fa283c9f80dace6d77e2612',
  'js/depth/dav2s-relaxed.wasm': 'a5e18910cfae145008073fa5721493c81b7e0ea8d5c3bc08c6fdcb13f7625b8b',
  'js/depth/dav2s.wasm': '35761635f94fdbe32c958da8e5670ed27aab5a196c4b7e2ae38cbc197f392498',
  'js/depth/net.js': 'cdf585fed1429f6e52e748a79a7ad3cc3c097cd67871a9561fd2482cd3184e59',
  'js/depth/numbers.js': '5492043505fbbfa14e5992488f6795b9a447a22582633313195304537b47c02d',
  'js/depth/paint.wasm': 'e3f9ec80b5afe955d86bb2fba4a323d27d4e54284c7a30e0665651c9580ca897',
  'js/depth/single.js': '7574b7a1df1c13086eeb55602ef4727880b1c8b56892d602525d0f6e62bfb660',
  'js/depth/wiggle3d.js': 'dfac4af24c6f787b47323406e4b54f41a2012d2c7b1aa8d05c16aace4d1b9593',
  'js/depth/worker.js': 'e60619207dc80a4a32958ce0a0995527ead969a7de2731ed6a6d2cb0dad6955d',
  'js/develop.js': '50843b7e78da9a4511a736c32fd9c9c8de1f69d7f5b668fb5fd64b69574a6982',
  'js/diag.js': '756952c7ce44d574dffeb7842b68f693a0e9928b2283d52af6bec7c323d33b6f',
  'js/engine/align.js': 'f85a1332a7970b01b26be4e637b27144e8fa6f8636b536f3fe82452876a906f0',
  'js/engine/client.js': 'fdc50a1e0dae237884481bfd4a5888e48d2d9327464c27ff0ccaf753892c4895',
  'js/engine/image.js': 'dcd77f667d7b3dc46634182415f04848ae573ffc3d9b5151755264ffe5923c90',
  'js/engine/kernels.js': '69641c4bcc6086780b39d72a33fe1a1227822be27534fc3659c57ad1427c02a7',
  'js/engine/kernels.wasm.js': 'c4aa1738d664bfee28f9860c62186e77151b3036960197939a933aa75d926d1e',
  'js/engine/plan.js': 'ba277fb5221c0bc64295a09acaa8c2805668823a1513ae746d237566752e714e',
  'js/engine/solve.js': '207ba4e51cc7516dfce3b37c7aabcfba2ad077c8a0990fb14aaad87cb439c719',
  'js/engine/track.js': 'a91aa6449194ef792a49b3779c032967d090a368d60da09c4c5334ee116b8e31',
  'js/engine/worker.js': '80e372aa40c33384fe381271ece5319ba887e6e53b2860cd4d4679f6e9c45ae2',
  'js/env.js': 'a466d17f452b749e78881a8bf9afd7b2bbef2373991d4847881c1e9a8b2eedbf',
  'js/export.js': 'c477380d63dac34b660e5c4b4c34bbc74c275372e1934f4573bb4c8f0bf162dd',
  'js/film/colour.js': '1bef98927e2a7dd36e0bf9476e36dc56ec973b89e1a69008244a0f2f838f7789',
  'js/film/frame.js': 'c7f00548be4152703865192855c4a966032da1fd860c76e5e7b47a98a85b93d5',
  'js/film/grain.js': '2d555cbba7beb66ac7cf95c7457e9dabadc62cb37b6939f9820e987437a4eb44',
  'js/film/looks.js': '9dceb25e8105ffe1120b4042abccb65d2742a007a754cc233f7a6aa4676de2a4',
  'js/film/renderer.js': '55b8a7d4e4c81aa11580b7aa88a7f5a1a39c25f2dccc5182ab022a413a2d50c2',
  'js/film/sheets.js': '2e50216a735c1741d685ef58b46ce035518656e66b88f969fef48a8486536813',
  'js/film/type.js': '73690960518b1eb8b213746f4f96c4c71e00442753ba617a743f31807c3e9278',
  'js/film/words.js': 'c0fcaa65bc19f12df612760d91d53c8f3991a3d2a99b561f5822975769774b90',
  'js/home.js': 'd25191e6766b548926ee286389ed9831bc004deeb9372bf3ed4875c6f838d5fe',
  'js/install.js': '0263b1e94a967019fa7a64024c14639f7314d83ea20db11150ff519ac61ec601',
  'js/main.js': '79d7b3ad1c60f05a76b2c8d8924455249e26563a2c166f221e3603166d60a92d',
  'js/media/bare.js': 'a0d35b4fd5fd47f83b752dab81083bec83bb23ae55ebab1d1fc209ebe9ad5e74',
  'js/media/clip.js': 'b8fe5c24bc4b3b7bd23a6b9040e4ae81266a73f29dcbca8ae3eb44e6fc7884cc',
  'js/media/gif.js': '754cddebbb1add72a62c8ae37a132f5bacdb130be5ac4bc8240dfa03428f29e7',
  'js/media/gif.worker.js': '6a91465fc46aaac7d8f09cb49d2cbca910fc9068789fe8ceb24ac561fc6282ce',
  'js/media/hdr.js': '3d4db4393104f0a27cb92964c03366324291c1ac7dacfc8c205d043a3bd6974c',
  'js/media/live.js': 'f3e7b251aa224d8c6ff5e3e7a0d8c333529b801e5c691536a55a186cc6433778',
  'js/media/mediabunny-lite.min.js': '65ac99eb5e01cdbcce88b14f10bde57ad27a4abd89d99c703efbcf89ae6d04ce',
  'js/media/mp4.js': '7d7007b96fe35f530ef9883f19cc5dc6af94e8559fc095ff6eeee0e511169694',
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
  'js/store.js': '3dabd554262064883a7ca1e94cdbc2fae7d4a1dd6133e41ef144cd18ee37a748',
  'js/ui/busy.js': '912b71beb2c08a5690e02866bfc9f7f8a1e8b6e12e67089c2766c307854a9d19',
  'js/ui/canister.js': '60b3ec30bd44fc8915517b779269726f8eea67b83d4bac4c3c70f025156c61a6',
  'js/ui/dial.js': '7875e142ffba8d68a5e2ddef11b2f63637623e55b9cf3c301f7de9e46a89e1e3',
  'js/ui/dom.js': '5ba50b093be0d50514d44ff7707904b5c1e7e72605f8e97871f78ff4ebabd907',
  'js/ui/edit.js': 'fa1cc5271599f29dd964889d0e0f6e00274a2db55f58ef9784d422ac41353a29',
  'js/ui/export.js': 'cede334921289716ff7110704d1d6214440ae2158415b2b03c522c399dbf6300',
  'js/ui/films.js': '5a624aca6f62df3f1db0aad20048d2200cf9c5652f53229e2d954e9a2cbe2749',
  'js/ui/help.js': '6b1e42151a8a391677e229565de37a53bdee3b935c1dcdef740b72e65a2a90d9',
  'js/ui/icons.js': '6ee5c65c22e5da75a5d0b6c793fa441c96bbbbb7940ceb0c2acffd50154ebc46',
  'js/ui/install.js': '4073010588bd984b740aaa7ffcff18f824fbcbb2b99a3d8c26f99c201c09cb11',
  'js/ui/keep.js': '9f40956328e6027f46775d33bb80a6af6ebdf339fd2f4c605b08d663ce65847a',
  'js/ui/privacy.js': 'e594d58f98928154cbc9a1e16a7b87e6892286ee6375495406237e3fc4121e99',
  'js/ui/qr.js': 'a48c94d3fa61e3690a188ca69b0dedb46ac5e72d3fbea50af7a01c05c8828423',
  'js/ui/roll.js': '34432c1340163cc86f8416f01aeb503ffba510d6ed90ed8074bd48852917fc6d',
  'js/ui/sheet.js': '7733350ed1357619f211403a53974567eede65bd959364dc6ca56b523d25bb2e',
  'js/ui/shelf.js': 'c2218f22c4e26ad78521fb12df0a966ea503fc29c906cfeed3b9cd841ffa866a',
  'js/ui/shoot.js': '6e4355cfc85a67c8db41c597f59e6f3fbec69cdc968a8e56878d152dba430fac',
  'js/ui/stage.js': '1953da7485a02a3eeb339fb54550c03d2f0d447d0857cde4a2099865eaaa1008',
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
const HEAD = {"Content-Security-Policy": "default-src 'none'; script-src 'self' 'sha256-j6tHTdJPS9HmAniV5qsN3QjEXfE+FrcqKJCyfUtz35o=' 'sha256-S9JtJgpAhQTB2qwFjc9XTKEmYkVFohGkmtH9FX5bCs0=' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; font-src data:; connect-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'", "Connection-Allowlist": "(response-origin \"intent://willywangstudio.github.io/wigglegram/#Intent;scheme=https;end\" \"intent://willywangstudio.github.io/wigglegram/#Intent;scheme=https;package=com.android.chrome;end\")", "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), clipboard-read=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=(), bluetooth=(), usb=(), serial=(), hid=(), midi=(), payment=(), idle-detection=(), local-fonts=()", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY", "Cross-Origin-Opener-Policy": "same-origin"};
const RULES = '9503b917e597', V = 'af6d6298d74a'; // written by tests/public.py. HEAD: the headers in vercel.json, that is the rules for the page. Every copy gets them from here, so it has them also when the host has sent none. RULES: the mark of them, for they are kept with the files, and new ones need new copies. V: of all of it together
const NET = ['js/depth/dav2s-weights.wasm', 'licenses.txt', 'type/ming-m-1-95a50048.woff2', 'type/ming-h-1-4374cb75.woff2', 'type/goth-m-1-188e8652.woff2', 'type/goth-b-1-ed2f0e7f.woff2', 'type/goth-h-1-48e5ae36.woff2', 'type/round-1-d9a4703e.woff2', 'type/hand-1-84a2d216.woff2', 'store/1.jpg', 'store/2.jpg', 'store/3.jpg', 'store/4.jpg', 'store/one.png', 'store/clip.png', 'store/roll.png']; // too big to fetch before somebody needs it (js/depth/numbers.js keeps it), and seldom read. Those in store/ Chrome on Android asks for while it looks at the page, before it offers to install it, and nobody else ever
const AT = 'v/af6d6298d74a/'; // where the host has the files of this version: beside the page, or in a folder of their own, v/<version>/ (tests/tree.py)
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

/** The phone has thrown the page away, and the net has a newer one by now: nothing here fits it. So this worker goes, and the page is asked for once more, from the net itself. By an address of its own: for the same one with a # in it the browser would only look for that place on the page.
 *  at: what was asked for. The name behind its # (a key of the widget) goes along. */
async function leave(x, at) { if (!x.other) throw x; await self.registration.unregister(); const [name = ''] = /#[\w-]+$/.exec(at) || []; return new Response(`<!doctype html><meta http-equiv="refresh" content="0;url=./?${name}">`, { headers: { ...HEAD, 'content-type': 'text/html; charset=utf-8' } }); }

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
  if (mode === 'navigate' && (name === 'index.html' || !Object.hasOwn(FILES, name))) return e.respondWith(name === 'index.html' ? front().catch(x => leave(x, url)) : Response.redirect(ROOT));
  answer(Object.hasOwn(FILES, name) ? give(name) : Promise.resolve(new Response('', { status: 404 })));
});
