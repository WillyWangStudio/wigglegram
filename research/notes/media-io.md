# media-io: read the sweep clip, write MP4 and GIF

Written 2026-12-25. How sure each line is:

- **[V]** run here, in Playwright Chromium 159.0.8154.112 and WebKitGTK 2.52.6 (both, unless one is named). WebKitGTK decodes and encodes with GStreamer, not with Apple's code.
- **[S]** read in WebKit or Blink source. **[D]** Apple or other official documentation. **[R]** reported by others, not checked. **[I]** my conclusion.

**No iPhone was available.** Section 9 lists what only the phone can tell.

Code: `research/media-io/` (plain ES modules, one flat folder). Tests: `tests/suite.mjs`, section 10.

> State at 07:20 UTC: the copies in `site/js/media/` equal these files, except `clip.js`: copy it once more (07:16). The older copy lacks the last repair of the `<video>` fallback:
> a frame beyond the end that the element believes in could be handed out as `exact` although it was the neighbour, and the fallback spent up to 40 s on such frames.
> Callers do not look at `f.exact` yet; leaving out frames with `exact === false` is one line where the frames are read.

---------------------------------------------------------------------------------------------------

## 1. Decision

| Job | Choice | Why |
|---|---|---|
| Read MP4/MOV | mediabunny 1.66.8, tree-shaken to 84 KB gzip, for demuxing and for feeding `VideoDecoder` | read every test clip correctly after two repairs of ours (edit lists, HDR); its WebKit work-arounds (frame order, `blob.stream()`) are worth having |
| Clip that WebCodecs cannot decode | `<video>` element, seek frame by frame, check `mediaTime` | works, 5 to 20 times slower [V] |
| Write MP4 | own loop around `VideoEncoder`, own RGB -> I420, mediabunny only as the muxer | mediabunny's own `VideoSampleSource` waits for `dequeue` without a time limit and leaves colour to the browser |
| No usable `VideoEncoder` | `MediaRecorder`, then remuxed to a normal MP4 | real time, some frames can be missing |
| GIF | own encoder, 15 KB, in a worker | than gifenc: file 16 to 25 % smaller, visible error 27 to 39 % smaller, 4 to 10 times less flicker, about the same time |

A hand-written demuxer or muxer was not needed.

---------------------------------------------------------------------------------------------------

## 2. API that works

```js
import { openClip, ClipError } from './clip.js';
const clip = await openClip(file, { signal });      // File, Blob; MOV, MP4, fragmented MP4 from MediaRecorder
clip.width, clip.height                             // upright size
clip.frameTimes                                     // Float64Array, seconds, exact time of every visible frame, first one near 0
clip.duration, clip.codec, clip.hdr, clip.rotation, clip.colorSpace, clip.kind   // kind: 'webcodecs' | 'video'

// analysis: every frame, small, one canvas reused
for await (const f of clip.frames(0, clip.frameTimes.length, { maxSize: 480, as: 'canvas' })) analyse(f.image, f.index, f.time);
// the chosen viewpoints, large; comes in time order, f.position is the place in the list
for await (const f of clip.framesAt([4, 11, 18, 25], { maxSize: 1920 })) { keep(f.image, f.position); /* ImageBitmap */ f.close(); }
const f = await clip.frameAt(12, { maxSize: 1920 }); f.close();
clip.close();
```
`f.exact === false` happens only in the `<video>` path, when the element could not be brought to show that frame: the picture is a neighbour, leave it out.
`ClipError.code`: `not-video`, `no-track`, `codec`, `decode`, `timeout`. Abort rejects with `AbortError`; the clip can be used afterwards.

```js
import { encodeMp4, wiggleSchedule } from './mp4.js';
const s = wiggleSchedule({ views: 4, fps: 30, hold: 3, minSeconds: 3 });       // 0 0 0 1 1 1 2 2 2 3 3 3 2 2 2 1 1 1 ..., whole loops
const blob = await encodeMp4({ width: 1080, height: 1440, fps: 30, frameCount: s.length,
  frames: i => ({ rgba: glReadPixels(s[i]), flipY: true }),                    // or canvas, ImageBitmap, ImageData, VideoFrame, a promise, an async iterable
  keyOf: i => s[i],                                                            // each view is rendered and converted once
  signal, onProgress, onInfo: info => diag(info) });                           // info: path, codec, bitrate, bytes, tried[], stream (what the SPS says)

import { encodeGif } from './gif.js';
const worker = new Worker(new URL('./gif.worker.js', import.meta.url), { type: 'module' });
const gif = await encodeGif({ width: 720, height: 960, views, sequence: [0,1,2,3,2,1], delay: 100, tolerance: 16, worker, signal, onProgress });
```
`mp4.js` also runs in a module worker (except the MediaRecorder path) [V].

---------------------------------------------------------------------------------------------------

## 3. Reading clips

Test clips imitate an iPhone: 1920x1080 stored, rotation matrix -90, `moov` at the end, timescale 600, B-frames, AAC with its own edit list; variable frame rate; trimmed (an edit list hides both ends);
HEVC 8-bit with open GOPs; HEVC 10-bit HLG; PCM audio; timecode track; fragmented; 480x360; 4K. Every frame carries a binary number and four corner colours.

**Result [V]: in every clip the number of frames and all times equal ffprobe's, the order and the rotation are right.** Times on this shared 4-core machine:

| Clip | Frames | Chromium open + all at 480 px | WebKitGTK |
|---|---|---|---|
| 1080x1920 H.264 High, B-frames | 60 | 0.12 + 1.4 s | 0.28 + 1.6 s |
| variable frame rate | 47 | 0.09 + 1.0 | 0.10 + 1.6 |
| trimmed, edit list | 29 | 0.28 + 1.1 | 0.39 + 1.7 |
| fragmented / PCM / 480x360 / timecode track | 45 / 45 / 45 / 60 | all right | all right |
| 2160x3840 H.264 | 30 | 0.09 + 1.0 | 0.36 + 2.3 |
| HEVC 8-bit, open GOP | 60 | not decodable -> `codec` error | 0.07 + 2.6 |
| HEVC 10-bit HLG | 60 | not decodable -> `codec` error | 0.09 + 3.1 |

Against ffmpeg's own decode: Chromium 42.7 to 43.9 dB (luma 57.5), WebKitGTK 38.3 to 38.9 dB (its YUV -> RGB is about 2 levels too dark) [V].
Also tested: unsorted requests, leaving a loop early, abort, damaged, empty and truncated files, streaming from the Blob without copying it, eight clips one after another.

**Pitfalls**
1. **Edit lists.** mediabunny applies the start of an edit list and ignores its end. It gives the hidden lead-in frames negative times, and with those WebKitGTK's `VideoDecoder` returned wrong pictures (all 29 frames were frame 50) [V].
   Cure in `clip.js`: rename the `elst` box to `free` in memory and apply [from, to) ourselves.
2. **Ask for a point inside the frame** (25 % after its start), never for its exact start: rounding can pick the neighbour.
3. **Draw with `sample.draw(ctx, 0, 0, w, h)`**: it applies the rotation. `new VideoFrame(video)` and raw decoder frames are not rotated.
4. `canDecode()` can say yes for something that then fails: `openClip` decodes frame 0 before it returns (8 s limit).
5. Copy the file into memory at once (up to 160 MB here): a File from iOS can become unreadable later [R].
6. Close every decoded frame before asking for the next: decoders own only a few buffers. `clip.js` never holds more than one.

**`<video>` fallback** [V]. Chromium: every frame right in all six clips tried. WebKitGTK: right for `small.mp4` and `pcm.mov`; its GStreamer element cannot do the others: a MOV with `moov` at the end does
not load from a `blob:` URL, a fragmented file is taken for 1.0 s long (15 of 45 frames unreachable), two frames at an open-GOP border of the HEVC clip never appear. Every wrong picture was flagged `exact: false`. Rules it follows:
- Wait for `loadedmetadata` only. iOS loads no picture before `play()` or a seek, and refuses `play()` without a tap in Low Power Mode [S, from `ios-live-camera.md`]. Imitated by refusing every `play()`: still right [V].
- `seeked` can come before the new picture is there (black frames in WebKitGTK [V]). `requestVideoFrameCallback` must report a `mediaTime` inside the frame; otherwise seek again, then use a new element. Imitated with callbacks that stop for good: still right [V].
- In WebKitGTK `mediaTime` merely repeats the seek target, in Chromium it is the frame's own time [V]. It proves less than it seems, so the element's own `duration` is checked too.

---------------------------------------------------------------------------------------------------

## 4. HDR clips (10-bit HLG; what newer iPhones record unless it is switched off)

What a canvas shows of an HLG frame depends on the browser:

| Browser | Label of the decoded frame | Picture on a canvas |
|---|---|---|
| iPhone, H.264 and HEVC | always "BT.709, sRGB", whatever the file says: `overrideColorSpaceAttachments` in `RTCVideoDecoderH264/H265.mm`, checked in 26.6 and 27.3 [S] | raw HLG values with the wrong matrix, flat and pale [I] |
| WebKitGTK | right | raw HLG values [V] |
| Chromium | right | converted, but too dark: 75 % HLG becomes 187 instead of white [V] |

`hdr.js` therefore looks at the **label of the first decoded frame**. Wrong label: undo the matrix, then our own HLG/PQ curve. Right label: draw a synthetic grey ramp, see what this browser does, correct the rest.

Colour difference to the SDR version of the same picture, CIEDE2000 mean [V]: 3.9 to 4.9 in all six cases (Chromium AV1 and H.264, WebKitGTK HEVC and H.264, and the iPhone's wrong labels imitated in both), white at 241 to 245.
The first version, which trusted the file's label, gave 12.2 and a much too bright picture in the imitation.

Usually none of this is needed: a pick from the photo library arrives as SDR H.264 (`ios-file-capture.md`). HLG arrives through "Choose File" or Options > Current.

---------------------------------------------------------------------------------------------------

## 5. Writing the MP4

### What comes out [V]
`ftyp, moov, mdat` (moov first), one track, `avc1`, yuv420p, even size, no B-frames, no `ctts`, no edit list, one `stts` run (constant frame rate), exact duration, key frame every second, BT.709 matrix and primaries in `colr` and in the stream.
`tests/mp4check.py FILE FPS` checks all of it. PASS for 1 frame, 2 frames, 24/30/60 fps, 64x64 to 2160x2880, from a window and from a worker.
90 frames 1080x1440 (4 views): 1.1 s Chromium, 1.0 s WebKitGTK. Only 4 frames are rendered because of `keyOf`.

Photos and Instagram: H.264 High/Main/Baseline in MP4, 4:2:0, 30 fps, at least 3 s, moov first, closed GOP, up to 25 Mbit/s [R: Ayrshare's copy of Instagram's rules]. Meta's own pages could not be opened here. Not tried on a phone.

### Order of attempts
WebKit: Constrained Baseline, High, Main. Others: High, Main, Constrained Baseline. For each the lowest level that fits size, frame rate and bit rate, then >= 4.2, then 5.2; then all of it again with `latencyMode: 'realtime'`; then MediaRecorder.
Reason for WebKit's order: Main and High could return **no frame at all** and `flush()` never ended; fixed in WebKit in September 2026 (bug 324827, PR 74602 [S]) and in Safari 27.2 [D, from `ios-live-camera.md`]. Seen on Macs and in a simulator [R: mediabunny issues 541, 587]; whether real iPhones had it is not known.
`isConfigSupported` does not reveal it, so `mp4.js` counts silent 50 ms ticks and gives up after 4 s; after a stall it skips the other levels of that profile. Imitated: one stalled profile 2 s (limit set to 1.5 s), all six stalled -> MediaRecorder [V].

### Range: the trap on iOS up to 26
`new VideoFrame(i420, { colorSpace: { fullRange: false } })` goes into a **full-range** buffer up to iOS 26.6, the flag is ignored (`createPixelBufferFromI420Buffer`: fixed `420YpCbCr8BiPlanarFullRange` in 26.6, chosen by the flag in 27.3 [S]).
Imitated in both engines [V]: limited-range data then plays with black 16 and white 235. `mp4.js` draws a small frame with Y = 235 and looks whether it is white; if not, it converts to full range and says so. Colours of the finished file, decoded by ffmpeg: **worst error 1 level** in the normal and in the imitated case.
The range in `colr` is copied from the stream's own SPS (`avcColour()`), because WebKit's `decoderConfig.colorSpace` is a constant.

### Transfer tag: sRGB (1-13-1), not BT.709 (1-1-1)
Canvas pixels are sRGB. Apple plays the BT.709 tag with gamma of about 1.96 [D: ASWF Encoding Guidelines, macOS tests of 2022; Apple forum 113337]. By calculation mid-tones come out up to 11 levels lighter than in the preview (96 -> 107, 128 -> 139) [I].
The guidelines recommend 1-13-1 for the web: right in Chrome, Firefox and Safari on macOS and in Chrome on Windows. An iPhone screen recording is reported with the same tag [R: Adobe forum]. Chromium shows both tags alike [V].
One player gets it wrong: **WebKitGTK's `<video>` decodes 1-13-1 with the BT.601 matrix**, saturated colours are off by up to 15 levels, greys are right [V]. So do not compare exported colours in WebKitGTK's `<video>`; WebCodecs there is right. `transfer: 'bt709'` switches back.

### Why own I420 instead of `new VideoFrame(canvas)`
The browser then chooses matrix, range and tag: Chromium wrote full range with sRGB, WebKitGTK SMPTE 170M; read as normal BT.709 video that is up to 4.0 and 9.6 dE00 off. Own conversion: 0.33 and 0.16 mean, 15 to 19 ms per 1080x1440 frame, at most 0.5 level from the exact formula, both ranges [V].

### Bit rate
Every view carries new grain, so a wiggle needs much more than ordinary video. Grainy 1080x1440, PSNR / SSIM [V]:

| Mbit/s | Chromium (High) | WebKitGTK (Baseline) | 3 s file |
|---|---|---|---|
| 10 | 31.1 / 0.874 | 29.8 / 0.852 | 3.7 MB |
| 16 | 33.0 / 0.929 | 31.7 / 0.912 | 6.0 |
| 20 | 33.9 / 0.942 | 32.7 / 0.933 | 7.4 |
| 25 | 34.9 / 0.959 | 33.7 / 0.949 | 9.4 |
| 40 | 36.9 / 0.981 | 35.6 / 0.973 | 15 |

Baseline costs little here: x264 at 20 Mbit/s gave 34.5 / 0.959 in Baseline and 34.8 / 0.965 in High [V]. `suggestBitrate()` at 30 fps: 9 Mbit/s for 720x960, 20 for 1080x1440, 25 for 1080x1920; WebKit 20 % more; never above 25 up to 1080x1920.

### Robustness, tested in both engines [V]
Every VideoFrame made is closed, in every case. Ordered, async iterable, ImageBitmaps closed, upside-down GL pixels, odd sizes (361x479 -> 362x480), unsupported codec first, encoder dies half way (one more try), abort within 0.6 s, abort before start,
error in the caller's render function comes through unchanged, MediaRecorder path (Chromium 60 of 60 frames, WebKitGTK 45 to 60 of 60).

### Pitfalls
1. Back-pressure: `encodeQueueSize` alone is not enough, older WebKit always said 0 [S]. Second limit: at most 12 frames in flight, given up when the queue is empty and nothing arrives (look-ahead).
2. Count ticks, not clock time, for the stall: a suspended page must not look like a dead encoder.
3. Ask for key frames yourself; Apple's default is one in 7200 frames [S].
4. An iterable cannot be rewound: its first frames are kept until an encoder has returned something.
5. WebKitGTK's MediaRecorder writes its last fragment header twice, the first one with wrong offsets: of two packets with the same time take the later [V].
6. `output.addVideoTrack(source, { frameRate })` snaps times to the frame grid; without it rounding gives several `stts` runs.
7. In full range pure blue and red give 255.5 in chroma: rounding up wraps to 0. `rgbaToI420` rounds one short of a half.

---------------------------------------------------------------------------------------------------

## 6. GIF

### Method (`gif.js`)
One palette for the whole loop: histogram on a 6-6-6 grid, Wu's variance split and 5 rounds of k-means, both in Oklab, weights to the power 0.6. Then one pass that does Floyd-Steinberg at 75 % **and** LZW together:
a pixel may take any colour the LZW dictionary offers next if it lies within `tolerance` of the wanted colour, and the difference goes to its neighbours. Each view is compressed once, however often the sequence shows it.

### Measured: 8 frames 720x960, grainy film look [V]
dE = CIEDE2000 against the source; "blurred" = after a 1 px blur, about what the eye sees at arm's length; flicker = error that changes from frame to frame (low frequencies).

| Scene | Encoder | KB | PSNR | SSIM | dE | dE blurred | flicker |
|---|---|---|---|---|---|---|---|
| aloe | gifenc, one palette | 4736 | 34.0 | 0.969 | 2.85 | 1.17 | 0.437 |
| | gifenc, palette per frame | 4729 | 34.0 | 0.969 | 2.84 | 1.14 | 0.416 |
| | **ours, tolerance 16** | **3567** | 31.6 | 0.951 | 3.24 | **0.77** | **0.058** |
| | ours, 0 / 24 | 5168 / 2850 | 34.0 / 29.1 | 0.979 / 0.899 | 2.45 / 4.07 | 0.55 / 1.02 | 0.040 / 0.089 |
| face | gifenc / ours 16 | 2964 / 2488 | 34.5 / 32.4 | 0.946 / 0.907 | 2.91 / 3.23 | 1.51 / 1.09 | 0.580 / 0.145 |
| fruit | gifenc / ours 16 | 3348 / 2786 | 33.2 / 30.4 | 0.925 / 0.901 | 3.13 / 3.33 | 1.45 / 1.06 | 0.653 / 0.148 |
| clean, no grain | gifenc / ours 16 | 3635 / 2846 | 34.8 / 32.3 | 0.966 / 0.933 | 2.48 / 2.83 | 1.34 / 0.82 | 0.588 / 0.060 |

PSNR and SSIM per pixel are **worse** than gifenc's: dithering and tolerance add fine noise. Seen side by side gifenc shows greenish blotches on skin, tinted walls and crushed shadows; ours at 16 is hard to tell from the source, 24 is slightly noisier.

**Choices that were compared on "aloe" (KB, dE blurred, flicker)** [V]
- Palette, no dithering: gifenc 4736, 1.17, 0.437; median cut 5160, 1.23, 0.153; Wu 5053, 1.01, 0.149; Wu + k-means in RGB 5038, 1.03, 0.147; Wu + k-means in Oklab 5053, 0.95, 0.121; **the same with weights to the power 0.6: 4933, 0.84, 0.126**; one palette per frame 4967, 0.86, 0.144 (no gain here; on the clean scene its flicker is 0.228 against 0.080, and it needs four times the palette time).
- Dithering: ordered blue noise 5079 to 5398, 0.86 to 0.91; Floyd-Steinberg 50 / **75** / 100 %: 0.64 / **0.55** / 0.57 at 5090 / 5172 / 5212. Blue noise changes little with 256 good colours and costs more bytes; error diffusion also flickers least (0.041).
- Lossy LZW as a separate step after dithering: 3610 KB, 0.99. In one pass with it: 3565 KB, **0.77**.
- Keeping the full dictionary instead of clearing it: only 2 to 3.4 % smaller, not used.

**Size** for 4 views as a ping-pong of 6 frames, tolerance 16, aloe / face / fruit in KB: 360x480 683 / 477 / 522; 480x640 1160 / 808 / 887; 540x720 1436 / 1001 / 1108; 720x960 2678 / 1869 / 2095.

**Speed** (shared machine): 8 frames 720x960 0.7 to 1.2 s, gifenc 0.6 to 1.1 s; 4 views 0.3 to 0.5 s; worker about the same. Longest block on the main thread without the worker 127 to 232 ms. Output is byte-identical in both engines and in the worker [V].
36 odd cases (1x1, 1500x3, one colour, pure noise, ...) decode identically in Pillow and ffmpeg [V].

### Timing
- Unit is 1/100 s. Browsers turn 0 and 1 into 10 (WebKit `ImageDecoderCG.cpp`: under 11 ms -> 100 ms; Blink the same) [S]. `centiseconds()` never goes below 2 and rounds the running total: 12 fps gives 8 9 8 8 9 8.
- **Use at least 100 ms per view.** Apple's ImageIO has two values: `kCGImagePropertyGIFDelayTime`, "clamped to a minimum of 100 milliseconds", and an unclamped one [D]. An app that reads the first plays anything faster at 10 pictures a second. Which one Photos reads is not documented.
- NETSCAPE2.0 with count 0 = for ever; `loop: null` leaves the block out = once.
- Photos keeps a GIF moving if it gets the original bytes with type `image/gif` [R: Apple discussions 252668599], not when it goes through a `UIImage`.

---------------------------------------------------------------------------------------------------

## 7. Bundle

| File | Bytes | gzip |
|---|---|---|
| `mediabunny-lite.min.js` | 313,733 | 84,322 |
| full `mediabunny.min.mjs` | 767,157 | 199,063 |
| without `VideoSampleSink` (own decoder loop) | 256,747 | 69,664 |

`build-mediabunny-lite.sh` rebuilds it: esbuild with `--alias:mediabunny=<package>/dist/modules/src/index.js --external:node:fs/promises --target=es2022,safari16.4 --legal-comments=eof`. The alias to the single modules is what lets esbuild drop the rest.
MPL-2.0: keep the licence comment and the source link that are in the file; unmodified use needs nothing more [I, not legal advice].

---------------------------------------------------------------------------------------------------

## 8. What the iPhone hands over
See `ios-file-capture.md`. For this part it means: a clip recorded through `<input capture>` is about 480x360 and useless for a good wigglegram; library picks arrive as H.264 SDR in full size; "Choose File" gives the original HEVC, HDR, 60 fps. `openClip` takes all of them.

---------------------------------------------------------------------------------------------------

## 9. Only the phone can tell
1. Export a colour chart with `encodeMp4`, show `onInfo`: `codec`, `tried` (should be empty), `stream.fullRange` (true up to iOS 26, false from 27), time. Then compare it in Photos with the preview.
2. Save an MP4 to Photos, share it to Instagram and LINE.
3. Open one HLG clip through "Choose File": `clip.kind`, `clip.hdr`, is white white?
4. Save a GIF to Photos: does it move, and at what speed with 100 and with 60 ms?
5. Times for 1080x1440 and 1080x1920.

`$R/code/diag.html` of the live-camera research asks several of these with two taps.

---------------------------------------------------------------------------------------------------

## 10. Tests
```
cd research/media-io/tests
node suite.mjs chromium|webkit  clips | fallback | edge | encode | sizes | range | gif | worker | hdr   [clip names]
MODE=?noplay | ?silent  node suite.mjs webkit fallback small.mp4      # imitated iPhone trouble
python3 -I mp4check.py FILE [FPS]
```
All parts pass in both engines (last run after the last change). Each stays under a minute. Clips are made by `make-clips/mkclips.sh`; they lie in the scratch folder and are not in the project. `gif-lab/` holds the comparison code for section 6.

---------------------------------------------------------------------------------------------------

## 11. Sources
- mediabunny 1.66.8 and gifenc 1.0.3 from npm. gifenc trap: `quantize` and `applyPalette` read `rgba.buffer` from its start and ignore `byteOffset`; a `subarray` gives garbage [V].
- WebKit: `RTCVideoDecoderH264/H265.mm`, `WebKitUtilities.mm`, `VideoFrameCV.mm`, `CVUtilities.mm`, `RTCVideoEncoderH264.mm`, `ImageDecoderCG.cpp`, `WKFileUploadPanel.mm` (raw.githubusercontent.com/WebKit/WebKit). https://github.com/WebKit/WebKit/pull/74602
- Blink: `deferred_image_decoder.cc`.
- https://github.com/Vanilagy/mediabunny/issues/541 and /587. Remotion's list of WebCodecs bugs: raw.githubusercontent.com/remotion-dev/remotion/main/packages/docs/docs/mediabunny/webcodecs-bugs.mdx
- Colour tags: raw.githubusercontent.com/AcademySoftwareFoundation/EncodingGuidelines/main/WebColorPreservation.md
- Apple: developer.apple.com/documentation/imageio/kcgimagepropertygifdelaytime and /kcgimagepropertygifunclampeddelaytime.
- Search results only, pages not opened: Apple forum 113337 (answered "too many requests"), Adobe forum 1398615, discussions.apple.com 252668599, ayrshare.com media guidelines.

Hosts this session may not open; to check the Instagram rules at the source, allow `developers.facebook.com` and `help.instagram.com` (also refused: `community.adobe.com`, `www.remotion.dev`).
