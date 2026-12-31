# The page behind the iPhone's camera sheet, its workers, its cache and its encoder

Date 2026-12-25. Read in the source of WebKit (branches for iOS 18.5, 26.0, 26.6, 27.3), in Apple's documentation and in reports by other people. **Nothing was tried on an iPhone.** Each answer says how sure it is. What follows from it for this site stands in "Fast" in ARCHITECTURE.md.

## 0. What these answers rest on

WebKit source read in the branches for iOS 18.5, 26.0, 26.6 and 27.3 (single points also in 18.0-18.3, 26.2, 26.4, 27.2 and main), Apple's documentation, and reports by other people. Nothing was tried on an iPhone. Measured today only: the cache behaviour in WebKitGTK 2.52.6 on Linux (about Safari 26.4) and the cost of a fresh depth worker in node on this PC. Safari's own code and the Claude app's code are closed. The forum threads marked 'search extract' could not be opened (HTTP 429), and bugs.webkit.org was not reachable.

*How sure: read in the source.* Where: github.com/WebKit/WebKit: safari-7619 = iOS 18.0-18.1, 7620 = 18.2-18.3, 7621 = 18.4-18.6, 7622 = 26.0-26.1, 7623 = 26.2-26.3, 7624 = 26.4-26.6, 7625 = 27.0-27.2, 7626 = 27.3. Copies in (not kept) tests in (not kept)

## 1a. CAMERA sheet open over the page: does the page go on (visibility, timers, requestAnimationFrame, worker with WASM, WebGL, a running fetch)?

Very probably yes, all of it, in Safari and in the WKWebView of any other app, because it is the same WebKit code. In every branch from 18.0 to 27.3 and in main WebKit presents UIImagePickerController with UIModalPresentationOverFullScreen. Apple says about this style that the views beneath are NOT removed from the view hierarchy. WebKit counts a page as visible when the web view is in a window and the app is not in the background, and neither changes. So there is no visibilitychange, timers are not slowed, requestAnimationFrame goes on, worker/WASM/WebGL go on, and the web process and network process keep their foreground activity. A 25 MB fetch with a stream reader therefore goes on arriving. Portrait or landscape makes no difference for the camera. From 26.2 the page gets window blur/focus around the sheet; before that it gets no sign at all. I found no published device test.

*How sure: inferred.* Where: WKFileUploadPanel.mm _showCamera: [_cameraPicker setModalPresentationStyle:UIModalPresentationOverFullScreen] (18.5 line 903, 26.6 line 916, 27.3 line 934), then _presentFullscreenViewController. PageClientImplIOS.mm: isViewInWindow() && ![webView _isBackground]. WebPageProxy::updateThrottleState. Apple docs: UIModalPresentationStyle.overFullScreen

## 1b. PHOTO LIBRARY sheet open over the page: does the page go on?

Phone upright: very probably yes, as with the camera. PHPickerViewController gets no style from WebKit, so it is an ordinary sheet and the page stays in its window. Phone on its side: probably no. Apple says that in a compact height the page sheet behaves like fullScreen, and fullScreen takes the views below out of the window. For WebKit the page is then hidden, and 1c applies. WebKit has code for exactly this case (a panel dismissed because the view was removed, and a check for full-screen presentation). Not tried on a device.

*How sure: inferred.* Where: WKFileUploadPanel.mm _showPhotoPicker (no modalPresentationStyle set), dismissIfNeededWithReason: ViewRemoved, _wk_isInFullscreenPresentation. Apple docs: UIModalPresentationStyle automatic, pageSheet ('In a compact-height size class, the behavior is the same as fullScreen'), fullScreen

## 1c. What happens when the page really is hidden (Home, lock, other tab, library sheet in landscape), and after how long is it suspended?

visibilitychange fires; requestAnimationFrame and CSS animations stop; page timers run at most once per second; workers are not slowed until the process is suspended. WebKit drops the foreground activity and tells the process to prepare: it frees memory caches and rendering resources. The process is suspended as soon as it has answered, at the latest after 20 s; its last assertion is dropped after 8 minutes. So count on seconds, not minutes. A page LOAD keeps the process awake until 3 s after it finished; a later fetch() does not. The same holds for a WKWebView in another app: Apple's default inactiveSchedulingPolicy is .suspend, 'a web view that's not in a window fully suspends tasks', except while it plays media or captures.

*How sure: read in the source.* Where: DOMTimer.h hiddenPageAlignmentInterval() 1_s; ProcessThrottler.cpp processSuspensionTimeout 20_s, removeAllAssertionsTimeout 8_min; WebProcess::prepareToSuspend; Page::updateTimerThrottlingState (18.5, 26.0, 26.6, 27.3). Apple docs: WKPreferences.inactiveSchedulingPolicy. Report: github.com/andresilveirah/FrozenJSWkWebview (JS and timers stand still when the web view is not attached, only on real devices)

## 1d. If the page is suspended: does a running fetch arrive afterwards or fail?

Do not rely on it. The source does not cancel loads when the network process is suspended, so a short break can end well. People report the opposite after locking or switching apps: 'TypeError: Load failed'. Two further traps. (1) On iOS 18 a fetch that starts directly in the visibilitychange handler when the page becomes visible dies after 20-40 s with 'Load failed'; started after a short delay it usually succeeds. (2) In Mobile Safari a click on a download link (<a download>, also blob:) aborts ALL fetches of the page that are running at that moment.

*How sure: reported by people.* Where: Source: NetworkProcess::prepareToSuspend. Reports: big-AGI issue 1276 (iPad Safari); developer.apple.com/forums/thread/771127 (search extract); onyx PR 17926 (server logs 499 at the moment of the click); krthr/fanzines issue 267 (Safari 26.5, upload aborted 89 ms after the tap)

## 1e. Can the page be lost while a sheet is open?

Yes, iOS may end the web process for lack of memory and the page is loaded again when the person comes back. This is reported since 2015 and again in 2026, more often the more memory the page holds: 'Returning from the system photo picker with a model resident in memory is a reliable way to trigger that eviction'. That project's cure was to write the chosen photo to IndexedDB first and to take it up again after the reload. I found no figure for the limit in this situation.

*How sure: reported by people.* Where: github.com/zxc5131210/calorie-tracking/pull/9; rdar://20172315

## 2a. When does the page get the photo after 'Use Photo'? Is there a delay for writing the JPEG?

WebKit encodes the picture on a background queue (UIImageJPEGRepresentation, quality 0.8), writes it to a temporary image.jpg, then starts the closing animation and in the same step hands the file to the page. So the encoding time passes while the camera still covers the page, and 'change' comes at about the start of the closing animation. The work does not wait for the animation. Photos from the library are fetched one after the other while the library sheet is still open. No published time for this JPEG step. The nearest number is Core Image on an iPhone 16 Pro: about 0.03 s for 12 MP, 1.22 s for 24 MP, 2.98 s for 48 MP, where the author blames decoding.

*How sure: read in the source.* Where: WKFileUploadPanel.mm: UIImageJPEGRepresentation (18.5 line 1253, 27.3 line 1290), _chooseMediaItems, _dismissDisplayAnimated, _chooseFiles; FileInputType::filesChosen. Times: developer.apple.com/forums/thread/771625 (search extract)

## 2b. Is 'change' a user activation? May the page call input.click() or navigator.share() from it?

No. WebKit sends 'change' without any gesture. share() and showPicker() can work from it only if the tap that opened the sheet is less than 5 s old, which practically never holds. A chooser opened inside 'change' is dropped in any case: WebKit still counts the old panel as active until the 'change' handler has returned, and it says nothing. Opening the camera again while the old one is still closing is probably dropped by UIKit as well [inferred]. The next photo therefore needs a tap of its own. Each new choice replaces input.files, but File objects that the page keeps in its own array stay valid.

*How sure: read in the source.* Where: WebPage::didChooseFilesForOpenPanelWithDisplayStringAndIcon and FileInputType::setFiles (no UserGestureIndicator); WebChromeClient.cpp runOpenPanel: 'if (!page || page->activeOpenPanelResultListener())' return (26.6 line 998); WebPage.cpp 5859-5860; WKContentView _showRunOpenPanel

## 3a. How long is a tap good for navigator.share({files})?

5 seconds from the tap, in 18.5, 26.0, 26.6 and 27.3 alike. await, promises, setTimeout, fetch or a worker may lie in between; only the clock counts. share() uses the activation up: one tap, one call. Order of the checks: page active; web-share policy of the frame (NotAllowedError); another share still open (InvalidStateError); activation (NotAllowedError); then whether the data can be shared (TypeError, and the tap is already spent). Cancel by the person = AbortError. An earlier test in WebKitGTK agrees: 0 s and 3 s after the tap worked, 5.5 s and a second call did not.

*How sure: read in the source.* Where: LocalDOMWindow.cpp defaultTransientActivationDuration { 5_s } (18.5 line 172, 26.0 line 176); Navigator.cpp consumeTransientActivation() (18.5 line 169, 26.0 line 170, 26.6 and 27.3 line 183). Test: ios-live-camera.md line 206

## 3b. How long is a tap good for input.click() on a file input?

Shorter, and by another rule: WebKit asks for the LIVE gesture, not for the 5 s. It works in the tap handler itself including awaits that settle at once (microtasks), and in a setTimeout or requestAnimationFrame set directly in the handler and firing within 1 s. After a fetch(): refused in 18.5, 26.0 and 26.2; allowed up to 10 s after the tap from 26.4 on (26.4, 26.6, 27.2, 27.3). After a message from a worker, IndexedDB or a toBlob callback: refused in all of them. Refused means silently ignored: no error, no 'cancel' event. WebKit's main (after 27.3) changes to the 5 s rule.

*How sure: read in the source.* Where: FileInputType.cpp handleDOMActivateEvent: if (!UserGestureIndicator::processingUserGesture()) return (26.2 and 26.4 line 164, 27.2 line 165); UserGestureIndicator.h maximumIntervalForUserGestureForwarding { 1_s }; WindowOrWorkerGlobalScopeFetch.cpp: GestureScope::MediaOnly in 18.5/26.0/26.2, userGestureToken->scope() from 26.4; main: commit 0caf3ab

## 3c. Is there a way to open the camera or library after something asynchronous?

Yes: input.showPicker() follows the 5 s rule. It works after an await, a worker or a timer, once per tap, opens the same panel including capture, and is allowed for type=file in cross-origin frames. When refused it throws NotAllowedError instead of staying silent, so the page can show a button. navigator.userActivation.isActive (Safari 16.4 and later) tells beforehand whether the tap still counts.

*How sure: read in the source.* Where: HTMLInputElement.cpp showPicker: consumeTransientActivation() (18.5 line 1439, 26.0 line 1447, 26.6 line 1427, 27.3 line 1440). userActivation: MDN browser-compat-data api/UserActivation.json

## 4a. May getUserMedia be called at page load without a tap in Safari?

Yes. It waits until the page is visible and does not fail for want of a tap. Within one page load WebKit remembers an 'allow' per frame and origin; otherwise Safari decides: site setting 'Allow' = no question, 'Ask' = the question appears, also without a tap. After a refusal in this page load a call without a tap is refused silently. How long the 'allow' lasts once the camera is off: 1 minute up to iOS 26.1; from 26.2, 10 minutes for a call from a tap and 1 minute for a call without one. A reload forgets it. This corrects the plain '10 minutes' of the older note. The part about Safari's own setting is inferred from how WebKit asks for it and from user reports, since that code is closed. Web apps on the Home Screen are reported to forget at every start.

*How sure: read in the source.* Where: MediaDevices::getUserMedia (whenVisible); UserMediaPermissionRequestManagerProxy.cpp getRequestAction, hasGrantedRequest (26.6 line 452, 27.3 line 448) and the interval (18.5 line 1135, 26.0 line 1170); preferences of branches 7620-7625. Home Screen: WebKit bugs 327237, 215884, 280394 (search extracts)

## 4b. What does navigator.permissions.query({name:'camera'}) answer in iOS Safari 18 to 26?

Site setting 'Ask': 'prompt' on a fresh load; 'granted' after an allow in this page load, as long as the memory in 4a lasts. 'Allow': 'granted' from the start [inferred: WebKit treats Safari's yes as lasting access]. 'Deny': 'prompt' until getUserMedia has been called in this page load, then 'denied'; WebKit hides it on purpose and Apple's engineer confirmed it. In an app that does not implement WebKit's private query method the answer is always 'prompt' when nothing was allowed in this load.

*How sure: read in the source.* Where: Permissions.cpp; WebPageProxy::queryPermission incl. shouldChangeDeniedToPromptForCamera (18.5, 26.0, 27.3); github.com/w3c/mediacapture-extensions/issues/185 (youennf, 24 June 2025)

## 4c. And inside a cross-origin iframe with allow=camera?

Without allow=camera the answer is 'denied'. With it, Safari is asked for the TOP site (for example claude.ai), so its site setting counts; grants within the page load are kept per pair (frame origin, top origin). From the earlier research, not repeated: on claude.ai in Safari the first 'allow' reloads the page and the first call still fails; in the Claude app getUserMedia always rejects.

*How sure: read in the source.* Where: Permissions.cpp, WebPageProxy::queryPermission, UserMediaPermissionRequestManagerProxy.cpp; ios-live-camera.md line 78

## 4d. Does 'granted' really mean that no question comes?

Not always. The query assumes that the call will come from a tap and does not look at the frame. From 26.2, when the camera has been off for more than 1 minute, a call WITHOUT a tap can bring the question again although the query says 'granted'. The system's own first question for the app can also come. Treat 'granted' as a good hint and be ready for a question or a rejection.

*How sure: read in the source.* Where: WebPageProxy::queryPermission calls hasGrantedRequest(..., true); UserMediaPermissionRequestManagerProxy.cpp 26.6 line 452, 27.3 line 448

## 5a. How long does opening the camera take?

One published iPhone measurement (iOS 27 / Safari 27, model not named): from the tap to the first picture 0.85 s median with ONE getUserMedia (33 openings), 3.1 s when the page opened the cameras one after another with seven calls (2 openings). The first opening with the question is not included. That is about 0.4 s for each additional opening [my calculation]. Nothing found for iOS 18 or 26.

*How sure: reported by people.* Where: github.com/Quenary/cardholder_pwa/pull/98

## 5b. Are device ids stable, and does asking for a remembered deviceId work in Safari?

Yes, both. The id is a hash of the camera's own id and a random salt per (site, top site); the salt is on disk, so ids stay the same between loads and visits until the person deletes website data. In private browsing or a non-persistent store the salt is in memory only and ids change with every session. groupId changes on every load. A remembered id can go straight into getUserMedia without enumerateDevices. If it no longer exists, 'exact' fails with OverconstrainedError and 'ideal' takes another camera. It does not make one opening faster, it saves the SECOND opening. Before the permission in this page load enumerateDevices shows one camera with empty id and label. The report in 5a says a remembered id 'can disappear', so a fallback is needed.

*How sure: read in the source.* Where: DeviceIdHashSaltStorage.cpp; WebsiteDataStore::ensureDeviceIdHashSaltStorage (directory only if isPersistent()); RealtimeMediaSourceCenter::getUserMediaDevices (18.5, 26.0, 26.6, 27.3)

## 6a. H.264 with VideoEncoder on iPhones: published numbers for 1080x1440?

None for exactly 1080x1440. Best source, an iPhone 14 with Safari 27.2 and the Claude app's web view (same numbers in both): H.264 at 1170x2532 about 110 frames/s in 'realtime' mode; at about 540 px short side 231-233 frames/s in 'realtime' and 472-476 in 'quality' mode; drawImage plus new VideoFrame(canvas) costs about 13 ms per frame and holds everything at 71-74 frames/s; parallel encoders were slower or failed. By pixel count 1080x1440 should give about 200 frames/s or more, so 90 frames need less than half a second of pure encoding [my calculation]. A weaker table contradicts this: 12 frames/s for 1080p from canvas in Safari on an iPhone 16 Pro, but 120 in Chrome on the same phone, which also uses WebKit.

*How sure: reported by people.* Where: github.com/Gladimore/rapid-video-compressor NOTES.md (copy: (not kept) webcodecsfundamentals.org, encoder table, Dec 2025

## 6b. canvas.toBlob JPEG at 2048 px: published numbers?

None found for iPhones. Only a report that toBlob blocks the main thread long enough to drop frames (more than 50 ms), and the source, which encodes synchronously.

*How sure: not found.* Where: openreplay issue 5119; WebKit canvas toBlob source

## 6c. createImageBitmap(blob): published speed?

No iPhone number found. One maker of image tools (May 2026) writes that in Safari an HTML image element is faster than createImageBitmap. From the source read earlier: createImageBitmap and img.decode() always decode the full picture (48 MP = 195 MB), also with resizeWidth, while drawImage of an <img> decodes a reduced version for pictures above 5 MP. So the <img> way should be cheaper for photos of 12 MP and more, but nobody has published the difference.

*How sure: not found.* Where: Ludicon (search extract); research notes on WebKit's decoding

## 7a. File with 'cache-control: private, no-cache' and no ETag: kept in WebKit's HTTP cache and reused within the visit?

No. The disk cache does not even store it ('unlikely to reuse': no-cache and nothing to check it against); 'private' plays no part. Bodies read by fetch() are never reused from the memory cache. Measured in WebKitGTK, requests seen by the server: fetch once and again = 2 full downloads; the same with cache:'force-cache' = again a full download; two at the same time = 2 downloads; <link rel=preload as=fetch> followed by fetch() = 2 downloads, so a preload link would load the 25 MB TWICE. For comparison: with an ETag the second fetch gets a 304 without body, with max-age there is no request at all. The same after location.reload().

*How sure: read in the source.* Where: NetworkCache.cpp makeStoreDecision -> NoDueToUnlikelyToReuse, makeUseDecision; CachedRawResource::canReuse (DoNotBufferData, 18.5 line 305, 26.6 line 307); CachedResourceLoader::determineRevalidationPolicy (18.5, 26.0, 26.6, 27.3). Measured: (not kept) WebKitGTK 2.52.6, not an iPhone

## 7b. The module map and workers?

A module once loaded stays for the life of the page whatever the headers say: second import() = no request, and import() after <link rel=modulepreload> = no request. EVERY new module worker, however, loads its script and all its imports over the net again (measured: 2 of 2 files, each time). A module that failed once stays failed for the page, and a failed modulepreload spoils the later import() just the same, although the server is fine by then (measured). Six modulepreloads of 300 ms each, started together, took 312 ms, and the imports afterwards 0 ms.

*How sure: read in the source.* Where: CachedResourceLoader::determineRevalidationPolicy for the reloads; the rest measured in WebKitGTK 2.52.6: (not kept) and (not kept)

## 7c. And in a WKWebView with a non-persistent data store?

There is no disk cache at all. Measured in a private WebKitGTK window: even a file with max-age=3600 and a file with an ETag are downloaded in full again by the second fetch of the same visit. The module map works as usual. Cache Storage, IndexedDB and camera ids live in memory for as long as the store. Which kind of store the Claude app uses is not known.

*How sure: read in the source.* Where: NetworkSession.cpp: disk cache only if (!m_sessionID.isEphemeral()) (26.6 line 199); NetworkSessionCocoa.mm URLCache = nil. Measured: cache2.mjs with --private, WebKitGTK 2.52.6

## 7d. Where can the 25 MB stay then?

Within the visit: in the page's own memory. Next to it Cache Storage, which ignores HTTP headers and survives a reload; in Safari on an own host it also lasts for later visits. In the claude.ai frame Safari's tracking prevention deletes it some seconds into a later visit, so there plan one download per visit. The only way the earlier tests found to keep it there: as an upload of the artifact, served with 'max-age=31536000, immutable', where a second visit after a browser restart made no request at all (WebKitGTK, not tried on a phone; as base64 text it is 33.5 MB instead of 25).

*How sure: read in the source.* Where: ios-live-camera.md (storage section) and research/skeptic.md section 2, both earlier work, not repeated today

## Extra: what does a new depth worker for every photo cost?

Hardly any processor time, but network round trips and waiting. Measured on this PC in node with the site's own files (two rounds): compiling plus unpacking the weights 23 and 9 ms, against 3,390-4,750 ms for one depth map. Memory of the network: 32 MB when loaded, 91 MB after a photo. By 7b each new worker in WebKit also fetches worker.js, then net.js and wiggle3d.js, then the .wasm: three round trips one after the other for each photo, and two more for the second worker that paints the views.

*How sure: inferred.* Where: (not kept) (load of the machine about 8, processor time compared); site/js/depth/single.js depthOf() and SingleViews.wake(); site/js/depth/worker.js

## Advice that followed from it

- WHEN TO FETCH THE 25 MB: with fetch() from JavaScript, never with <link rel=preload> (WebKit would download it twice). If the mode is already 單張 or the person chooses it: start at once, after the first screen stands. In the other modes: start when the first screen and the later modules are loaded and the page is visible, with priority:'low'. At the latest: in the tap that opens camera or library for ONE photo, first start the fetch and then call input.click() in the same handler without an await. 25 MB take about 2 s at 100 Mbit/s, 10 s at 20 Mbit/s (calculated), so much of it can disappear behind the camera sheet.
- Loading in advance costs 25 MB of mobile data per visit, also for people who never take a single photo, and Safari does not tell the page whether it is on mobile data. That is a decision for the owner. The saving alternative is to start only when 單張 is chosen or the shutter is tapped.
- Keep the bytes in page memory for the whole visit and put them in Cache Storage as a second copy for a reload. Do not count on the HTTP cache: nothing is kept there.
- Have a depth worker READY before the photo comes: start it while the weights load or the sheet is open, with scripts, WASM and weights loaded. To give memory back, end the used worker after a photo (91 MB) and start the next one right away (32 MB), not at the next tap. The gain is about three network round trips per photo, not processor time.
- Expect breaks: on 'Load failed', or after the page was hidden, fetch again, but only about 1 s after the page is visible, never directly in the visibilitychange handler. Splitting the weights into 4 to 6 files would make a retry cheap; whether claude.ai answers Range requests is not known.
- Never click an <a download> link while the weights or an upload are running: in Mobile Safari this aborts all running requests. Wait, or start the download again afterwards.
- BETWEEN TWO PHOTOS: in 'change' first copy the bytes into the own list and into storage (iOS may reload the page while the camera is open). Then at once decode small, make the thumbnail, and track or align against the previous photo in the worker. Workers and timers very probably go on under the camera sheet, so this can be finished before the next photo comes. Close large bitmaps first: less memory means less risk of a reload.
- Do not open the next camera from 'change': WebKit drops it silently. Show a large 'next photo' button and call input.click() directly in its tap. If something asynchronous must come first, use input.showPicker(): 5 s, and it reports an error instead of staying silent.
- FILE: build the MP4 or JPEG in the background as soon as the views stand. If it is not ready at the tap on save, the page may still wait up to about 4 s and then call share(); navigator.userActivation.isActive says whether the tap still counts. After that a new tap is needed. One tap allows one share().
- Leave the encoder order as it is (latencyMode 'quality' first, about twice as fast as 'realtime' in the one published measurement on an iPhone 14) and go on avoiding new VideoFrame(canvas) for each frame (about 13 ms each there).
- LIVE CAMERA: exactly one getUserMedia per opening, each additional one costs about 0.4 s. Remember the id of the chosen lens and ask for it directly (deviceId exact), with a fallback on OverconstrainedError. Start without a tap only when permissions.query says 'granted', and be ready for a question all the same. Leave the camera on between two shots: the permission without a tap lasts only 1 minute after it is switched off.
- LATER MODULES: stock() in main.js loads nine modules one after the other with a HEAD before each, 18 round trips. Keep the HEAD, because a failed module stays failed until the page is opened again, but send all HEADs together and then all imports together: about 2 round trips.
- Do JPEG encoding and full decodes in a worker where possible. For photos above 5 MP try drawImage of an <img> instead of createImageBitmap(blob): by the source it decodes a reduced version. No iPhone numbers exist, so time both on a phone.
- Do not use visibilitychange or blur to notice that a sheet is open; they do not come with the camera, or only in some versions. Use the own tap and 'change'/'cancel'.
- STILL TO BE SETTLED ON A REAL PHONE, about one minute: a page that records every 100 ms the timer, requestAnimationFrame, a counter in a worker, the bytes received and document.visibilityState while the camera sheet, the library upright and the library on its side are open, in Safari and in the Claude app, and shows the record afterwards. Answers 1a and 1b depend on it.
