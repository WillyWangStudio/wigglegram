# iPhone Safari: live camera, frames, encoding, saving, storage (iOS 17 to 27)

Written 2026-12-25. How sure each line is:

- **[V]** I ran it here, in WebKitGTK 2.52.6 (or Chromium 159 where it says so). Same WebKit core as the iPhone, but camera, codecs and canvas are
  not Apple's, so a [V] on those three does not prove the iPhone. Storage, permissions, WebGL and constraint logic are shared code.
- **[S]** I read it in the WebKit source of that Safari version (raw.githubusercontent.com, branches for 17.0, 17.2, 17.4, 17.6, 18.0, 18.3, 18.5, 26.0, 26.2, 26.4, 26.6, 27.2, 27.3).
- **[D]** Apple release notes / Apple docs / MDN compat data / the claude.ai platform's own docs say so.
- **[R]** Somebody reports it (forum, bug comment, GitHub issue); not checked.
- **[I]** My conclusion.

Public Safari today is **27.3** (14 Dec 2026) [D], so the phone is probably on iOS 27.x, not only 17-26.
File input, the photo picker and the 480x360 problem are in `ios-file-capture.md`; not repeated here.

Tested code and tools are in `ios-live-camera/` (called `$R`), see section 11.

---------------------------------------------------------------------------------------------------

## 1. What the architect must know

1. **Nothing the page stores in the browser lasts inside the claude.ai frame on an iPhone.** IndexedDB and localStorage are memory only there; Cache Storage and
   OPFS are written to disk but Safari's tracking prevention deletes them a few seconds into a later visit. "Shoot now, choose the look later" therefore
   needs the platform's `assets` + `db`, or an https host of our own. (Section 2)
2. **Best capture is the live viewfinder in Safari**: 1920x1440 at 30 or 60 fps, no electronic stabiliser, white balance can be locked, own bit rate.
   `facingMode:'environment'` opens a virtual camera that may change lens in mid sweep: pick the plain 1x lens by hand (`$R/code/live-camera.js`). (Section 3)
3. There is **no control over focus, exposure, macro or stabiliser** in any iPhone browser. Exposure steps must be evened out in software. (Section 3)
4. **Record with MediaRecorder, then read the file back** through the same path as an imported clip. Raw frames of a sweep do not fit in memory. (Section 4)
5. **Encode with `VideoEncoder`, Constrained Baseline `avc1.42e0xx`, level 4.0 or higher.** Main and High can return nothing at all before iOS 27.2. (Section 5)
6. **Own I420 frames are always taken as full range up to iOS 26.6**, whatever `colorSpace` says; from 27.0 the flag counts. `mp4.js` sends limited range, so on 26.x its stream carries a wrong range flag: washed out wherever that flag is believed. (Section 5)
7. **HDR (HLG) clips:** `VideoDecoder` on iPhone hands out the raw HLG values tagged as sRGB. Correct them by the tag of the decoded frame, or read such clips through `<video>`. (Section 6)
8. The first draw after a seek may show the **old** picture. The recipe in section 6 checks `mediaTime` and retries.
9. **Share and download only from a fresh tap**, when the file is already finished; the permission lasts 5 s and is used up by one call. (Section 9)
10. Some questions can only be settled on the real phone. `$R/code/diag.html` asks them with two taps. (Section 10)

---------------------------------------------------------------------------------------------------

## 2. Storage

### In a frame from another site (the claude.ai artifact)

| Store | What happens | How sure |
|---|---|---|
| localStorage, IndexedDB | memory only: survives a reload, gone when Safari's network process ends | [S] 17.0, 18.0, 26.0, 27.3 (`ScriptExecutionContext::canAccessResource` -> `DefaultForThirdParty`); [V] empty after a browser restart; WebKit's own policy page is quoted as saying the same [R] |
| Cache Storage, OPFS | on disk, one box per (top site, frame origin); **deleted by tracking prevention** | [S] + [V], next paragraph |
| `navigator.storage.persist()` | always false in the frame | [S], [V] |
| sandbox without `allow-same-origin` | every store throws `SecurityError` | [V] |

**Why Cache Storage is deleted** [S 18.5, 26.6, 27.3]: loading the frame writes its site into the tracking table (`logFrameNavigation`), but a tap is credited only to the
**top** site (`logUserInteractionWithReducedTimeResolution`). The default removal mode for Safari and for apps is `AllButCookies`, and a site without any tap of its own is due at once
(`shouldRemoveAllButCookiesFor`). The pass runs 5 s after a page load, at most once an hour. **[V] with `--enable-itp`:** the frame's data was still there at 3 s of the next visit and gone at 6 s;
in the control run, with a tap on record for the frame's own site, it stayed. (`$R/gtk/itp.mjs`; the tracking table was aged by hand, because a fresh profile has no old taps.)

This assumes that the frame's host belongs to another site than claude.ai. If it were a subdomain of claude.ai, taps would count and Cache Storage would last (IndexedDB still would not: that rule compares origins). Check `location.origin` in the published page.
In apps it is on as well; only a web browser app, or one that asks for cross-site tracking, can have it off [S 27.3]. How the Claude app's web view treats the frame was not tested.

### What to use instead

| Where | Works (frames) | Presets, settings |
|---|---|---|
| claude.ai artifact | `assets.upload(jpegBlob)`, ids in a `db` document [D: 32 MiB per file, image/jpeg and video/mp4 accepted, `/_blob/<id>` is same-origin, `assets.list()` gives `usage.maxBytes/maxFiles`; editors and owner only] | `db`, `data/users/<id>/...` (already in `store.js`) |
| own https host | IndexedDB, as `store.js` does | localStorage + IndexedDB |

- The platform says not to put photos into `db` as base64: 100 MB in total [D].
- Uploading photos to the person's claude.ai storage is their decision: ask once, in plain words. Without it, say that the works of this visit are gone when Safari closes, and offer to save the original frames to Photos (one JPEG strip that the app can open again).
- `works.lasting` has to be false when `self !== top` on iOS.
- `$R/code/store-cache.js` is a tested key/value store on Cache Storage. In the frame it is good for one thing: getting through a crash or reload within the visit.

### At the top level (own host)

- Data stay while the person taps the site at least once within **30 days of browser use** from iOS 18.0, 7 days in 17.x [S]. Home Screen web apps are exempt [S].
- Quota 60 % of the disk per origin in Safari, 15 % in apps, a tenth of that in a foreign frame [S].
- IndexedDB connections could die until reload before 26.5 (172247569) [D], more fixes in 27.0 [D]: reopen on `close`, retry once. Store `ArrayBuffer`s, not Blobs (as `store.js` does): Blobs are refused in private mode on 17.0 [S] and failed in my test session too [V]. No unique indexes: until 27.3 a failed `put()` could delete the old record (181513905) [D].

---------------------------------------------------------------------------------------------------

## 3. getUserMedia

**Where it works.** Safari only. In the Claude app `getUserMedia` rejects [D]. On claude.ai the first "allow" **reloads the page** and the first call still fails with `NotAllowedError` [D]: ask before anything worth keeping is in memory, or save it first.
Safari itself asks for claude.ai as well; inside one page load its answer is kept, and forgotten after 10 minutes without capture or 24 h [S]. After a refusal, calls without a tap are rejected silently [S].

**Lenses** [S 17.6 to 27.3]. Order in `enumerateDevices()`: the front camera first, then what the phone has of *triple, dual wide, ultra wide, dual, wide, telephoto*. `facingMode:'environment'` takes the first rear one, so a virtual camera on every phone with an ultra wide.
Such a camera changes its lens by itself (Apple: `primaryConstituentDeviceSwitchingBehavior` defaults to automatic [D]; WebKit never sets it [S]). A change of lens moves the viewpoint by about a centimetre and ruins the sweep [I]. People complain about it in WebKit bugs 253186 and 262416, still on 26.3 [R].
The page can tell lenses apart after permission: `InputDeviceInfo.getCapabilities().zoom.min` is 0.5 for the two virtual wide cameras and 1 for the rest [S]; labels are localized, but the plain lens always has the shortest name [I]; `focusDistance.min` is a few centimetres only for the ultra wide [I].
`pickPlainWide()` uses all three; tested with four kinds of phone, two languages and without labels [V, made-up lists].

**What can be set** [S 27.3, also main]: `zoom`, `torch`, `whiteBalanceMode` ('manual' = locked as it is now, 'continuous', 'single-shot'; from 17.4). Nothing else. Order: open, let it settle for half a second, lock white balance at the start of the sweep, unlock afterwards.
`applyConstraints` replaces all earlier constraints: always send the size again. `exact/min/max` for zoom and friends inside `getUserMedia` is a `TypeError`; use `ideal` [V].

**Size and rate.**
- Give width **and** height, as landscape numbers, also when the phone is upright. With portrait numbers WebKit takes a larger format and crops it: 1080x1920 came out of a 3840x2160 stream [V].
- Default is 640x480 at 30 [V].
- A rate the size does not have: WebKit looks for a **larger** format that has it, otherwise drops the rate [S]. Mock camera, 1920x1080 at 60 asked, 15 fps received [V]. So check `getSettings()` and go back to 30; `openRear()` does it [V]. When `getSettings()` is larger than `videoWidth x videoHeight`, a bigger stream is being cropped: narrower view, more heat.
- 1920x1440 exists on all recent iPhones as far as I know, at 60 fps too [I]; no source I could open lists what Safari gives on which model. 4032x3024 may be possible [S], useless for a sweep.
- Read the size from `video.videoWidth/Height` after the first frame. `getSettings()` still says landscape for the first 100-400 ms on 26.6 [R].

**Motion blur.** WebKit sets the shortest *and* longest frame time to 1/fps [S], so exposure can never be longer than that. A 10 cm/s sweep one metre from the subject smears about 4.6 px at 1/30 s and 2.3 px at 1/60 s in a 1920 px wide picture [I, F about 1390 px].
In daylight exposure is far shorter and 30 fps is fine; indoors 60 fps is the only lever a page has.

**Stabiliser.** Apple's `preferredVideoStabilizationMode` is off unless an app sets it [D], and the WebKit source has no mention of it [S]. A live sweep therefore keeps its real parallax and its full field of view; the Camera app's clips are stabilised and cropped. The lens's own optical stabiliser remains [I].

**Also:** the camera stops when Safari goes to the background (`mute`/`ended`: show "tap to continue", open again). While the camera runs the screen stays awake (17.0) [D]. `torch` works in the video stream.
In a foreign frame that has not been touched yet `requestAnimationFrame` runs at 30 fps, in Low Power Mode always [S].

---------------------------------------------------------------------------------------------------

## 4. Getting the frames

**Record, do not collect.** One 1920x1440 RGBA frame is 11 MB, three seconds at 30 fps are 1 GB. Reports speak of a limit near 1.5 GB for a page, and 2 GB on an iPhone 17 Pro [R: bug comment; Apple forum 823061]; WebKit itself starts clearing caches at half of min(3 GB, RAM) [S].

`MediaRecorder` on iPhone [S 27.3 unless noted]:
- `video/mp4`, H.264, always Constrained Baseline (`avc1.42000a` in the source) whatever profile the type names; HEVC when the type says `hvc1`. WebM since 18.4 [D], no use here.
- Default 10 Mbit/s and **no upper limit** on `videoBitsPerSecond`: ask for 30 Mbit/s at 1920x1440.
- Fragmented MP4, a key frame at least every 2 s, upright shots carry a rotation matrix in the track. From the front camera that matrix is missing since iOS 18 [R, bug 323550]; the rear one is fine.
- Before 18.4 frames could be out of order (143956063) [D]; before 27.3 frames could be dropped at `stop()` (183975207, 184271782) [D]: keep recording 200-300 ms after the sweep, sort by time, and look at the result: a file without pictures is possible (section 11) and must lead to the JPEG way or to "try again", not to an error.
- Draw a small analysis picture per `requestVideoFrameCallback` while recording if live feedback is wanted; `metadata.mediaTime` is the frame's true time, `new VideoFrame(video).timestamp` is `currentTime`, not the frame's [S], [V].

Other sources, and why not: `MediaStreamTrackProcessor` exists from iOS 18, in dedicated workers only, one frame of buffer [S][D]; it hands out unrotated frames [S]. `ImageCapture.takePhoto` (18.4) could fail for good until 27.3 (183640839) [D]; `grabFrame` from 26.0 [D]. Both are optional extras.

---------------------------------------------------------------------------------------------------

## 5. Writing the MP4 with VideoEncoder

Supported from 16.4, HEVC 17.4 [D]. `isConfigSupported` checks the shape of the codec string, not whether frames come out [S][V]: always encode one real frame first.

| Fact | Versions | How sure |
|---|---|---|
| Main and High could stall and give no output | fixed in 27.2 (188201298) | [D]; the mediabunny library always takes Baseline on WebKit [its source] |
| Encoder keeps too many frames | fixed in 27.3 (188201578) | [D]; at most 4 encode operations in flight [S] |
| After the page was in the background a frame can vanish without an error | all | [S]: use a watchdog, pause the export when `document.hidden` |
| Key frame only every 7200 frames / 240 s unless `keyFrame: true` | all | [S] |
| No B-frames; `latencyMode:'realtime'` may drop frames: keep 'quality' | all | [S] |
| Odd sizes and alpha refused | all | [S][V] |
| Frame rate is cut down to what the level allows: level 4.0 or more for 1080x1440 at 30 | all | [S] |
| `decoderConfig.colorSpace` is a constant (bt709 / sRGB / full range), whatever was written | 26.6, 27.3 | [S]: do not copy it into `colr` |

**Range of own YUV frames** [S 17.0 to 26.6]. `new VideoFrame(i420, { format:'I420', colorSpace:{ fullRange:false } })` is put into a *full range* buffer up to 26.x; the flag only counts from 27.0 (170299037 [D], source of 27.2 [S]).
Limited-range data then shows black as dark grey and white as light grey, and the encoder marks the stream as full range [I]. Two ways out:
1. Ask the browser: draw a small frame with Y = 235, U = V = 128, `fullRange:false`. Result 255 = the flag counts, 235 = it does not. Works in both local engines (253 and 255; 235 with `fullRange:true`) [V].
2. Where it does not count, convert to full range and say `fullRange:true`: right in every version [I from S].

Then take the truth from the stream: `avcColour(decoderConfig.description)` in `$R/code/avc-colour.js` reads range and colours from the SPS; checked against four ffmpeg files [V]. Write the same values into `colr`.

`new VideoFrame(webglCanvas)` from an HTML canvas stays on the GPU; from a 2D canvas, OffscreenCanvas or ImageBitmap it is read back by the CPU [S].

---------------------------------------------------------------------------------------------------

## 6. Reading a clip

### VideoDecoder
- Accepts `avc1.` (up to High 5.2), `hvc1.`/`hev1.` (17.4), `vp8`, `vp09.00`, `av01.0`; not `dvh1` or `avc3`: rename Dolby Vision tracks to `hvc1` [S].
- **HDR:** for H.264 and HEVC WebKit asks for 8-bit pictures and then writes "BT.709, sRGB" on every one, in 27.3 too (`overrideColorSpaceAttachments` in RTCVideoDecoderH264/H265.mm); the colour override added in 27.0 only reaches VP9 and AV1 [S].
  So a canvas shows an HLG clip flat and pale: the raw HLG values, taken apart with the wrong matrix [I]. `frame.colorSpace.transfer` is then `iec61966-2-1` although the file says `hlg`: that is the test.
  Cure: undo the matrix, then convert the values as HLG with our own curve. `$R/code/hdr-label.js` has the test and the matrix; on made-up frames with the iPhone's tag the largest error fell from 5 to about 2 steps of 255 [V, both engines]. The matrix is the small part, the curve the large one.
  The other way is `<video>`, where Apple converts (unknown how bright; "washed out" HDR video was fixed in 27.0, 172721079 [D]). `diag.html` measures both ways with a small HLG clip.
- Frames are not rotated [S]. B-frame order was wrong until 27.0 (145093697, 168046597) [D]: sort by timestamp. After `flush()` the next chunk must be a key frame.
- `createImageBitmap(videoFrame, x, y, w, h)` ignores the crop and `flipY` [S 17.0-27.3][V]: draw on a canvas instead.
- `blob.stream()` is unreliable on WebKit, use `blob.slice().arrayBuffer()` [R, mediabunny and Remotion].

### `<video>` fallback
`drawImage(video)` is upright and colour managed [S]. In WebKitGTK `new VideoFrame(video)` was **not** rotated [V]: do not use it.

Traps on iPhone:
- **Loading.** iPhone web views reduce `preload="auto"` to metadata [S], so `loadeddata` comes only after `play()` or a seek. In Low Power Mode and when the phone is hot, `play()` without a tap is refused even when muted [S], and the `change` event of a file input is not a tap [S]. So wait for `loadedmetadata`, then set `currentTime`: a seek starts the loading by itself [S].
- **Old pictures.** After `seeked` the video output can still hold the previous frame, and gives up waiting for good after one time-out [S]. Several projects met it in 2025/26 [R].
- `requestVideoFrameCallback` can stop firing after some seeks [R], and can report a late frame of the *previous* seek [R].
- The first draw can block up to 1 s [S].

**Recipe: `$R/code/seek.js`** (`openSeekable(blob)`, `show(t0, t1)`, `close()`). Muted, inline, no AirPlay, in the document; wait for `loadedmetadata` only; `play()` then `pause()` where allowed; listen with `requestVideoFrameCallback` **before** setting `currentTime`
to the middle of the frame; accept only a `mediaTime` inside the frame; otherwise try again, and after two misses with a new `<video>` element.
[V] 13 of 13 frames right in WebKitGTK and Chromium, at top level and in the sandboxed foreign frame (12 of 12), also with a `play()` that is always refused, with callbacks that report wrong times, with callbacks that stop for good, with a rotated clip; a broken file gives `code: 'codec'`. Neither engine shows the iPhone's stale picture by itself, so the phone still has to confirm it.

Cheaper on the phone [I]: play the clip once, take small analysis pictures in `requestVideoFrameCallback`, then seek only to the 4-8 chosen frames. Do not count on seeing every frame.

---------------------------------------------------------------------------------------------------

## 7. Canvas, memory, big photos

- Largest canvas area 4096x4096 on iOS 17, 8192x8192 from 18.0 [S]. The old cap on total canvas memory is gone since 17.0 [S].
- Photos: `drawImage(<img>)` into a small canvas decodes reduced when the picture is over 5 MP; `createImageBitmap(blob)` and `img.decode()` decode all of it (48 MP = 195 MB) [S]. So: `<img>`, wait for `load`, draw at target size on an sRGB 2D canvas, set `src=''`, next.
- That canvas also turns Display P3 into sRGB. Uploading a P3 photo straight to WebGL gives pale colours [S/I].
- `toBlob` and `convertToBlob` encode synchronously [S]: do them in a worker. No WebP output [D].
- `getContext('2d', { willReadFrequently: true })` works from 18.0 [D]: use it for small analysis canvases, not for the ones that are shown.
- **Canvas noise.** In Private Browsing, or with Safari's "Advanced Tracking and Fingerprinting Protection" set to all browsing, reading a canvas back changes its pixels by up to 3 steps, alpha too, so opaque pixels can come back as 252 to 255 [S 27.3, `CanvasNoiseInjection`].
  It hits `toBlob`, `getImageData` and `drawImage(webglCanvas)`. Free of it: `gl.readPixels`, and pictures or videos drawn straight onto a 2D canvas [S]. Drawing one canvas into another is reported to be very slow with it, about 90 ms [R]. In ordinary browsing iOS 26 and later turn it on only for scripts on Apple's list of trackers [S 27.3, D 26.0]; `diag.html` shows whether it is active (`canvas noise`).
  So read finished frames with `gl.readPixels` (as `mp4.js` and `gif.js` do), use `{ alpha: false }`, never test for `alpha === 255`.
- `ctx.filter` is not available [D]. Safari 27.3 fixes a 2D context that stayed dead after a failed allocation (186799597) [D].
- Set canvases to 0x0 and call `close()` on bitmaps and frames as soon as they are used. One decoder and one encoder at a time.

---------------------------------------------------------------------------------------------------

## 8. WebGL2

- Textures up to 16384, 3D 2048 [S][V]. 33x33x33 LUT as RGBA8 or RGBA16F with linear filter works [V].
- `RGBA16F` as a render target needs `EXT_color_buffer_half_float` or `EXT_color_buffer_float`, asked for explicitly: incomplete without, complete with [V]. RGB10_A2 needs nothing [V].
- `OES_texture_float_linear` does not exist on iPhone, the half-float one is built in [D]. Both local engines have it, so **a 32-bit float LUT passes every local test and is black on the phone** (black without the extension [V]).
- `UNPACK_FLIP_Y_WEBGL` works for canvas, video and VideoFrame, and is **ignored for ImageBitmap** [S][V]: use `imageOrientation:'flipY'` when making the bitmap, or flip in the shader.
- 16 contexts per page, then the oldest is lost for good [S][V]: one shared context, and one spare while exporting.
- `preserveDrawingBuffer` is not needed: `drawImage`, `toBlob` and `readPixels` see the picture as long as they run in the same task as the draw call; a few frames later the canvas reads as black [V].
- The context goes away when iOS ends the GPU process. It comes back only if the `webglcontextlost` handler calls `preventDefault()` [S]; build textures and programs again then.
- OffscreenCanvas with WebGL works in workers from 17.0 [D]. Safari 27.3 fixes orientation and speed of WebGL to 2D copies (184913852) and a slow-down in texture uploads (190047059) [D].

---------------------------------------------------------------------------------------------------

## 9. Saving

- **Own host, Safari:** `navigator.share({ files: [file] })` opens the share sheet with "Save Video / Save Image". Only `files`: with text or url added it can fail [R, bug 244408]. One tap allows one call within **5 s**: 0 s and 3 s after the tap worked, 5.5 s and a second call did not [V]. So finish the file first, then show the save button. Cancel is an `AbortError`: not an error.
- **claude.ai frame:** share is refused ("Third-party iframes are not allowed to call share()") [V][D]; `downloads.save()` is the way, from a tap [D].
- **Long press** on an `<img>` with a `blob:` GIF offers "Save to Photos", and WebKit hands over the original bytes, so the GIF stays animated [S]. Not for canvas or `<video>`. A useful second way for GIFs on claude.ai in Safari, where a download ends up in Files. Unknown in the Claude app.
- Convert nothing at save time. `canShare()` does not check file types [S].

---------------------------------------------------------------------------------------------------

## 10. Only the phone can tell

`$R/code/diag.html` (page text in Chinese; needs `avc-colour.js`, `live-camera.js`, `hlg-test.js`, `hdr-label.js`, `seek.js`, `hlg.mp4`, `two.gif` beside it) runs 1-7 with one tap, 8-10 with a second one, and copies the result as text. It runs in WebKitGTK and Chromium [V].
Open it, close Safari, open it again after an hour: question 1 needs two visits.

1. Which stores still hold the time of the first visit? (`kept ...`)
2. Which host is the frame really on? (`origin`, `ancestors`)
3. Does the range flag count? (`yuv limited`: error below 6 = yes, about 20 = no)
4. Do Baseline, Main and High each return 24 of 24 frames, and how fast?
5. Are the colours right after encode and decode? (`error`, in steps of 255)
6. What becomes of an HLG clip? (`hlg decoder`: `offCodeWrongMatrix` up to 4 = section 6 is right; `hlg video`: `grey` is what `<video>` makes of 0, 25, 50, 75, 100 %)
7. Is a long-pressed GIF saved to Photos, and does it move there? Is canvas noise on (`canvas noise`: anything but 0 and 255)?
8. Lens list with zoom and focus values.
9. What arrives for 1920x1440 at 60, 1920x1080 at 60, 4032x3024?
10. MediaRecorder: real bit rate, and how much of the 2.3 s recording is in the file (`ms`); does white balance lock?

---------------------------------------------------------------------------------------------------

## 11. Testing without a phone

- **WebKit with a working fake camera, no dialog** [V]: start MiniBrowser with `--enable-mock-capture-devices=true --enable-media-stream=true`. It has a front and a rear camera (zoom, torch, white balance, focus distance, up to 3840x2160 and 120 fps on paper), and `MediaRecorder` writes MP4. With my harness: `cd $R/gtk; MBARGS="--enable-mock-capture-devices=true --enable-media-stream=true" node t8.mjs`.
  This camera has no 4:3 format: 1920x1440 is cropped from 3840x2160, which runs at about 3 pictures a second on this machine, and MediaRecorder then returns an MP4 of 671 bytes without pictures [V]. That is this machine, not the iPhone.
  With 1280x960 the app's own `live.js` works from opening to `openClip()`: lens `wide`, white balance locked, 28 frames [V] (`t18.mjs`; only 1.1 s of a 2.7 s recording arrived here, `diag.html` prints the same figure on the phone).
- `$R/gtk/wd.mjs` starts WebKitWebDriver and serves a page at top level or in a sandboxed foreign frame (`/frame`). `itp.mjs` + `itp-db.py` test tracking prevention, `persist.mjs` a restart.
- WebKitGTK differs from the iPhone: GStreamer codecs, HLG decoded with the right tag but drawn without conversion [V], float-linear present, `navigator.storage` and `MediaStreamTrackProcessor` off by default. It does decode HEVC Main 10; the Playwright Chromium does not [V].

---------------------------------------------------------------------------------------------------

## 12. Problems in the drafts (state at 06:50 UTC)

`site/js/store.js`, `env.js`, `media/rear.js` and `media/live.js` already follow these notes. Still open:

`research/media-io/clip.js` and `site/js/media/clip.js`
1. HDR. `site` does nothing for HLG clips. The new `hdr.js` in `research/media-io` draws a test frame tagged HLG and derives the correction from it; the iPhone's decoder frames are tagged sRGB, are drawn differently, and the correction would not fit [I from S].
   Decide by the first decoded sample's `colorSpace.transfer`: not `hlg`/`pq` -> `relabel()` (`hdr-label.js`), then `convert(transfer)` directly; otherwise the ramp as it is.
2. The `<video>` path waits for `loadeddata`, which never comes in Low Power Mode when `play()` was refused: 12 s, then an error. Wait for `loadedmetadata`, then seek (`seek.js`).
3. When no matching `mediaTime` arrives, it paints whatever is there. Try again, then use a new element (`seek.js`).

`research/media-io/mp4.js` and `site/js/media/mp4.js`
4. Limited-range I420 (`fullRange: false`): the flag is ignored up to iOS 26.6. Range test, or full range everywhere on WebKit. (Section 5)
5. `colr` is written from what we meant; compare with `avcColour()`.

`site/js/media/live.js`
6. A recording without pictures (see section 4) ends in "not a readable video". Check it right after `stop()` and use `collect()` from then on.
7. Small: the `visibilitychange` listener is added at every opening and never removed. A call or another app that takes the camera gives `mute` on the track, not `ended` [S]: treat it like `ended`.

---------------------------------------------------------------------------------------------------

## 13. Sources, and what I could not open

- Apple: Safari release notes 16.4 to 27.4 (developer.apple.com, JSON), AVFoundation reference pages. WebKit source as listed above. MDN browser-compat-data. claude.ai platform docs through the artifacts server (`camera`, `db`, `assets`, `downloads`, pages guide).
- `webkit.org`, `bugs.webkit.org`, `blog.addpipe.com`, `discourse.threejs.org` are blocked by this session's network, and Apple's forum asks for a human check: bug numbers and forum threads marked [R] come from search results only. To read them, add these hosts to the environment's allowed hosts.
- `9to5mac.com` could not be opened either. Unknown: memory limit of iOS's GPU process; behaviour of the Claude app's web view (storage, long press, tracking prevention).
