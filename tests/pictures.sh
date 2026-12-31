#!/bin/bash
# What the tests photograph, made out of the site's own example, a built scene with nobody in it: bash tests/pictures.sh [folder]
# v0 … v5.jpg one table from six places, s0 … s3.jpg from four in the middle, near enough to each other for one work, t0 … t3.jpg the same 9:16; p12, p24, p48.jpg photos of that many megapixels; tall.jpg a big one 9:16; odd.jpg another shape; clip.mp4 a sweep, rot.mov and vfr.mov the same one lying on its side and in uneven steps; cam.mjpeg what Chromium takes for a camera. Needs node and ffmpeg.
D=${1:-${SCRATCH:-/tmp/huangpian}/pics}; [ -s "$D/cam.mjpeg" ] && exit 0; mkdir -p "$D"; cd "$(dirname "$0")/.." || exit 1; f() { ffmpeg -nostdin -y -v error "$@" || exit 1; }
node -e "const fs = require('fs'); JSON.parse(fs.readFileSync('site/sample/table.json', 'utf8')).frames.forEach((f, i) => fs.writeFileSync(process.argv[1] + '/v' + i + '.jpg', Buffer.from(f.d, 'base64')))" "$D" || exit 1
for s in 12:3024:4032 24:4284:5712 48:6048:8064; do IFS=: read -r n w h <<< $s; f -i "$D/v2.jpg" -vf "scale=$w:$h:flags=lanczos" -q:v 3 "$D/p$n.jpg"; done
f -i "$D/v2.jpg" -vf 'crop=562:1000,scale=1440:2560:flags=lanczos' -q:v 3 "$D/tall.jpg"; f -i "$D/v5.jpg" -vf 'crop=750:750' -q:v 3 "$D/odd.jpg"
f -framerate 3 -i "$D/v%d.jpg" -vf 'tpad=stop_mode=clone:stop=2,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,trim=end=1.7,scale=1080:1440:flags=lanczos,format=yuv420p' -c:v libx264 -crf 18 -movflags +faststart "$D/clip.mp4"
for i in 0 1 2 3; do f -i "$D/clip.mp4" -vf "select=eq(n\,$((10 + i * 10)))" -frames:v 1 -q:v 2 "$D/s$i.jpg"; f -i "$D/s$i.jpg" -vf 'crop=810:1440' -q:v 2 "$D/t$i.jpg"; done
f -i "$D/clip.mp4" -vf transpose=2 -c:v libx264 -crf 18 "$D/lying.mp4"; f -display_rotation:v:0 -90 -i "$D/lying.mp4" -c copy "$D/rot.mov"; rm "$D/lying.mp4"
f -i "$D/clip.mp4" -vf "select='not(eq(mod(n,5),3))'" -fps_mode vfr -c:v libx264 -crf 18 "$D/vfr.mov"
f -i "$D/clip.mp4" -filter_complex '[0]split[a][b];[b]reverse[c];[a][c]concat,scale=720:960,fps=25' -c:v mjpeg -q:v 4 -pix_fmt yuvj420p "$D/cam.mjpeg"; ls -la "$D" | tail -n +4
