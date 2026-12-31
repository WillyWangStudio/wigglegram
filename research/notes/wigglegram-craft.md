# Wigglegram craft: what makes one good, and the numbers to build to

Date: 2026-12-25. All pixel figures are at **1080 px frame width** unless stated.

How each claim is known:

- **[measured]** I ran it here (real wigglegram files, raw Nimslo scans, simulated sweeps, the site's engine).
- **[documented]** a manual, paper or maker's page says it.
- **[reported]** a review, forum, blog or app listing says it.
- **[inferred]** my own calculation or judgement.

Two limits that matter:

- The network policy blocked opening stereoscopy.com, wikipedia.org, manualslib.com and analog.cafe (and others) directly. Web sources were read **through search extracts**, not full pages. To quote them exactly, those hosts have to be allowed in the session's network settings. GitHub files were read directly.
- I cannot watch motion. "Looks good" below means: matches measured real wigglegrams, passes published visibility limits, and frames checked by eye. The final call needs the user's eye on a phone.

---

## 1. The spec (build to this)

| Item | Default | Range / limit |
|---|---|---|
| Views | **4** | 3 = RETO look; 2 = stereo-pair flip; 12+ = smooth mode |
| Time per view | **100 ms** (3 frames of a 30 fps file, 6 refreshes at 60 Hz, 10 GIF ticks) | slider 67 to 200 ms |
| Order | **1-2-3-4-3-2**, then repeat (6 holds, 0.6 s) | ends are never held twice |
| Transition | **hard cut**, no cross-fade | smooth mode only: ease |
| Total near-to-far parallax (2.5th to 97.5th percentile, first to last view) | **6 % of width** = 65 px, about 22 px per step | subtle 3 %, strong 9 to 10 %, hard cap 12 % |
| If the clip has less than asked | use all of it | under about 2 %: say so, ask for more movement or a farther background |
| Step evenness (largest / smallest step) | up to 1.2 | reject above 1.3 |
| Pivot | user tap > face / nearest solid layer at centre (section 4) | |
| Pivot drift over the whole loop | **0.5 px** target | 1 px maximum |
| Vertical jitter, whole frame, after removing a constant path tilt | **0.6 px RMS, 1.2 px at p95** | 1 px RMS maximum (section 3.6) |
| Roll / size error between views | 0.05 degrees / 0.2 % | |
| Path tilt (up-down share of the sideways motion) | up to 0.15 | constant tilt is a slightly diagonal sway, not jitter |
| Brightness and colour difference between views, on matched points | **1 %** | 1.5 % maximum |
| Sharpness of each chosen frame vs the sharpest | at least 0.7 | |
| Time span of the chosen frames | up to 0.6 s with people | 1.0 s for still scenes |
| Crop | largest rectangle inside all views, never a border | keep at least 80 % of the width |
| MP4 | 1080 wide, 30 fps container, whole loops, **8 loops = 4.8 s** | never under 3 s |
| GIF | 480 px wide, 100 ms delays, one shared palette | 1.2 to 1.5 MB measured for 4 views |

Smooth mode ("滑順"): one full swing in **1.0 s**, position = cosine of time, 30 fps, same parallax and pivot rules.

**Capture guidance to show the user:** move sideways about **one tenth of the distance** to the subject, over **2 to 3 seconds** (5 cm at 0.5 m, 10 cm at 1 m, 20 cm at 2 m). Best subject distance 1 to 2 m, background at least twice as far, something in the foreground helps. Do not turn the phone to follow the subject.

---

## 2. Checklist in order of visual impact

Rank = how far the untreated error exceeds what the eye notices, cross-checked with what makers and reviewers complain about. The order is **[inferred]**; the sizes are **[measured]** unless marked.

| # | What viewers notice | Size if untreated | Fix | Pass line |
|---|---|---|---|---|
| 1 | **Subject slides** instead of standing still | raw film up to 44 px; naive phone version 4 to 10 px | pin one depth layer, re-measure the pin after every warp | 0.5 px |
| 2 | **Up-down jitter, roll, size pulsing** | naive 3 to 5 px RMS (p95 6 to 10) | rotation solve + straight path + smooth residual mesh | 0.6 px RMS |
| 3 | **Brightness or colour jumps** between views | raw film scans 5 to 12 % | fit exposure on **matched points**, not histograms | 1 % |
| 4 | **Subject moves during the sweep** (blink, hair, sway) | a sway of 8 mm RMS cut parallax from 6 % to 3.5 % and cannot be undone | short span, "請他別動", offer a retake | span 0.6 s |
| 5 | **No depth**: flat scene or tiny sweep | under 2 % | choose views by measured parallax; warn at capture | 3 % or more |
| 6 | **Too much depth**: reads as jumping, some feel queasy | equal-time picks gave 12 to 31 % | cap the range used | 12 % |
| 7 | **Limping rhythm**: uneven steps | equal-time picks: 2.6 to 3.4 to 1 | pick by equal measured parallax | 1.3 to 1 |
| 8 | Black or moving borders | always visible | crop to the common area | none |
| 9 | One view softer than the others (pulses) | sharpness ratio down to 0.5 | sharpness term in the picker | 0.7 |
| 10 | Ghosts and tearing on invented in-between frames | | hard cuts by default; smooth mode uses real frames | none |
| 11 | Hiccup at the ends (first or last view held twice) | 200 ms instead of 100 | 1-2-3-4-3-2, not 1-2-3-4-4-3-2-1 | |
| 12 | GIF colours shimmer | | one palette for all frames | |

---

## 3. Evidence for the numbers

### 3.1 Cameras

| Camera | Lenses | Spacing | Total | Lens / shutter | Frame | Distance |
|---|---|---|---|---|---|---|
| Nimslo 3D | 4 | 18.5 mm | 55.5 mm | 30 mm f/5.6, auto 1/30 to 1/500 | 17.5 x 21.9 mm | 2 m to infinity |
| Nishika N8000 | 4 | 18.5 mm | 55.5 mm | 30 mm, f/8 f/11 f/19, 1/60 | half frame | 5.5 ft to infinity |
| RETO3D | 3 | **not published**; about 18 to 19 mm [inferred from 1.5 frames per shot] | about 38 mm | 30 mm f/11, 1/125 | half frame | 1 m to infinity, flash to 3 m |
| ImageTech 3D fx | 3 | 18.5 mm | 37 mm | 27 mm f/9.5 | half frame | 1.2 m |
| merged. mini (digital) | 4 | 25 mm | 75 mm | FOV 83 x 53 degrees | | about 30 cm |
| kino-d4 (open digital) | 4 | 22 mm | 66 mm | | | |

Sources, documented: stereoscopy.com/cameras/nimslo.html; mhs.ox.ac.uk/cameras/item51.htm; cameramanuals.org (Nimslo guide, Nishika PDF); manualslib.com/manual/682728; merged.camera; github.com/b5463/kino-d4. Not confirmed anywhere I could read: Kandao EGO, Fuji W3, Kodak and N9000 lens spacing.

Subject advice: Nimslo guide, never closer than 6 ft, background within a few feet when close. Nishika manual, main subject 15 to 22 ft with a foreground at about 6 ft, avoid flat backgrounds, overlap objects. RETO3D review: 2 to 3 m with a middle-distance background; close subject + distant busy background is "a little nauseating" (cameragocamera.com/2023/05/29/reto-3d, reported). DCFever (Hong Kong): include both a foreground and a background.

**Those distances are for lenticular prints.** Five of six rows of the Nimslo makers' table (stereoscopy.com/faq/lenticular.html) fit `1/Zsubject - 1/Zbackground = 0.164 per metre`, which is only **1.5 % of the width** [inferred]. Screen wiggles go far beyond it.

### 3.2 Parallax on screen

`P (% of width) = 100 x (f/w) x B x (1/Znear - 1/Zfar)`

Film, `f/w` = 30/18 = 1.67, against a far background [inferred from the specs]:

| Subject at | 1 m | 1.5 m | 2 m | 3 m |
|---|---|---|---|---|
| 4 lenses, 55.5 mm | 9.2 to 9.5 % | 6.3 % | 4.7 % | 3.1 % |
| 3 lenses, about 38 mm | 6.3 % | 4.2 % | 3.2 % | 2.1 % |

What real ones have:

| Sample | Total near-to-far | Per step | |
|---|---|---|---|
| Nimslo GIF (nap project) | 2.6 to 2.8 % | about 10 px | [measured] |
| RETO3D GIF (wiggle-3d project) | 2.2 to 2.4 % | 8 to 10 px | [measured] |
| 6 raw Nimslo sets (live shows) | 2.5, 3.1, 3.2, 5.9, 6.0, 13 % | 9 to 58 px | [measured] |
| Smooth stereo-pair clips | 1.6 to 2.9 % (extremes 9 and 16 %) | | [measured] |
| K4MERA 4-lens digital reels | far plane **4 to 6 % per lens**, so 12 to 18 % in total | 43 to 65 px | [documented] in kino-d4 CHANGELOG 0.4.73 |

The two bodies of evidence disagree: film sits at 2.5 to 6 %, the strongest current digital reels at 12 to 18 %. I set the default at the top of the film range, for three reasons:

- **A step beyond about 15 arcminutes stops reading as motion for fine texture** (Braddick 1974, sciencedirect.com/science/article/abs/pii/0042698974900418, documented; later work says the limit varies with the picture). A phone at 30 cm shows 0.74 arcminutes per pixel, so that is about **20 px per step**, or 6 % in total over 3 steps [inferred].
- The Kinetic Depth Image study (Bista et al. 2017) found perceived depth grows with relative speed up to about 1.25 degrees per second and then stays flat, and advises keeping motion under 5 degrees per second. 6 % at 100 ms per step is 2.7 degrees per second; 12 % is 5.3.
- Comfort rules for stereo cluster at 3 to 4 % (StereoPhoto Maker 1/25 of width; the 1/30 rule gives 5.6 % on film optics and 4.3 % on an iPhone in portrait).

### 3.3 How far to move an iPhone

Main camera, portrait video, `f/w` about 1.30 (between 1.23 and 1.47 depending on model and stabiliser crop) [inferred]. For 4:3 **photos** it is about 0.95, so the same depth needs about a third more movement.

Movement that ends up **used** in the wigglegram:

| Subject at | 3 % | **6 %** | 10 % | 6 % if the background is only 2x as far |
|---|---|---|---|---|
| 0.5 m | 12 mm | **23 mm** | 38 mm | 46 mm |
| 1 m | 23 mm | **46 mm** | 77 mm | 92 mm |
| 2 m | 46 mm | **92 mm** | 154 mm | 185 mm |
| 3 m | 69 mm | **138 mm** | 231 mm | 277 mm |

Asking for one tenth of the distance gives 2x headroom with a far background and just enough with a near one. The app then picks the best part.

**Speed matters more at close range.** Keep under about 5 % of the distance per second:

- Motion blur: 1.2 px at 1/60 s at that speed, 2.3 px at twice the speed [inferred].
- Usable video frames inside the 6 % range at 30 fps: 28 at 5 % per second, 14 at 10 %, only 8 at 17 % [inferred]. A 10 cm sweep in 2 s at 0.5 m left about 8, and step spacing suffered [measured, simulated].

Closest real precedent to our capture: Jeffrey Friedl's 14-frame burst in about a second while moving sideways (regex.info/blog/2014-12-15/2500, reported). He names the same needs: rotation correction, consistent framing, common crop, and choice of the anchor point.

### 3.4 Timing

| ms per view | Who (reported unless marked) |
|---|---|
| 60 to 100 | rickyars |
| 80 | Analog Cookbook |
| 83 (12 fps) | analog.cafe ffmpeg recipe, Cloudinary default |
| **100** | stereoscopy.blog, Owl3D, nap, wiggle-3d, RETO and Nimslo sample files **[measured]**, K4MERA reels (30 fps files, every picture held exactly 3 frames, documented) |
| 125 (8 fps) | wjhrdy, ScreenWeaver |
| 150 to 200 | some tutorials |

Order 1-2-3-4-3-2 without doubled ends is what the K4MERA reels, nap and wiggle-3d use. 100 ms is also exact in all three places at once: 30 fps video, 60 Hz display, and GIF's 10 ms ticks. Its neighbours 67, 83 and 133 ms are not.

Playback: advance from elapsed time inside requestAnimationFrame. kino-d4 found that a timer limped between 5 and 7 paints per hold (documented).

### 3.5 Export frame

- Reels and TikTok: 1080 x 1920. Feed: 4:5 at 1080 x 1350. Profile grid: 3:4 at 1080 x 1440. Reels API minimum is 3 s (third-party guides, reported).
- App clip lengths: Dazz D3D about 5 s, Parallaxly 6 to 10 s.
- Measured sizes of my outputs: 4.2 s at 1080 x 1376 and high quality is 5.5 to 7.3 MB for grainy film (about 10 to 14 Mbit/s), 2.8 to 3.6 MB for clean video.

### 3.6 How steady is steady enough

The eye notices a shift of about 0.3 arcminutes next to a fixed reference, 1.5 without one (Legge and Campbell 1981, documented). On a phone that is about **0.4 px and 2 px** [inferred]. Up-down error left in finished wigglegrams, by the same scorer [measured]:

| | RMS | p95 |
|---|---|---|
| Nimslo GIF as published | 1.7 px | 3.3 px |
| RETO3D GIF as published | 2.0 px | 4.4 px |
| Phone burst aligned by a hobby tool | 2.8 px | 4.8 px |
| My reference pipeline on the 6 raw Nimslo sets | 0.4 to 0.6 px | 0.8 to 1.2 px |

So the 0.6 px target is stricter than published film wigglegrams, and reachable. The Nimslo GIF is only 420 px wide, so part of its figure is measuring noise. The RETO file is full size; it carries a 0.5 to 0.9 % size mismatch between lenses.

---

## 4. Pivot: what to hold still

What makers do: layer at 50 % opacity, choose a fixed centre of rotation (the face or the main subject), nudge the other frames onto it, also keep the horizon steady, crop to the smallest common area (stereoscopy.blog, analog.cafe, docpop.org, reported). Some prefer mid-depth so near and far move in opposition. On the K4MERA reels the subject is pinned to a few pixels, and one reel pins the background instead: **the pivot is a creative choice**, so tap-to-pin is a core feature, not a repair tool.

Automatic rules, tested on six real Nimslo sets with the performer marked by eye. Error = how far the performer still moves over lens 1 to 4 [measured]:

| Rule | Median | Worst |
|---|---|---|
| Median of all matches | 6.4 px | 32 px |
| Kinetic-Depth-Image energy (depth + saliency + centre) | 3.6 px | 33 px |
| Median inside the centre 2/5 window | 1.3 px | 32 px |
| Best-scoring face, else centre | 0.9 px | 19 px |
| Nearest layer holding at least 15 % of centre-weighted features | 1.0 px | 33 px |
| **Nearer of {central face, nearest layer of at least 15 %}**, run in the reference pipeline | **0.8 px** | **2.6 px** |

Honest limits: six sets, one photographer, and I tuned the last rule on them. The failures teach the reason: a glittering curtain held 90 % of all features (set 45), so only the face saved it; in a crowd (set 74) the best face was a bystander behind the subject, so the nearer layer has to win.

The classic pico face cascade (240 KB, MIT) found the performer's face in 2 of 6 sets, the frontal ones, and missed the 4 in profile, bowed or tilted back. A 2026 rewrite (github.com/nenadmarkus/pico, 210 KB, 18 KB wasm) claims better results; I did not test it. Tap-to-pin makes face finding optional for a first version.

---

## 5. Algorithms

### 5.1 Geometry

Small rotation (pitch a, yaw b, roll g), translation t, focal length f in px, inverse depth q = 1/Z, x and y from the image centre:

```
u = q(-f tx + x tz) + (xy/f) a - (f + x^2/f) b + y g      sideways
v = q(-f ty + y tz) + (f + y^2/f) a - (xy/f) b - x g      up-down
```

For a pure sideways move, `v` does not depend on depth, so rotation can be solved from the vertical part alone. Sizes at 1080 px width [inferred]: yaw 1 degree = 24.5 px sideways plus 4.8 px of vertical keystone at the corners; roll 1 degree = 9 px at the side edge.

What a homography **cannot** remove, because it depends on depth:

| Hand error | 0.5 m | 1 m | 2 m |
|---|---|---|---|
| 1 mm off the straight line, up or down: subject against far background | 2.2 px | 1.1 px | 0.6 px |
| 5 mm forward or back: subject at the frame corner | 7 px | 3.6 px | 1.8 px |

### 5.2 Which alignment model [measured, simulated sweeps]

Vertical jitter (px RMS), 1 m subject, 45 mm baseline, median of 40 trials, background / subject. The hand-wobble levels are **my assumption**, not recorded from real hands.

| Model | careful | typical | sloppy |
|---|---|---|---|
| Shift only | 0.67 / 0.28 | 1.55 / 0.65 | 3.35 / 1.57 |
| Roll + size + shift | 0.49 / 0.14 | 1.16 / 0.30 | 2.40 / 0.63 |
| Full rotation homography + pin | 0.53 / 0.04 | 1.01 / 0.06 | 2.10 / 0.09 |
| Same, with frames chosen on a straight path | 0.31 / 0.04 | 0.69 / 0.04 | 1.09 / 0.06 |

Film scans are different: the lenses are fixed, roll was at most 0.04 degrees and size within 0.5 %, so roll + size + shift is enough there. The nap project reached the same conclusion on 12 rolls (rotation in the final warp hurt).

### 5.3 The vertical-only mesh: the biggest single gain on hand sweeps [measured]

After the homography, take each matched point's leftover up-down error, minus the constant path tilt, and spread it smoothly over a coarse grid. Warp **only vertically**, so real parallax is untouched. This is the vertical-disparity clean-up used in stereo film work.

| Rendered hand sweep (rolling shutter, blur, noise) | Homography only, RMS / p95 | + vertical mesh |
|---|---|---|
| Typical, 1 m | 0.56 / 1.2 px | **0.31 / 0.6 px** |
| Sloppy, 1 m | 1.88 / 5.9 px | **0.50 / 1.0 px** |
| Typical, 0.5 m, too fast | 2.06 / 5.4 px | **0.36 / 0.8 px** |
| Slow, 0.5 m | 2.18 / 4.8 px | **0.47 / 1.0 px** |

The one frame pair I inspected by eye (sloppy sweep, fields up to 8 px) showed no bending at depth edges.

```
grid 13 x 17, bilinear;   minimise  sum w_i (g(x_i + dx_i, y_i) - (dy_i - tilt*dx_i))^2 + lambda |2nd differences|^2
lambda = 0.04 x points per node;  w = 1/max(1,|e|)^1.5, 8 passes;  drop |dy| > 14 px
output(x, y) = homography_warp(x, y + g(x, y))      then re-measure and re-pin the pivot
```

### 5.4 Choosing the frames [measured]

Five rendered clips against the true camera path, 4 views, 6 % target:

| Rule | Off a straight line | Largest / smallest step |
|---|---|---|
| Equal time across the sweep | 3.4 px | 3.1 |
| **Equal measured parallax** | 0.6 px | 1.3 |
| + search for straight, sharp, even windows | 0.5 px | 1.3 |

Equal parallax does nearly all the work; the search is a refinement. A simple picker is enough: per candidate centre, fit a line through the path, let every slot pick its own frame (cost = off-line px + 30 x spacing error squared + blur), keep the best centre. It matched the full combination search within 0.02 px on careful and typical sweeps (1.2 against 1.0 px on sloppy ones), in about 8 ms.

**Smooth mode:** 12 real frames from a 30 fps clip come out about 2:1 uneven. Map time to position instead: at each display tick, show the frame whose measured position is nearest to the eased target.

### 5.5 Tracking without SIFT [measured]

Plain corner tracking (about 500 corners in an 8 x 10 grid, pyramidal Lucas-Kanade, forward-backward check, 540 px wide) agreed with SIFT at r = 0.99 or better on four clips. Native code took about 1.3 s for 66 frames on one thread.

### 5.6 Which side is nearer? The hidden trap [measured]

From a small baseline, near and far can swap: a mirrored solution fits almost as well. If it flips, "nearest layer" pins the background.

- Overall image movement alone gave the wrong answer in 22 to 44 % of typical and sloppy sweeps.
- After removing rotation it was right in 94 to 100 % (simulated, clean matches).
- Overestimating the focal length (1.60 instead of 1.30) made it ambiguous, so when in doubt guess low. Jitter did not care about the focal guess (0.29 to 0.31 px for 1.05 to 1.60).

### 5.7 Exposure [measured]

Whole-frame histogram matching barely helped: 8.6 % flicker left out of 9.5 %, because moving foreground content fools it. Fitting on matched points, per colour channel, works:

```
log(ref / im) = a + b log(im) + c x + d y       gain, contrast, slow shading;  robust, small ridge on b, c, d
```

Result: 0.8 % and 1.1 % on the two sets compared directly (from 8.6 % and 4.7 %), and at most 1.1 % brightness and 1.3 % colour on all six.

---

## 6. The site's current engine, checked against this spec [measured]

I ran `site/js/engine` (align.js of 06:25 UTC) unchanged on my clips and on the raw Nimslo scans, rendered its output, and scored it with a separate tool. I changed nothing in `site/`. This is a snapshot: re-run it if the engine has moved on.

**Handheld sweeps: it passes.** Five of six are clearly inside the limits; the slow 0.5 m clip sits right at the edge.

| Clip | Jitter RMS / p95 | Step ratio | Pin drift | Flicker |
|---|---|---|---|---|
| Typical 1 m | 0.34 / 0.67 | 1.06 | 0.5 | 0 % |
| Sloppy 1 m | 0.55 / 1.10 | 1.08 | 0.2 | 0.3 % |
| Fast 0.5 m | 0.42 / 0.85 | 1.01 | 0.5 | 1.0 % |
| Slow 0.5 m | 0.63 / 1.28 | 1.02 | 0.4 | 0 % |
| Typical 2 m | 0.34 / 0.70 | 1.08 | 0.1 | 1.0 % |
| Subject swaying 8 mm | 0.50 / 1.04 | 1.17 | 0.2 | 0.1 % |

**Real 4-lens film scans (`photos` mode): three gaps.**

| Set | Jitter RMS / p95 | Performer still swings | Flicker, brightness / colour |
|---|---|---|---|
| 44 | 0.77 / 1.64 | 3.2 px | 3.2 / 0.9 % |
| 45 | 0.51 / 0.92 | 4.2 px | 5.3 / 2.3 % |
| 49 | 0.49 / 1.06 | 0.4 px | 1.7 / 1.1 % |
| **56** | 0.62 / 1.30 | **12.6 px** | 3.1 / 0.9 % |
| 60 | 0.59 / 1.25 | 1.0 px | 1.9 / 2.1 % |
| 74 | 1.14 / 2.18 | 5.2 px | 1.8 / 0.9 % |

1. **Set 56 is solved with near and far swapped.** Same camera, same lens order, but the result comes out reversed. The cost comparison in `solveMotion` picked the wrong mirror image. A guard fixed it (swing 12.6 to 2.4 px) and left the nine other clips I re-ran unchanged:

   ```js
   // solve.js, right after runs.sort(...)   (use for photo sets only)
   const m = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; };
   const hy = Math.max(...pts.map(p => Math.abs(p.y))), hx = Math.max(...pts.map(p => Math.abs(p.x))), v = Array.from(runs[0].rho);
   const top = m(v.filter((_, j) => pts[j].y < -.5 * hy));
   const mid = m(v.filter((_, j) => Math.abs(pts[j].x) < .5 * hx && pts[j].y > -.35 * hy && pts[j].y < .6 * hy));
   if (runs[0].cost > .25 * runs[1].cost && mid - top < -.2 * (percentile(v, .96) - percentile(v, .04))) runs.reverse();
   ```

   Caution: thresholds were set on these clips, and `m()` needs non-empty groups. "Centre nearer than top" held in 5 of 6 film sets, so it is a tie-breaker, not a law. On video the costs were clearly apart (ratio 0.006 to 0.30), so leave video alone. A manual "前後相反" switch is a cheap safety net.

2. **Flicker of 2 to 5 % remains on photo sets**, because a single gain cannot model lens-to-lens contrast and shading. The fit in 5.7 brings it to about 1 %.

3. **Default speed.** `hold: 4` is 133 ms. The evidence says 100 ms, so `hold: 3`. The other defaults (4 views, ping-pong, strength 5.5 %, range up to 12 %) match this spec.

---

## 7. Two looks: staccato film and modern smooth

| | Film look | Smooth look |
|---|---|---|
| Views | 3 or 4 | 12 or more real frames, or interpolated |
| Rhythm | 100 ms holds, hard cuts | 30 fps, cosine ease, 1.0 s per swing (kpeeem project: 3 swings in 3 s) |
| Feel | toy camera, "snap" | floating, cinematic |
| Risk | jitter shows at every cut | ghosting around thin objects |

Interpolation quality on Middlebury, reported by kpeeem: cross-fade 25.5 dB, RIFE 31.6, stereo + depth warp 37.6. A plain cross-fade is the worst option.

The CapCut trend: record, cut a snippet, duplicate, reverse, repeat (TikTok @enriquestory, reported; exact timing not found). It is a ping-pong of raw video with no alignment, which is where our version can look clearly better.

Film details that sell the look [inferred]: apply the film style **after** alignment and exposure matching, with the same settings on every view. Four separate exposures mean independent grain per view, held still during the hold. kino-d4 instead shares one grain field to stay calm; both are defensible, so test on a phone. Date stamp and frame edge stay fixed to the screen. Keep exposure flicker at zero by default and offer it as an effect if wanted.

---

## 8. Apps, and words for the interface

| App | Liked | Complaints |
|---|---|---|
| Dazz Cam D3D (popular in Taiwan) | RETO imitation, about 5 s clip | portrait-mode photos only; busy backgrounds and side faces distort |
| 140mm | speed, borders, date, Live Photo, "sharpest burst" | purchase did not unlock |
| Parallaxly | tap the still point, match exposure, no empty borders | |
| RETO3D app | | crashes on save; cannot move the picture inside the crop (Google Play 1.8 stars) |
| Wigglegram Maker | 10+ filters, speed | |

What this says to us: save must never fail, tap-to-pin is expected, let people move the crop, and fake depth from one photo breaks on hair and side faces.

**Words in Taiwan:** repeated searches found **no settled Chinese name**. People write "wigglegram" in English, 「3D 底片相機」, 「會動的 3D 照片」, 「讓照片動起來」. So keep our own name and put "wigglegram" and 「3D 晃動照片」 next to it once. Suggested labels [inferred]: 立體感 (parallax), 速度, 定點 / 點一下要固定的地方 (pivot), 來回 (ping-pong), 頓格 / 滑順 (staccato / smooth), 前後相反 (swap near and far).

---

## 9. Test tools and data

Folder: `wigglegram-craft/` (temporary: copy what should be kept). Python: `. venv/bin/activate`, run with `python -I`.

- `tools/wiggle_score.py FILE [--pivot X,Y]` scores any exported GIF or MP4 against section 1: hold time, order, jitter, tilt, parallax, step evenness, pin drift, flicker, sharpness, borders. **Use it on real exports from the app.** It recovered the Nimslo's even lens spacing (0, .33, .66, 1) from the pictures alone.
- `tools/make_sweep.py OUT.mp4 --level careful|typical|sloppy --zs METRES --sway MM` renders a handheld sweep with rolling shutter, blur, noise and a JSON of the true path. Ready clips are in `synthetic/`.
- `tools/refwiggle.py` is the reference pipeline (`fixed` for scans, `sweep` for clips).
- `enginecheck/` holds the harness that runs the site's engine on these clips, plus `near-far-guard.diff` (contains a debug flag; use the snippet in section 6).
- `raw/{44,45,49,56,60,74}/` are real, unaligned Nimslo scans from github.com/yuckyman/nap. **That repository has no licence file** and the pictures show real people: local testing only, never ship or publish them. The clips in `synthetic/` use them as textures, so the same goes for those.

Not tested: a real iPhone sweep. The hand-wobble levels, exposure drift and 10 ms rolling shutter are assumptions. The first real clips from the user's phone should go through `wiggle_score.py`.

## 10. Main sources

- Cameras and manuals: stereoscopy.com/cameras/nimslo.html, stereoscopy.com/faq/lenticular.html, mhs.ox.ac.uk/cameras/item51.htm, manualslib.com/manual/682728, cameramanuals.org, butkus.org/chinon/nimslo_3d/nimslo-splash.htm, merged.camera
- Practice: stereoscopy.blog (2020/06/21, 2019/10/06), analog.cafe, docpop.org, regex.info/blog/2014-12-15/2500, thepossibilitorium.substack.com, petapixel.com 2021/08/23, cameragocamera.com/2023/05/29/reto-3d, owl3d.com, wigglegram.app/guides
- Perception: Bista et al. 2017 Kinetic Depth Images (ics.uci.edu/~majumder/vispercep/KDIPrePrint.pdf); Braddick 1974 (Vision Research 14:519); Legge and Campbell 1981, displacement threshold 0.3 arcminutes with a reference
- Baseline rules: stereoscopy.com/library/waack-ch-4.html
- Code and notes read directly on GitHub (the parts cited): github.com/yuckyman/nap and nap-app, b5463/kino-d4 (CHANGELOG 0.4.71 to 0.4.74), kpeeem wigglegram prototype, wiggle-3d, wjhrdy, crocagiles/wigglegrams
- Apps and Taiwan: App Store and Google Play listings, tech-girlz.com/2021/03/ig-story-d3dimage.html, DCFever
