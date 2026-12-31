# Film look: recipe, grain, halation, 16 looks

State: 2026-12-25 07:00 UTC. Everything below was computed or run on this machine unless it says otherwise. Nothing was tried on an iPhone.

| File | What it is |
|---|---|
| `film-look-ref.mjs` | CPU reference, no dependencies: `makeLut(params, size = 33)`, `LOOKS` (16), `tune()`, `applyLook()`, `makeGrainTile()`, and a CLI |
| `film-look-gl.mjs` | The same pipeline in WebGL2, compared with the reference look by look |
| `film-look-site.patch` | Six small edits for the site, see section 1 |
| `film-look-sheet.jpg` | Original + 16 looks on a portrait, a street, a night scene and a chart, rendered at 1080 px. Rows 2 and 5 are 1:1 crops. Internal use only, not for the product |

CLI: `node film-look-ref.mjs in.png out.png --look gold200 --ev 0.3 --set grain.amount=0.05`, `--sheet out.jpg a.png b.png`, `--list`.

The `ref` field of a look names the real product. It is documentation and must never reach the UI. The ids `gold200`, `ultra400` and `portra400` contain product words too; they stay because `port-film.mjs` looks them up, and the site uses its own ids.

## 1. Still to do in the site

`site/js/film/colour.js` and the films in `looks.js` already match a port of the final reference. `renderer.js` and two slider ranges do not yet. The edits are in `film-look-site.patch`. I have not applied it to the site:

```
patch -p1 < research/film-look-site.patch && node research/port-film.mjs
```

Tested on a fresh private copy of the site (07:02 version of the renderer), with the site's own film test:

| Site renderer against the reference | Now | With the patch |
|---|---|---|
| 16 films and 原片, night picture, 540 px, grain off: largest error | 56 codes (夜燈) | 5 |
| Grain of 午後金 in views 1-4 at 540 px (reference 3.5) | 3.5, 3.1, 2.5, 2.9 | 3.5, 3.5, 3.5, 3.5 |
| Grain of 冷白 CCD in views 1-4 at 1080 px (reference 4.9) | 4.2, 3.8, 3.2, 3.7 | 4.9, 4.9, 4.9, 4.9 |

What it changes in `renderer.js`:

1. **Grain that pulses (a bug).** The tile is read at fractional offsets with linear filtering. That blurs the grain by a different amount in every view, so it is up to a third too weak and changes strength while the loop plays. Offsets are now whole texels.
2. **Grain in small pictures** (preview, GIF) gets weaker, because grain finer than a pixel averages out.
3. **Halation, source:** a lamp without red has no halo.
4. **Halation, target:** what is bright itself keeps its colour. Before, 夜燈 turned yellow feathers peach.

What it changes in `looks-head.js` (I looked at both sliders before and after):

5. **Saturation +1** turned the red hat pure red and the skin orange. The step is now about half.
6. **Halation +1** lowered the threshold so far that skin glowed like a lamp. It now drops by .08 instead of .2.

## 2. Processing order

Linear light, Rec. 709 primaries, 1 = display white, .18 = mid grey. `W` is the short side in px, `U = W/1080`.

**Spatial part (uniforms only, no LUT rebuild)**

```
1 decode      sRGB -> linear
2 softness    Gaussian, sigma = soft*U px      (digital look instead: v + clamp(sharpen*(v - G(1.1U)), -.35v, .35v+.02))
3 exposure    x *= 2^ev * wb * 2^(headroom * smoothstep(.55, 1, min(r,g,b)))
              wb = [2^(temp/2+tint/6), 2^(-tint/3), 2^(-temp/2+tint/6)] / its own luminance
4 vignette    x /= (1 + a r2)^2,  a = 2^(vignette/2) - 1,  r2 = 1 in the corner
  flash       x *= 2^(flash * (exp(-r2/.35) - .45))
5 halation    section 4
6 bloom       section 4
7 grain       section 3
```

**Colour part (one 3D LUT), per layer c = R, G, B; sp(z,w) = w ln(1 + e^(z/w))**

```
 8 sliders      e = log2(Y/.18);  x *= 2^(shadows*exp(-((e+2.6)/1.6)^2) + .8*highlights*smoothstep(0,2,e))
 9 layers       y = S x                     S: 3x3, rows sum to 1 (which light each layer sees)
10 negative     E = log10(y/.18 + 1e-4);    n = gamma_c * (sp(E - toe, w) - sp(-toe, w))
11 coupling     piv = ln(mean(e^(dense*n)))/dense;   n = piv + (n - piv)*(1 + couple)
12 print        D = dmin + G*(sp(x, hs) - sp(x - range/G, ss)),   x = x0_c - n
                G, x0 and scan are solved so that contrast at mid grey = c, mid grey -> mid, display white -> white
13 silver       m = .30 D_R + .55 D_G + .15 D_B;   D = mix(D, m, .75*silver) + .18*silver*max(0, m - .35)
14 split tone   v = clamp(1 - dot(lum, D)/1.55, 0, 1);  T = sh*(1 - smoothstep(0, pivot+.2, v)) + hi*smoothstep(pivot-.2, 1, v)
                T *= 1 - guard*smoothstep(.01, .04, C0)*skin;   D += T - dot(lum, T)     (luminance stays)
15 light        out = scan * 10^-D
16 pastel       ab += pastel*(1 - skin)*smoothstep(.55, .85, L)*(1 - smoothstep(.06, .14, C0)) * ab0
17 hue          H += keep*(H0 - H);  then trims [centre, half width, dH, dC, dL] with a von Mises weight;  C *= sat
                ab0, C0, H0 = the scene in OKLab / OKLCh before step 9;  skin = e^(4.5(cos(H0 - .87 rad) - 1))
18 fade         out = out*(1 - f) + f*fadeColour
19 gamut        soft knee at .80 towards the grey of equal luminance, then sRGB
20 after LUT    mix with the original by `strength`; triangular dither of +-.5 code
```

B&W: one layer sees `dot(mix, x)`, steps 11 and 16-17 are skipped, and paper tone is a factor per channel on D.

**LUT.** Axis `u = ln(1 + 64x)/ln 257`, x in 0..4, RGBA16F, tetrahedral lookup with `texelFetch`. Error against the exact transform in 8-bit codes, over five looks:

| Size | Mean | 99.9 % of colours | Greys, max | Build time here (colour looks) |
|---|---|---|---|---|
| 17³ (while a slider moves) | .4-1.2 | up to 24 | 3.8 | 13 ms |
| **33³ (final)** | .10-.35 | up to 12 | 1.7 | 100 ms |
| 49³ | .04-.16 | up to 7 | 1.1 | not timed |

Trilinear is 1.2-1.6 times worse for the colour looks.

**Why this shape.** The softplus-difference curve fits datasheet curves with an RMS error of .001-.007 D (negatives), .004-.019 (papers) and .005-.027 (slides). A phone picture has already been through a tone curve, so the negative is used almost linearly except for its toe. The visible highlight roll-off comes from the print. Real slopes are for orientation only; the looks use a chosen contrast `c`:

| Material (digitised datasheets in `spectral_film_lut`) | Slope R / G / B |
|---|---|
| Gold 200 | .56 / .58 / .63 |
| UltraMax 400 | .52 / .54 / .60 |
| Portra 400 | .55 / .57 / .64 |
| Superia 400 | .63 / .67 / .73 |
| 5219 (the 800T emulsion) | .49 / .58 / .55 |
| Velvia 50 | 2.78 / 2.93 / 2.75 |
| Tri-X | .61 |

## 3. Grain

**Model.** Grain is a multiplicative change of exposure *before* the LUT, so the film curve shapes it: `x *= 2^(amount * (sqrt(1-q)*A + sqrt(q)*RGB))`. `A` is common to the three layers, `RGB` is one field per layer, `q` is the chroma share (.35 for colour, 0 for B&W). Overlay blending is not needed. darktable also adds its noise in exposure and passes it through a paper response (source read).

**Tile.** 512 x 512 x 4, periodic: Gaussian white noise filtered to `size`, plus a little of the same noise at 2.2x `size` (`clump`), minus 10 % at 7x `size`, then unit variance. Stored as `128 + 31.75 n`. Read it at whole texels, with one fixed offset per viewpoint: each view is its own negative and the loop repeats exactly.

**Shape against real scans.** Scanned T-Max 3200 and Tri-X textures from the G'MIC data have an autocorrelation of .51 / .12 / 0 at 1 / 2 / 3 px. That is plain filtered noise with sigma .61 px. Strong clumping looks like worms, so `clump` is .10-.20 (.30 only for the instant look).

**Strength.** Published granularity gives the size of the effect (Selwyn scaling to 1080 px, then through the print curve). A half-frame negative (18 mm wide) has twice the grain of a full frame (36 mm):

| Film | RMS x 1000 | Luma sigma at 1080 px, 36 mm | 18 mm |
|---|---|---|---|
| Velvia 50 | 9 | 1.4 codes | 2.8 |
| Portra 400 | 3.7 | 2.2 | 4.5 |
| Gold 200 | 4.4 | 2.6 | 5.2 |
| UltraMax 400 | 4.6 | 2.7 | 5.4 |
| Natura 1600 | 7 | 4.3 | 8.6 |
| Tri-X 400 | 17 | 4.6 | 9.3 |

**Settings**, tuned to the half-frame column (`size` = sigma in px at 1080):

| Look type | amount (stops) | size | Measured sigma at code 118 |
|---|---|---|---|
| ISO 50-100 slide | .045 | .55 | 2.3-2.7 |
| ISO 200-400 fine | .08-.10 | .65-.70 | 3.0-4.2 |
| ISO 400 consumer | .12-.125 | .75 | 5.4-6.2 |
| ISO 800 | .15-.16 | .85-.90 | 6.4-7.8 |
| ISO 400 B&W | .15 | .82 | 8.4 |
| ISO 3200 B&W | .21 | 1.02 | 14.2 |

For a full-frame feel, halve the amounts. The bell over tone comes out by itself, for example 假日豔 at input 20 / 40 / 64 / 118 / 150 / 210 / 255: .4, 1.2, 3.0, 6.2, 6.5, 4.5, 1.6 codes. The digital look uses sensor noise instead: `x += sqrt(.0002 + .012x) * n`, blue x 1.5.

**Other output sizes.** sigma in px = `size*U`, amount x `sqrt((1 + .0796/size²)/(1 + .0796/(size*U)²))`. For size .7 that is .92 at 720 px, .84 at 540 and .80 at 480.

**Export.** Four views in a 1-2-3-4-3-2 loop, 1080 x 1440, 30 fps, each view held 3 frames, libx264. This is not the iPhone encoder.

| Bitrate | Grain kept, 午後金 | 粗粒黑白 3200 |
|---|---|---|
| 6 Mb/s | 93 % | 89 % |
| 10 Mb/s | 97 % | 97 % |
| 16 Mb/s | 98 % | 99 % |

GIF from ffmpeg, 6 frames at 480 px wide: 1.2-1.3 MB without grain, 1.3-1.4 MB with (午後金), 2.0-2.1 MB for 粗粒黑白 3200. At 640 px: 2.3-2.5 and 3.5-3.6 MB. I measured sizes only and did not judge the dithering.

## 4. Halation and bloom

| | Halation | Bloom, Pro-Mist |
|---|---|---|
| Cause | Light passes the film, comes back from the rear of the base, hits the red layer first | Lens or filter scatters light in front of the film |
| Colour | Red to orange, `[1, .22-.28, .03-.04]`; white for B&W | Neutral |
| Energy | Added | Taken from the picture: contrast drops, blacks near lights rise |
| Where | Only around lights above a threshold, not inside them | Everywhere, strongest near lights |
| Radius | Fixed on the film, so larger on small negatives | Fixed share of the picture, several scales |

**Radius.** My own geometry (index 1.49, critical angle 42.2°, base .125 mm) puts the ring at .23 mm. As a share of the picture width: .63 % for 36 mm, .94 % for 24 mm, **1.26 % for an 18 mm half-frame**. Default radius .012. Other models disagree: a published 800T profile (`@filmsim`) uses .20 mm, `spektrafilm` 50-65 µm for the first of three bounces. I chose the geometry and the larger value.

**Halation**, at quarter resolution. `T` = threshold, `m` = max(r,g,b):

```
l_c  = min(x_c, 3, c is R ? 3 : 1.5*x_R);   l_c *= smoothstep(T, T+.75, l_c)
M    = blur(smoothstep(T, T+.75, m), .045 W)
src  = l * (.5 + 5.5*(1 - M)^4)                       small lamps count up to 12x more than a white sky
halo = .35 G(.45 r) + .40 G(r) + .25 G(2 r)  of src,  r = radius*W
x   += amount * colour * halo * (1 - smoothstep(.6 T, T+.4, m))
```

**Bloom:** `x = x(1-b) + b*(.45 G(s) + .33 G(3s) + .22 G(8s)) of (x + .6 src)`, s = .010 W.

| | amount | threshold |
|---|---|---|
| Normal film with an anti-halation layer | .04-.16 | .70 |
| Flash camera | .22 | .70 |
| Night film without that layer | 1.1 | .50 |

A threshold of .42 also made red feathers glow; .62 gave neon only a weak halo. Bloom .03 stands for a normal lens. Pro-Mist strengths of about .07 (1/8), .13 (1/4) and .25 (1/2) are my estimate by eye.

## 5. Parameters

| Parameter | Default | Sensible range | Meaning |
|---|---|---|---|
| ev, temp, tint | 0 | ±2, ±.6, ±.4 | stops; + brighter / warmer / more magenta |
| soft, sharpen | .45, 0 | 0-3 px, 0-1 | at 1080 px |
| vignette, flash | .35, 0 | 0-2.5, 0-1.5 | stops |
| halation amount / radius / threshold | .10 / .012 / .70 | 0-2 / .006-.02 / .45-1 | |
| bloom amount / radius | .03 / .010 | 0-.35 / .006-.02 | |
| grain amount / size / clump / color | .12 / .70 / .12 / .35 | 0-.45 / .45-1.6 / 0-.3 / 0-.6 | |
| headroom | .8 | 0-1 | stops given back to clipped whites |
| tone.c | 1.15 | .85-1.9 | contrast at mid grey |
| tone.mid, white, dmax | .185, .93, 2.3 | .16-.23, .85-1, 1.8-3.3 | output at mid grey, at white; deepest density |
| tone.hs, ss | .30, .28 | .10-.36, .22-.40 | softness of highlights, shadows |
| tone.toe, toeW | -1.4, .20 | -1.5 to -1.05, .17-.28 | toe of the negative; -9 = none |
| gamma, toeRGB | 1, 0 | .95-1.05, ±.1 | per layer: colour crossover |
| couple, dense | .25, 5 | 0-.75, 1-8 | saturation made in density; how far it darkens |
| split sh / hi, pivot, guard | 0, .5, .6 | ±.10, .40-.50, 0-1 | density; + removes that colour |
| pastel | .28 | 0-.4 | keeps pale skies from going grey |
| keep | .6 | 0-1 | share of the scene's hue that survives |
| fade | .004 | 0-.06 | linear light added to black |
| silver, strength | 0, 1 | 0-.8, 0-1 | |

`tune(look, sliders)` maps sliders of -1..1. At all 256 slider extremes, in both my mapping and the site's, greys stay monotone: the largest reversal is .06 code.

## 6. The looks

Exact numbers are in `LOOKS`. Black, 118 and white are the R G B output for input 0, 118 and 255. The hue trims were fitted to a target table I wrote myself; no LUT was copied.

| id | name | inspired by | character |
|---|---|---|---|
| gold200 | 午後金 200 | Kodak Gold 200 | warm cream whites, brown shadows, olive greens |
| ultra400 | 假日豔 400 | Kodak UltraMax 400 | punchy, saturated, deep blue sky |
| portra400 | 柔膚 400 | Kodak Portra 400 | light, low contrast, clean skin |
| mint400 | 薄荷空氣 400 | Fujicolor Pro 400H overexposed by 2 stops | airy, mint greens, cyan shadows |
| green400 | 青影 400 | Fujicolor Superia X-TRA 400 | green-cyan shadows, crisp |
| night800 | 夜燈 800 | CineStill 800T | cool, red halos around lamps |
| vivid50 | 濃彩 50 | Fujichrome Velvia 50 | hard, deep blacks, dense colours |
| cool100 | 清冽 100 | Kodak Ektachrome E100 | clean, cool, bright whites |
| flash800 | 拋棄式閃光 | single-use flash camera | hot centre, dark corners, soft lens |
| expired | 過期底片 | long-expired colour negative | lifted magenta blacks, cream whites, coarse grain |
| instant | 白框快照 | Polaroid 600 / Instax | soft, cyan blacks, cream whites |
| street400 | 街頭黑白 400 | Kodak Tri-X 400 | clear contrast, classic grain |
| push3200 | 粗粒黑白 3200 | T-Max P3200 / Delta 3200 | hard, coarse |
| silver | 留銀 | bleach-bypass print | low colour, metallic |
| purple | 紫霧 400 | LomoChrome Purple | greens turn purple, skin and reds stay |
| ccd2004 | 冷白 CCD | compact camera of about 2004 | cold, sharp, clipped whites, sensor noise |

| id | ev | temp | c | coupling | grain | halation | black | 118 | white |
|---|---|---|---|---|---|---|---|---|---|
| gold200 | .10 | .20 | 1.12 | .36 | .10 / .70 | .14 | 30 27 23 | 134 128 121 | 252 247 235 |
| ultra400 | 0 | .04 | 1.36 | .58 | .125 / .75 | .14 | 20 20 21 | 122 121 120 | 252 248 244 |
| portra400 | .22 | .06 | .98 | .18 | .095 / .65 | .08 | 32 32 31 | 136 135 133 | 251 248 244 |
| mint400 | .50 | -.06 | .94 | .08 | .08 / .65 | .05 | 44 50 49 | 149 152 152 | 248 253 253 |
| green400 | 0 | -.05 | 1.27 | .42 | .12 / .75 | .12 | 22 32 31 | 118 121 123 | 251 245 248 |
| night800 | 0 | -.32 | 1.12 | .28 | .16 / .85 | 1.10 | 25 31 36 | 115 123 132 | 247 246 244 |
| vivid50 | 0 | 0 | 1.64 | .72 | .045 / .55 | .05 | 3 3 3 | 116 115 116 | 250 250 250 |
| cool100 | 0 | -.19 | 1.38 | .32 | .045 / .55 | .04 | 4 5 5 | 118 123 131 | 251 253 255 |
| flash800 | .12 | .08 | 1.40 | .42 | .15 / .90 | .22 | 25 33 32 | 133 131 126 | 254 249 236 |
| expired | .10 | 0 | .97 | .12 | .20 / .95 | .10 | 64 55 58 | 137 133 134 | 245 240 227 |
| instant | .22 | .03 | 1.10 | .18 | .055 / 1.30 | .05 | 39 49 52 | 136 137 136 | 244 243 229 |
| street400 | .05 | 0 | 1.42 | - | .15 / .82 | .08 | 23 22 21 | 130 129 128 | 250 249 248 |
| push3200 | 0 | 0 | 1.78 | - | .21 / 1.02 | .16 | 22 22 22 | 123 123 123 | 251 250 249 |
| silver | 0 | 0 | 1.34 | .12 | .14 / .80 | .08 | 13 13 14 | 114 115 115 | 248 248 247 |
| purple | 0 | 0 | 1.14 | .34 | .13 / .80 | .12 | 37 35 38 | 124 123 124 | 249 248 246 |
| ccd2004 | 0 | -.15 | 1.42 | .12 | .24 / .45 | 0 | 12 12 12 | 125 128 134 | 255 255 255 |

**How close to the real thing.** These are looks in the spirit of the stocks, not matches. I compared the direction of the colour change (in a*b*, 18 patches) with the published CLUTs, where +1 is the same direction and 0 is unrelated:

| Look | CLUT | Agreement |
|---|---|---|
| portra400 | Portra 400 NC | +.78 |
| portra400 | Portra 400 | +.38 |
| expired | expired 69 | +.70 |
| instant | PX-680 | +.68 |
| instant | Polaroid 690 | -.66 |
| green400 | Superia 400 | +.50 |
| vivid50 | Velvia 50 | +.29 |
| cool100 | E100GX | +.23 |
| gold200 | Agfa Vista 200 (the set has no Gold 200) | +.09 |
| mint400 | 400H, normally exposed | -.10 |

So 濃彩, 清冽 and 薄荷 follow the popular idea of those films more than any measurement.

## 7. Checks

- **Greys:** all 16 looks monotone over 0-255, steepest step 1.83 output codes per input code.
- **Posterisation:** 99 % of colours are stretched by at most 2.1, skin by at most 2.2. Rare near-black saturated colours reach 7.4 (濃彩).
- **Skin:** a light-medium cheek (210,162,130), CIELAB hue 60°, comes out at 53-67°. Real faces looked at: two portraits (one light, one dark skin). There was no East Asian face in the test set.
- **Separation:** closest pairs, mean CIELAB distance: 街頭-粗粒 3.3 (they differ by grain and contrast), 柔膚-快照 4.6, 清冽-CCD 4.7, 青影-夜燈 4.8.
- **Shader against reference:**

| Engine | Size | Looks | Mean error (codes) | Max |
|---|---|---|---|---|
| Chromium | 440 px | 16 | .007-.021 | 2 |
| Chromium | 1440 x 1080 | 夜燈 only | .017 | 3 |
| WebKitGTK | 360 px | 16 | .13-.19 | 5 |
| Chromium, no half-float targets | 440 px | 3 | .17-.39 | 40, near lamps |

## 8. What I changed after looking at the pictures

1. Skin was sallow: `keep` .6 and skin targets.
2. Blacks were too lifted (午後金 44 to 30, 柔膚 47 to 32, 過期 94 to 64).
3. 薄荷 was grey: +.5 ev, white .97.
4. Grain looked like worms: `clump` from .35-.5 down to .12-.20.
5. 紫霧 gave purple skin: skin and red hues now keep the normal layers.
6. Whites and pastel sunsets went grey: headroom by the smallest channel, before the LUT, plus a scanner white point.
7. Looks were too alike (distances 3.1-4.4): contrast, tints and grain pushed apart.
8. Reds clipped in CCD: soft gamut knee.
9. Shadow tint turned shaded skin green or purple: `guard` .6.
10. Pale blue skies were grey (chroma kept 11-33 % in 午後金, 柔膚, 拋棄式閃光, 過期 and 快照; published CLUTs mostly keep 50-100 %): `pastel`, now 36-60 % in those five.
11. 夜燈 turned yellow feathers peach and made red ones glow: threshold .50 and no halo on what is bright itself.
12. Saturation slider too strong: halved.

## 9. Performance

- Run the film stage once per viewpoint (4-6 pictures) and keep the results. The loop then only copies textures.
- While a slider moves: 17³ LUT and preview size. Warmth, tint, grain, halation, bloom, softness and vignette are uniforms and need no new LUT. Neither does exposure in the site, because it solves the white point with the film's own `ev`; `tune()` in the reference does not, so rebuild there.
- The CPU grain tile takes .8 s here: use a worker, or the GPU as the site does.

## 10. Where the facts come from

**Run here:** everything in sections 1, 2 (LUT, curve fits), 3 (tile shape, settings, export), 4 (geometry), 6 and 7.

**Sources, read directly:** `spectral_film_lut` 0.20.1 (PyPI, MIT; digitised datasheets, granularity), the `@filmsim` packages (npm, Apache-2.0), darktable `grain.c`, `spektrafilm` source (GPLv3 code: read for facts, nothing copied), G'MIC film CLUTs and grain textures (measured only).

**Sources, search-result text only (page not opened):**
- Tri-X RMS 17, Kodak via [Vitale](https://soma.sbcc.edu/users/DaVega/FILMPRO_170_CINEMATOGRAPHY_I/FILMPRO_170_04_Reference_Notes/FilmGrainGain/Filmgrain_resolution.pdf). Fujifilm's [data guide](https://asset.fujifilm.com/www/ca/files/2020-04/9cdee030ab7fc76bbcfddbcd38650038/ProfessionalFilmDataGuide.pdf) gives Velvia 8; the table above uses the digitised value 9.
- Halation: total reflection at the rear of the base, ring size set by its thickness ([International Projectionist](https://lantern.mediahist.org/catalog/internationalpro12345finn_0063)); the red layer lies nearest the base ([Dehancer](https://blog.dehancer.com/halation/)); 800T is film without the remjet backing ([Wikipedia](https://www.wikipedia.org/wiki/Remjet)); smaller formats show it larger ([H3R node](https://comfy.icu/node/H3RGlowHalation)). The texts I saw quote no radius.
- Grain as random discs, Newson et al. ([IPOL](https://www.ipol.im/pub/art/2017/192/article.pdf)). Not used: too slow for a phone, and filtered noise already fits the scans.

**Inferred or by eye:** grain `size` at 1080 px (the scale of the scans is unknown), all Pro-Mist equivalents, the characters in section 6, and the assumption that the cameras we imitate use 18 mm wide half-frames.

**Not tested:** an iPhone screen, the iPhone's H.264 encoder, Display P3 input (the model expects sRGB values).

**Blocked:** `blog.dehancer.com`, `www.cacreeks.com` and `asset.fujifilm.com` could not be opened from here; they have to be allowed in the session's network settings. github.com pages and huggingface.co are refused by network policy.

**Test pictures:** Kodak suite (released for unrestricted usage), views from HDR panoramas in the three.js repository, and two synthetic images (chart, night street). None ships.
