# What an iPhone hands a web page through `<input type="file">` (iOS 17, 18, 26, 27)

Date 2026-12-25. Tags: **[V]** checked here in source code, headers or a live file. **[D]** stated in Apple documentation or release notes. **[R]** reported by other people. **[I]** my inference.
No iPhone was available. Everything marked [R] or [I] must be confirmed once on the real phone (test list at the end).

## 1. Short answer

1. A video recorded through `capture` (or through the menu's "Take Video") is about **480x360, 4:3, 30 fps, H.264, about 0.9 Mbit/s**. A page cannot raise it. Never make it the main path.
2. The same camera sheet gives **good photos** (JPEG, quality 0.8, no EXIF), but **one photo per opening**. `multiple` does nothing for the camera on any iOS version.
3. Inside the Claude app the best source is: record in the Camera app, then pick from the photo library. The page receives **H.264, SDR, original resolution (4K stays 4K), about 30 fps at most for 4K**, after a wait of a few seconds during which the photo sheet shows nothing.
4. "Choose File" (after "Save to Files"), or the photo sheet's Options > Format > Current, delivers the **original** (HEVC, HDR, full frame rate). The code must accept both kinds.
5. `https://claude.ai/artifact/<id>` and `/public/artifacts/<id>` open the Claude app. **`https://claude.ai/artifact/<id>#no_universal_links`** is excluded by claude.ai's own rules and should open in Safari, where `getUserMedia` works.

## 2. Table: route -> what arrives

| Route | Resolution | Codec / colour | fps | EXIF | How many | Wait |
|---|---|---|---|---|---|---|
| `accept=video/* capture` or menu "Take Video" | 480x360 / 360x480 [R] | H.264 + AAC in .mov, ~0.9 Mbit/s [R] | 30 [R] | none | 1 | none |
| `accept=image/* capture` or menu "Take Photo" | full still, probably 12 MP = 4032x3024 [I] | JPEG q 0.8, name `image.jpg` [V] | - | **lost** [V] | **1 per opening** [V][R] | <1 s |
| Photo Library, video | kept up to 4K [R] | H.264, HDR removed [R] | 4K 54 -> 27 [R]; 1080p60 unknown | - | many with `multiple` | ~0.4-2x clip length [R] |
| Photo Library, photo | kept (unless the person picks a smaller size) | JPEG (HEIC converted) [V][R] | - | kept, GPS removed [R] | many with `multiple` | short |
| Photo Library, Live Photo | still only [V][R] | JPEG | - | as photo | - | short |
| Photo Library, slow motion | kept | effect baked in | 30 [R] | - | - | ~1x clip length [R] |
| Photo Library + Options > Format > Current (iOS 17+) | original | original HEVC/HDR/HEIC [R] | original | GPS removed | many | near zero [R] |
| "Choose File" (Files app) | original bytes [V][R] | original | original | all | many with `multiple` | copy only |

## 3. Question 1: video recorded through the input

**WebKit code [V]** (`WKFileUploadPanel.mm`, read in 16 release branches from 612 to 7625, and main; the same in all of them). `_showCamera` creates a `UIImagePickerController`, sets media types, `allowsEditing = NO`, `_setAllowsMultipleSelection`, `_setRequiresPickingConfirmation:YES`, `_setShowsFileSizePicker:YES`, and the camera side. It never sets `videoQuality`, `videoExportPreset` or anything else about quality. The recorded file is passed on untouched.
Branch to iOS mapping (from version numbers, [I]): 7616-7617 = iOS 17.0-17.3, 7618 = 17.4-17.6, 7619 = 18.0-18.1, 7620 = 18.2-18.3, 7621 = 18.4-18.6, 7622 = 26.0-26.1, 7623 = 26.2-26.3, 7624 = 26.4+, 7625 = 27.x.

**Apple [D]**: `videoQuality` "The default value is typeMedium. To capture or transcode a movie using a video quality other than the default value, you must set the quality explicitly." `typeMedium`: "Recorded files can usually be transferred using Wi-Fi." No pixel size is documented.

**Measured or reported sizes [R]**

| Source | Device / time | Result |
|---|---|---|
| addpipe.com docs (mobile recording client, audio and video quality) | not dated | 480x360 or 360x480, 30 fps, H.264, AAC 48 kHz |
| blog.addpipe.com, HTML Media Capture quality | iOS 9.3.3 | 480x360 for every Camera setting except 1080p60 (then 1080p60) |
| blog.addpipe.com, typical bitrates | many uploads | average 894 kbit/s at 480x360 |
| Apple forum 30280, 31655 | iPhone 6s, 6s Plus | "locked at 480*360"; 360x480 |
| Apple forum 656965 | iPhone XR, 2020, reply 2021 | "always in 360x480"; none of the 6 camera settings changes it |
| Apple forum 673109 | 2021 | "doesn't exceed 640 x 480 at 4:3" |
| uploadcare-widget issue 422 | 2017 | 480x360; the 1080p60 setting did **not** help |
| rewind-app PR 415 | Oct 2026 | "iOS records web-page video at its medium preset (about 480p), and Safari gives a page no way to raise it"; moved to getUserMedia 1080p |
| vitrine PR 12 | Nov 2026 | the browser's film button "enregistre en basse qualité sur iPhone sans réglage possible" |
| snappet-mobile PR 382 (native app, same default) | Oct 2026 | never set videoQuality -> `.typeMedium` (~480x360), blurry; own camera then saved 1920x1080 |

**Conflict:** Addpipe says the Camera setting 1080p60 lifts the limit; uploadcare and forum 656965 say it does not. Safest: assume it does not.
**Gap:** nobody published a measured pixel size for iOS 17, 18, 26 or 27. The 2026 reports only say "poor / about 480p".

**Size choice on the confirm screen:** none expected [I]. The private `_showsFileSizePicker` flag exists, but in iOS 17 runtime headers the size toolbar (`PUPhotoPickerFileSizeToolbarProvider`: Actual / Large / Medium / Small) belongs to the photo **grid**, and the camera view controller has no such member [V, headers only]. No report mentions a size choice after recording or taking a photo. WebKit PR 84500 (Dec 2026) lists "capture confirmation, file size choice, downscaling" together as picker options without saying where they appear.

## 4. Question 2: several photos in one camera session

No, on no iOS version.
- The panel does pass `_setAllowsMultipleSelection:_allowMultipleFiles`, but the same file says "The multiple selection delegate will not be called when we used the camera in the UIImagePicker" and takes the single-photo path [V, every branch].
- Apple forum 826732 (May 2026, iOS 26.4, simulator and iPad): only one captured photo at a time, also with `multiple`; every new capture replaces the last one [R].
- Working pattern: one single-shot camera input; the page keeps its own array and appends in `change`.

## 5. Question 3: photos from the camera sheet

- WebKit takes the `UIImage` and writes `UIImageJPEGRepresentation(image, 0.8)` as `image.jpg`; a comment asks "Should EXIF data be maintained?" [V]. So no camera EXIF, no time, no GPS, no lens data. WebKit bug 207088 reports the loss.
- Pixel size: not found. An app gets 12 MP unless it raises `maxPhotoDimensions` [R, forum 811832], so expect 4032x3024, not 24 or 48 MP [I].
- One frame per opening, no burst, with a "Retake / Use Photo" step [V flag, I behaviour].

## 6. Question 4: picks from the photo library

**Which mode [V].** WebKit always asks PHPicker for `Compatible`. The code path that could ask for originals depends on the internal preference `PhotoPickerPrefersOriginalImageFormat`, default **false** in 7618-7625 and main; older branches hard-code `Compatible`. In that mode PHPicker converts, WebKit does not. Release notes "Fixed image uploading to not transcode images when accept="image/*"" (Safari 26.4) and "HEIC images were incorrectly converted to JPEG" (Safari 27) concern code inside `#if PLATFORM(MAC)`; they do not change iPhone picks [V].

**Video numbers [R].**
- iPhone 13, 2160x3840, 54 fps, HEVC Dolby Vision, 27.3 MB -> page got H.264, 4K, 27 fps, 6.3 MB, no HDR (oneagencywebsia-cloud/upscale PR 29). At Apple's usual ~400-440 MB/min that clip was ~4 s, so the copy is only ~12-14 Mbit/s [I]: soft in fine texture at 4K, fine after scaling to 1440 px or less.
- 10-minute 4K HDR clip: 4 to 22 minutes (Xxselo36/video-editor-app PR 71). 12 short videos: 92 s, near-instant after Options > Format > Current (buyyani2807/tripedit PR 124). For a 2-4 s sweep expect about 1-9 s [I].
- Each pick exports again: same size, different bytes (PR 69). Do not use a hash to recognise a file.

**Does the accept list matter? Reports conflict.** WebKit's code uses it only for the picker's filter, not for the mode [V]. upscale PR 29/30: an explicit list did **not** stop the conversion on a real iPhone. video-editor-app PR 58: same wait for every variant; PR 71 by the same author later: the list `video/quicktime,video/mp4,video/hevc,.mov,.mp4,.m4v,.hevc` "hands over normal videos as-is". Safest: use `video/*`, accept whatever arrives.

**Options sheet.** iOS 17+: Options > Format: Automatic (default) / Current / Most Compatible, and Location on/off (forum 743037, tripedit PR 132). iOS 13+: "Choose Image Size" Actual / Large / Medium / Small for photos (MacRumors). Whether iOS remembers "Current" is unknown.

**Photos.** HEIC arrives as JPEG by default. HEIC can still arrive through Options or Files. Do not list `image/heic` in accept: Safari 17 then renamed JPEG/PNG to .heic (forum 743049). GPS is removed since iOS 16.4; other EXIF stays (WebKit bug 257534).

**Order.** WebKit keeps the order of PHPicker's results [V] and leaves `selection` at default. Apple documents the default only as "in the default order"; "in the chosen order" is promised only for `.ordered` [D]. Developers report tap order (forum 691495) and also exceptions (746546, 713350). The sheet shows no numbers. So: treat FileList order as a hint, sort by EXIF time when all photos have different times, let the geometry decide, and offer manual reorder.

**Live Photos.** The provider offers `com.apple.live-photo-bundle` and `public.jpeg`, no movie (skinny-pantopus PR 3228, iOS 27.0) [R]; WebKit looks for a movie type, then an image type [V] -> still JPEG. PhotoPrism issue 177 confirms "only the image part is uploaded". Photos app > "Save as Video" first makes the motion pickable.

**Slow motion.** Effect baked in, reads as 30 fps (forums 736545, 734412), export about as slow as real time and independent of the mode (forum 693127) [R].

**Other behaviour.** Items load one after another; one failure discards the whole selection and the page gets `cancel` [V, WebKit bug 325067]. The sheet stays open without progress; extra taps on Done start duplicate loads (same bug). iCloud originals must download first [I].

## 7. Question 5: accept with both types, no capture

`accept="image/*,video/*"` without `capture` opens a menu: Photo Library, **Take Photo or Video**, Choose File(s) [V]. Only video: "Take Video". Only images: "Take Photo". Library, camera and capture use the same functions, so **quality is identical to `capture`** [V]. There is no way to jump straight to the photo library: the menu always appears.

## 8. Question 6: links

**claude.ai's live association file [V]** (fetched 2026-12-25, rules applied with Apple's documented matching, script `aasa_match.py`):

| URL | Result |
|---|---|
| `/artifact/<id>` | Claude app (rule 18) |
| `/public/artifacts/<id>` | Claude app (rule 15) |
| `/code/artifact/<id>`, `/share/<id>` | Claude app |
| any of them + `#no_universal_links` | **excluded -> browser** (rule 0) |
| `/artifact/<id>?draft=1` | excluded -> browser |

Apple [D]: `exclude` "prevent the universal link from opening"; first match wins. The fragment is Apple's own example in "Supporting associated domains": "Matches any URL with a fragment that equals no_universal_links and instructs the system not to open it as a universal link." Phones refresh the file about once a week. I found no published test of it on a phone with a claude.ai link.

**Widget.** Apple [D]: a tap on a widget "activates the containing app and passes the URL" to it. A widget made by the Claude app therefore reaches the Claude app first, and the app decides. Apple also says a link to your own site that your app opens itself "won't open in your app", so if the Claude app hands the link to iOS, it lands in the browser. Whether it does so for `#no_universal_links` is **unknown: test it first, it decides the whole camera experience**.

**Ways to get into Safari**
1. Link with `#no_universal_links` (Notes, Messages, Shortcuts, maybe the widget) [V rule, I result].
2. Long press the link: both "open in app" and "open in browser" appear, and "The option you choose will set the default behavior" for that domain; repeat to change it [D, TN3155].
3. Paste the URL in Safari's address bar: never opens the app [D]; people report it works for artifacts (claude-code issues 78792, 100554). The Claude app has no setting for this (100554, closed as not planned).
4. `x-safari-https://claude.ai/...`: undocumented. Reported working on iOS 15, 17, 18 and 26.6, not on 16 (toolbelt PR 386); one user says iOS 26 opens the default browser instead of Safari. Useful in Shortcuts "Open URLs"; many in-app browsers block it.
5. Shortcuts "Open URLs" with a plain claude.ai link counts as a normal open and goes to the Claude app [I from D]; use 1 or 4 there.
6. Home Screen icon made in Safari: iOS 26+ opens any site as a web app (Safari 26 notes) and iOS 17.2+ copies the cookies (Safari 17.2 notes) [D]. One user shows it working for an artifact (TikTok, techwithtam); another landed on a login page and then in the Claude app (note.com, katodakatoo) [R]. Make the artifact public or sign in first.

**Extra idea [R]:** the Shortcuts action "Take Video" has Quality Low / Medium / High and "Start Recording: Immediately" (matthewcassinelli.com). A shortcut "Take Video (High) -> Save to Photos -> Open URL" avoids the medium preset. Its pixel size is not known.

## 9. Page-side rules read from WebKit

- `input.click()` must run **directly inside the tap handler**. In 7618-7625 it needs the live gesture token [V], so after real asynchronous work (worker message, IndexedDB, MessageChannel) the click is dropped without any error; only a short `setTimeout` still carries the gesture. Main accepts transient activation since Nov 2026 (commit 0caf3ab) [D].
- Set `input.value = ''` before opening. If path and file id are unchanged, WebKit fires `cancel`, not `change` [V].
- Listen for `cancel` (closed, failed, or gave up). Before iOS 26.2 the page got no blur/focus around the photo or camera sheet (commit 9b6f2b4, Safari 26.2 notes) [D], so do not detect the sheet that way.
- Picked files live in temporary folders that go away with the web view [V]. Copy the bytes (or the chosen frames) at once if the photo must be editable later.
- Save the session before opening the camera: iOS can kill the page under memory pressure (rdar 20172315) [R].
- Canvas limit on iPhone: 4096x4096 = 16.8 MP up to iOS 17, 8192x8192 = 67 MP from iOS 18 [V]. A 24 MP photo does not fit a full-size canvas on iOS 17: decode with a target size.
- With `multiple`, even one photo needs an extra "Add" tap [R].

## 10. Safest design

1. Decide by environment. Live viewfinder works -> use it. No getUserMedia (Claude app) -> primary button "從照片挑選影片" (`accept="video/*"`, no capture), with one line above it: record 2-4 s in the Camera app first, 4K 30 fps, HDR off.
2. Second button "拍 3-4 張照片": `accept="image/*" capture="environment"`, one shot per opening, own array, thumbnails, "再拍一張". Best per-frame quality inside the Claude app, still subjects only.
3. Third: "選 2-12 張照片" (`accept="image/*" multiple`).
4. Never offer recording through `capture` as a normal choice. If a clip with short side <= 480 arrives, keep working but say the picture will be small and how to do better.
5. After opening a video pick show "iPhone 正在轉檔，照片視窗會停幾秒，請等一下，不要重按" and set no timeout shorter than a minute.
6. Decode H.264 and HEVC, SDR and HDR, any rotation, any frame rate, uneven frame times; pick viewpoints by measured camera movement, not by time (slow motion is uneven).
7. Put a small diagnostics panel in the app that prints `describe(info)` from `filecheck.js` and the seconds waited. It settles the open points in one visit.

## 11. Test list for the real iPhone (5 minutes)

1. Record 3 s through `capture`: expect 480x360. 2. Take one photo through `capture`: note pixels. 3. Pick a 4K HDR clip: codec, fps, MB, seconds. 4. Same clip with the explicit accept list. 5. Same clip after Options > Format > Current. 6. Pick 4 photos, last one first: order? 7. Tap the link with `#no_universal_links` in Notes and in the widget: Safari or Claude? 8. In Safari: long press the plain link.

## 12. Files (all in ios-file-capture/)

- `filecheck.js`: header reader, no decoding, 240 lines. `checkFile(file)` -> kind, codec, upright size, rotation, fps, frames, kbit/s, HDR, EXIF make/model/time/GPS flag, likely route, warnings; `describe()`; `orderByTime()`. `filecheck.test.mjs` passes on 11 synthetic files (ffmpeg, Pillow, pillow-heif) and 1600 damaged ones. **Not tested with files from a real iPhone.**
- `aasa.json`, `aasa.headers`, `aasa_match.py`: association file and matcher.
- `branches/`, `wk/`: WebKit sources read. `hdr/`: PHPicker.h and iOS 17 runtime headers. `pages/`: Apple docs and Safari release notes.

## 13. How far to trust this

Not reachable from here: bugs.webkit.org, webkit.org, stackoverflow.com, blog.addpipe.com, x.com, christiantietze.de. Apple's forum pages ask for a human check. Those sources were read only as quotes in search results. GitHub pull requests were read through a summarising fetcher. Many of the 2026 pull requests are written with AI help and some repeat WebKit's source rather than a test; only those named with a device above count as tests.
