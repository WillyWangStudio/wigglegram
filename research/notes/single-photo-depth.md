# One ordinary photo -> wigglegram, inside the page, static files only

Date 2026-12-25. Tags: **[V]** run or downloaded and checked here. **[D]** written in the maker's documentation or licence file. **[R]** reported by other people. **[I]** my inference.
No iPhone was available: every iPhone time below is [I].

## 0. What the site runs now (same day, evening)

Sections 1 to 10 are the first study. `engine/` is its engine, kept for comparison. The site has a faster one with the same numbers and the same result: `kernel/` (`dav2s.c` the network,
`paint.c` the painter, `build.sh`, `names.sh` for the profiler; clang 18 + lld, a rebuild gives the same bytes). Measured on 4 slow shared cores without a graphics card, never on an iPhone [V].

| | before | now |
|---|---|---|
| depth of one photo, WebKitGTK, fresh code, median of 6 | 4.6 s | 2.9 s |
| the same in Chromium | 3.8 s | 1.8 s |
| four views after the depth, WebKitGTK / Chromium | 1.66 s / 1.28 s | 0.17 s / 0.15 s |
| a stored photo opened again, time to four views, 17 photos | 1.3 to 2.5 s | 0.24 to 0.43 s |
| peak of the page process, WebKitGTK, photo of 1536 x 2048 | 450 MB | 362 to 395 MB |

- **Two workers, half of the network each**, without shared memory (claude.ai sends no isolation headers): 3 + 3 attention heads, 768 + 768 hidden columns, the head cut into an upper and a lower
  part of the picture. After each of 25 steps they swap their sums through transferred buffers. Each half holds only its own numbers. One worker does it alone where there are no nested workers, or
  when the second one is silent or dies. If one half waited more than half of the time, the next photo uses one worker.
- **The 3x3 convolutions** of the head are done with Winograd F(4x4, 3x3). Largest difference to the first kernel: 5e-5 of the range; depth maps differ by at most 6 of 65535 levels.
- **The painter** is WebAssembly too. It gets the photo while the network gets ready, makes the network's input, computes the layers as soon as the depth is there and paints two views at a time.
- **Input size.** Side 392 instead of 448 needs 68 % of the time and has 18 % more error (2.26 % against 1.92 %, measured against side 616 on 17 photos); 364: 60 % and 50 % more. 448 stays: the
  picture matters more than half a second. It is one constant, `AREA` in site/js/depth/single.js.
- **Memory.** The network's workers live only while they work; the painter holds about 100 MB for a photo of 1536 x 2048 and goes after 90 s, or when the shutter is pressed.
- **The numbers** (25 MB) come in four parts from the storage of the artifact, see `../depth-parts.py` and "Fast" in ARCHITECTURE.md.

## 1. Answer

Yes. Ship it as the second-class "one photo" mode.

- **Model:** Depth Anything V2 Small (Apache-2.0), 8-bit weights, **one 23.95 MiB file**, output practically identical to the float network [V].
- **Runtime:** a 57-60 KB WASM file written for this one network. It replaces onnxruntime-web (14.8 MB of WASM), needs no threads, no isolation, no WebGPU, starts at once, and uses half the memory (63 MB against 128 MB with onnxruntime's 8-bit model at the same input; 87 MB at the default input size) [V]. Runs correctly in Chromium 159 and WebKitGTK 2.52.6 [V].
- **View synthesis:** plain JS, two layers with filled background and soft outlines, no rubber sheet. 4 of 4 sample photos look like a real wigglegram at phone size with 3.5 % parallax [V, looked at].
- **Time on iPhone 13-17:** about **2-5 s** from photo to wiggle, with a progress bar, after the 24 MiB have been loaded once [I]. Measured here on a busy 2.8 GHz Xeon, one thread: depth 5.5-7.7 s in Chromium, 11-16 s in WebKitGTK, plus 2-6 s for layers and 8 views, depending on what else the machine did [V].
- It stays second class: hidden background is invented, depth is guessed, wispy hair, lace, glass and fences can show small defects. A real sweep or 2-12 photos is always better.

Everything is ready to copy: `research/single-photo-depth/engine/` (section 7).

## 2. Weights that can be downloaded here and shipped

| Model | URL | Bytes | sha256 | Licence |
|---|---|---|---|---|
| **Depth Anything V2 Small**, float ONNX (used) | https://storage.googleapis.com/ailia-models/depth_anything_v2/depth_anything_v2_depth_anything_v2_vits.onnx | 99,092,268 | 46c4e8eeda3a27f34701831b6a2ec7753d7b38779b215acb5633424703deed8f | Apache-2.0 [D] |
| Depth Anything 3 Small | https://storage.googleapis.com/ailia-models/depth_anything_v3/depth_anything_v3_da3_vits.onnx | 100,760,653 | c133eb1717ae507b51623544f0d81c0312d056d3d1856bcf2ab2bee54ddbf8de | Apache-2.0 [D] |
| MiDaS v2.1 small | https://storage.googleapis.com/ailia-models/midas/midas_v2.1_small.onnx | 66,289,731 | 4758aa8ed983928b188bf750f4c8618b158954f842d71792e96307e230332346 | MIT [D] |
| FastDepth 224 | https://storage.googleapis.com/ailia-models/fast-depth/fast-depth.onnx | 5,537,147 | 9bb52cc5c8f784550c6a7dd55c0afe6b558e4fe65dbb2c14967c9e04ac7682f3 | MIT [D] |
| DA V2 Small, 4-bit + fp16 (inside npm `img-auto-parallax` 0.3.3) | https://registry.npmjs.org/img-auto-parallax/-/img-auto-parallax-0.3.3.tgz -> `models/depth-anything-v2-small-q4f16.onnx` | 19,126,267 | eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e | Apache-2.0 [D] |
| FastDepth 320x256 (same npm package) | `models/fastdepth-320x256.onnx` | 5,420,454 | dfc532a08f0ee34283d890d845e3824973f17240ad1d7eb617d9959ec8dc23c9 | MIT [D] |

Header check only, not downloaded: Depth Anything v1 small `…/ailia-models/depth_anything/depth_anything_vits14.onnx` (98,980,644 B); Video-Depth-Anything small `…/ailia-models/video_depth_anything/video_depth_anything_vits.onnx` (116,780,234 B, licence not checked); Hailo's DA V2 Small fixed at 224x224 (`hailo-model-zoo.s3.eu-west-2.amazonaws.com/DepthEstimation/Depth_Anything/v2/vits/pretrained/2025-07-09/depth_anything_v2_vits_224X224_sim_hf.zip`, 90,240,331 B).
Not available from here: the TF Hub buckets (MiDaS lite, TF.js ar-portrait-depth) answer 403. No PyPI package with depth weights inside was found.

**Licence trap [D]:** in Depth Anything V2 only *Small* is Apache-2.0; Base, Large and Giant are CC-BY-NC-4.0. Shipping needs the licence text next to the weights (`engine/LICENSE-depth-anything-v2.txt`) and a note that the weights were changed (converted to 8 bit). The backbone (DINOv2) is Apache-2.0 too. The ONNX file is a conversion by the ailia-models project; it could not be compared with the original on Hugging Face (blocked here); its output looks as it should (sharp, detailed depth).

**Choice [V]:** on 12 photos DA V2 Small has clearly the best outlines; DA3 Small is softer; MiDaS small is blobby; FastDepth is only good for a coarse gradient. On 21 random Open Images photos (people, groups, pets, food, streets) the depth order was plausible every time.

## 3. 8-bit weights against float [V]

12 real photos, input side 392 (square root of the pixel count), error in % of the depth range, "edge" = correlation of the depth gradients (1.000 = same outlines).

| Variant | MiB | mean error | edge corr. | worst photo |
|---|---|---|---|---|
| **own 8-bit file, own engine (shipped)** | **23.95** | **0.23** | **0.998** | 0.43 / 0.996 |
| onnxruntime MatMulNBits 8 bit | 36.2 | 0.13 | 0.999 | |
| onnxruntime dynamic 8 bit | 33.9 | 0.42 | 0.993 | |
| 6-bit weights (simulated) | 18.1 | 0.94 | 0.980 | |
| 4-bit weights, 8-bit convolutions (simulated) | 14.9 | 2.07 | 0.946 | |
| npm q4f16 file | 18.2 | 1.86 | 0.948 | 3.78 / 0.887 |

At side 448 with the relaxed build, again on 12 photos, run with the exact files in `engine/`: 0.23 % / 0.998, worst 0.57 % / 0.996.

Method: 81 weight matrices as int8 with one scale per output column (clip point searched for least squared error); biases and norms stay float32; activations stay float32. gzip gains only 10 % (22.5 MB), so packing is not worth it.

**Input size [V]** (error in % against a measured depth map, Middlebury *motorcycle*, and against an iPhone's own depth of a portrait photo; "side" = square root of the pixel count):

| side | 224 | 280 | 336 | 392 | **448** | 518 | 616 |
|---|---|---|---|---|---|---|---|
| motorcycle | 8.67 | 5.87 | 4.60 | 4.97 | **3.75** | 3.18 | 2.78 |
| portrait | 5.70 | 2.49 | 2.46 | 2.34 | **2.35** | 2.36 | 2.38 |

**Judged by the finished views [V]** (26 Dec 2026, 29 photos: people, animals, cars, food, nets, bicycles; the two outermost views against those made at side 616, patch by patch after the best sideways shift of up to 10 px; medians):

| side | mean difference (of 255) | worst 1 % of patches | patches off by more than 12 | network, two workers |
|---|---|---|---|---|
| 448 | 1.41 | 10.0 | 0.64 % | 1.71 s |
| **392** | 1.47 | 10.1 | 0.68 % | **1.21 s** |
| 336 | 1.49 | 11.0 | 0.85 % | 0.84 s |

At double size nobody can tell 392 from 448, not even in the net of a basketball hoop. At 336 such thin strings break, all else stays. So the site takes **392**, and 336 by itself on a phone where 392 takes more than two seconds (`fine()` in site/js/pace.js). Before that day it took 448:

Default 448 (a 4:3 photo becomes 518x392). 392 is the setting for slow phones (28 % less work). Below 336 the error rises fast.

## 4. Runtime

**Files the page needs**

| | bytes |
|---|---|
| `dav2s.bin` weights | 25,117,828 (23.95 MiB, below the 32 MiB file limit) |
| `dav2s.wasm` (runs everywhere) + `dav2s-relaxed.wasm` (Safari 27.3+, Chromium) | 56,628 + 60,218 |
| `engine.mjs`, `wiggle3d.mjs`, `onephoto.worker.mjs`, `heicdepth.mjs` | 1,566 + 23,582 + 4,612 + 3,793 |
| **total** | **25.27 MB = 24.1 MiB** |

For comparison, the smallest onnxruntime-web 1.31.1 set is `ort.wasm.bundle.min.mjs` 77,024 B + `ort-wasm-simd-threaded.wasm` 14,848,852 B (3.8 MB gzipped), and its 8-bit model is 34-36 MiB, above the 32 MiB file limit.

**Times and memory measured here [V]** (4 shared cores, load 4-6, one thread; the machine noise is about +-30 %)

| | input | Chromium 159 | WebKitGTK 2.52.6 |
|---|---|---|---|
| onnxruntime-web, float | 392x294 | start 1.8 s, run 3.1-4.9 s, heap 258 MB | start 4.2 s, run 4.0-4.4 s |
| onnxruntime-web, 8 bit | 392x294 | start 1.1-1.7 s, run 2.2-3.5 s, heap 128 MB | start 2.5-3.7 s, run 2.8-3.2 s |
| own engine | 392x294 | start 12 ms, run 2.5-3.0 s (relaxed), 3.3-3.5 s (plain), heap 63 MB | start 15 ms, run 2.5-5.2 s, heap 63 MB |
| **own engine, 12 MP JPEG -> 1440x1080** | 518x392 | decode 0.17-0.24 s, load 0.15 s, depth 5.5-6.8 s, layers 1.0-1.2 s, 8 views 1.3 s, heap 88 MB | decode 0.4-0.5 s, load 0.2-0.5 s, depth 11-12 s, layers 1.8-3.4 s, 8 views 1.5-3 s, heap 87 MB |

**Fair comparison by processor time** (other programs do not disturb it), 392x294 [V]:

| | WebKitGTK: start + first picture | WebKitGTK: each further picture | Chromium: start + first | Chromium: each further |
|---|---|---|---|---|
| onnxruntime-web, 8 bit | 8.3 s | 3.0 s | 4.4 s | 2.9 s |
| own engine | **2.7 s** | 3.2 s | 3.5-4.6 s | 2.7 s |

So the pure speed is equal. The own engine wins where it counts for one photo: no start cost in WebKit, half the memory, 58 KB instead of 14.8 MB, a weight file below 32 MiB, 19 progress steps with the chance to stop between them. Its plain build gives the same minimum, maximum and mean to 5 digits in both browsers.

Stability against [R] https://github.com/microsoft/onnxruntime/issues/26827 (iOS 26.2+: the WebGPU/asyncify builds of onnxruntime-web spin or crash while WebKit compiles very large functions): the own module has no large functions, no imports, no threads.

**Relaxed SIMD:** "Added support for relaxed SIMD instructions" in Safari 27.3, 14 Dec 2026 [D, https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes]. The worker asks `WebAssembly.validate()` with a 40-byte probe and picks the file; here Chromium took the relaxed build and WebKitGTK the plain one [V].

**WebGPU:** not used. The same release notes fix several cases of WebGPU "silently producing incorrect compute results" [D]; a wrong depth map would be worse than a slow one.

### iPhone estimate [I]

Work per picture: 28.6 G multiply-adds (side 392), 39.6 G (448), 57.2 G (518). Best rate seen here 9 G/s. The kernel needs 24 vector operations per 48 multiply-adds (plain) or 8 per 32 (relaxed, fused); an A15 big core has four 128-bit units at 3.2 GHz; at about 55 % use:

| | iPhone 13 (A15) | iPhone 17 (A19) |
|---|---|---|
| plain build (iOS before 27.3), side 448 | about 2.5-3 s | about 2 s |
| relaxed build (iOS 27.3+), side 448 | about 1.5 s | about 1 s |
| layers + 6-8 views at 1440x1080 | about 1-2 s | about 0.7-1 s |

Slower in low-power mode or on a hot phone (allow 2x). Nobody seems to have published browser timings for this model on an iPhone. The only related figure found is for the Neural Engine in native apps (about 30 ms, search snippet of Apple's Core ML model page, not opened) and does not apply to a web page. **`engine/demo.html` prints the real numbers on the phone.**

Not built, possible later: two workers sharing rows (about 1.7x), 8-bit dot products (relaxed build only).

## 5. View synthesis

`wiggle3d.mjs`, pure functions on typed arrays, no dependencies.

1. Depth is stretched to 0..1 (0.5-99.5 percentile). The still plane is the 60 % percentile of the middle of the frame; a tap can replace it.
2. **Outline repair.** The network draws a depth step as a ramp 3-6 cells wide. Ramp cells are pushed to the nearer level, then every photo pixel near a step takes the depth of the side whose colours it matches (joint bilateral upsampling with a hard choice). Nothing is left in between, so nothing can stretch.
3. **Two layers.** Front: the photo with a soft alpha outline (colour of the subject extended outwards, 4 px, up to 10 px where the outline is blurred). Back: the same picture with the far surface continued behind the subject (ring-by-ring diffusion plus mirrored fine texture).
4. Each view is a row-by-row forward warp of both layers with a depth buffer: surfaces interpolate, steps are cut.
5. The frame edge moves inwards, so views are cropped to `safeRect` (1.7-2.6 % per side at 3.5 % for the samples, 3.8 % at worst).

### What the samples show (looked at, frame by frame and at 1.5x zoom) [V]

Strips and GIFs (3.5 % total parallax, 6 views, 10 fps, back and forth) in `research/single-photo-depth/`:

- `person-street`: convincing. Clean outline, thin hockey stick stays straight, crowd slides behind.
- `portrait`: convincing. Hair edge clean, helmet, suit and background separate.
- `dog`: convincing. Fur edge fine, floor slides correctly.
- `dessert-glass`: works better than expected; the glass moves as one solid object (real glass would show the background through it moving).

Strength: **2 % is safe on everything, 3.5 % is the default, at 5 % the invented strips become visible** on busy backgrounds (smears beside the dog's muzzle, a lamp post that bends behind a head).

Remaining defects at 1.5x zoom and 3.5 %: small smeared patches beside semi-transparent lace and flying hair on a bright background; a patch where three surfaces meet; invented texture beside a subject in a busy street scene. At phone size and 10 pictures a second they are hard to see. Film grain and softness hide them further [I].

Known weak cases: a flat subject (wall, page of text, lawn) gets an invented tilt, and the raw network numbers do not reveal it (tested on five flat textures and two blank pictures); mirrors, screens and posters get depth from their content; fences and bicycle spokes become solid.

Robustness [V]: white, black, noise, 64x48, 2400x400 and 400x2400 pictures all run through; no invalid numbers, no empty pixels.

Why 3.5 % is realistic [I]: the four-lens film cameras (57 mm between the outer lenses, 30 mm lens, 18 mm wide half frame, subject at 2 m) move the far background by about 4.75 % of the picture width.

## 6. The phone's own depth map (bonus, partly verified)

iPhone portrait photos (HEIC) contain their own disparity map (768x576 in the sample file). `heicdepth.mjs` makes, in 3 ms and without any decoder, a second HEIC whose *main* picture is that map, so that the browser can decode it like any photo.

- [V] libheif decodes the rewritten file, bit-identical to the stored map. The views made from it look the same as those from the network (sample: pug on a sofa, network error 2.35 %).
- **Not verified:** that Safari decodes the rewritten file. Chromium and WebKitGTK here cannot open HEIC at all.
- [D] Safari 26.4 "Fixed image uploading to not transcode images when `accept="image/*"` is specified" (https://developer.apple.com/documentation/safari-release-notes/safari-26_4-release-notes); the notes in `ios-file-capture.md` say the photo sheet still converts to JPEG unless Options > Format > Current is chosen. A photo taken through the page's camera sheet has no depth at all.
- Portrait photos saved as JPEG probably carry the map as a second JPEG inside the file [I]; not looked at.
- So: try it, never depend on it. Decode the rewritten file with `createImageBitmap`; if that works, hand its red channel to the worker as `op: 'map'` (after `turns` quarter turns), otherwise run the network. `demo.html` only reports whether it worked. If the map is of type "depth" (Z) instead of disparity, near and far would be swapped; only the disparity kind was available for the test.

## 7. How to build it in

Files: `research/single-photo-depth/engine/` - copy all but `src/` and `demo.html` into one folder of the site. All paths are relative to the worker file.

```js
const w = new Worker(new URL('./depth/onephoto.worker.mjs', import.meta.url), { type: 'module' });
w.postMessage({ id: 1, op: 'depth', rgba: pixels.data.buffer, w, h }, [pixels.data.buffer]);          // -> progress x 19, then { disp, dw, dh }
w.postMessage({ id: 2, op: 'views', ts: [-1, -.6, -.2, .2, .6, 1], opt: { parallax: .05 }, amount: .7 });   // -> 6 RGBA buffers, then { rect, pivot }
```

- **Build the layers once for the largest parallax (.05).** After that `amount` (strength slider, .4 = 2 %, .7 = 3.5 %) and `pivot` (tap to choose what stays still) cost only the drawing of the views (0.1-0.2 s per view here) [V in both engines].
- Photo size: long side 1080-1440 px. Time and memory of the layers grow with the pixel count.
- The views are ordinary pictures of equal size: store them as JPEG frames of a work of `kind: 'single'` with an identity plan and `crop = rect`; film looks, loop order and export then work unchanged.
- **Memory:** WASM memory never shrinks. Run `depth` in one worker, `terminate()` it, and start a second one for the views with `op: 'map'` (same file, does not load the weights). Measured in WebKitGTK with a 12 MP JPEG and 8 views stored as JPEG (about 210 KB each): peak of the page process 344 MB above an empty page this way, 477 MB with a single worker [V]. The same number on an iPhone is not known.
- Load the 24 MiB only when somebody opens the one-photo mode, show the bytes received, and keep the file in IndexedDB or the Cache API so that it is loaded once.
- Read the WASM with `fetch` + `arrayBuffer` + `instantiate` (as done), never `instantiateStreaming`: that one fails if the host sends another content type. **Not tested: whether claude.ai serves `.wasm` and `.bin` files of an artifact.** If `.bin` is refused, any accepted extension will do; the worker takes other addresses in `urls`. A worker started from a `blob:` address needs absolute addresses there and in its two `import` lines.
- The artifact platform reviews every file before people outside the account's organisation may open a page, and a file it cannot review blocks that; a 24 MB binary could be such a file [I]. Irrelevant for one person's private page and for other hosts.
- Words for the user: say that the mode *guesses* depth, and offer strength and "tap what should stay still". Suggest a sweep when the subject has lace, spokes or glass.

Rebuild from the original download: `src/simplify.py`, then `src/export.py` (gives the identical `dav2s.bin`), and `src/build.sh` with clang 18 + lld (gives the identical `.wasm` files) [V]. sha256: `dav2s.bin` a271c34fce3e05bc7669ce3f0ca15f756290052e4b947a4e66d76f705bf53bfa, `dav2s.wasm` 8154dc5e2d495fc498c21164b0bbdef26c640aed2e4c7e9e788bce743f59c833, `dav2s-relaxed.wasm` a8d2ef4bd56fc39d2dd31aab2e0e9ad64b114b9b8b23460bd8ecb0500d63c680.

## 8. To check on the real phone

1. `demo.html`: which build is chosen, depth time, layers time, does the tab survive three photos in a row.
2. The same inside the Claude app (its web view, not Safari).
3. A portrait photo picked with Options > Format > Current: does the line "the photo carries its own depth" appear?

## 9. Useful for other parts (Apple release notes, read there) [D]

- Safari 27.2: "Fixed an issue where the WebCodecs `VideoEncoder` could stall and produce no output for H.264 Main and High profiles." -> MP4 export needs a time-out and a Baseline retry on older versions.
- Safari 27.3: "Fixed the WebCodecs H.264 encoder buffering too many frames", and `ImageDecoder` was added.
- Safari 27.0: "Fixed an issue where HEIC images were incorrectly converted to JPEG when uploaded via drag-and-drop or file input."

Pages: https://developer.apple.com/documentation/safari-release-notes/safari-27_2-release-notes, `…/safari-27_3-release-notes`, `…/safari-27-release-notes`.

## 10. Picture credits

- `person-street`: "_MG_5319" by David, https://www.flickr.com/photos/bootbearwdc/2578801896, CC BY 2.0
- `dog`: "Tissa" by Ider Oliveira, https://www.flickr.com/photos/ider/16671970757, CC BY 2.0
- `dessert-glass`: "Panna Cotta with Fresh Berries" by Kimberly Vardeman, https://www.flickr.com/photos/kimberlykv/3706381685, CC BY 2.0
- `portrait`: NASA portrait of Eileen Collins (scikit-image sample, public domain; 512x512 enlarged to 1440, therefore soft)

All were cropped and turned into several views. They are test material: do not ship them in the app without the credit.
Model: Yang et al., Depth Anything V2, https://github.com/DepthAnything/Depth-Anything-V2, Apache-2.0 (Small).
