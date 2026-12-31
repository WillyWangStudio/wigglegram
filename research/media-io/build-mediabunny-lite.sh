#!/bin/sh
# Rebuilds mediabunny-lite.min.js from the npm package (tree-shaken, licence comments kept).
set -e
PK=${1:-/tmp/huangpian/pk/x_mediabunny-1.66.8/package}
ES=${2:-/tmp/huangpian/research/media-io/node_modules/.bin/esbuild}
D=$(cd "$(dirname "$0")" && pwd)
cat > $D/mediabunny-lite.entry.js <<'X'
// Only what the app needs: MP4/MOV demuxer, decoder sink with its browser work-arounds, MP4 muxer.
export {
  Input, BlobSource, BufferSource, MP4, QTFF, EncodedPacketSink, VideoSampleSink,
  Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedPacket,
} from 'mediabunny';
X
$ES $D/mediabunny-lite.entry.js --bundle --format=esm --platform=browser --minify --target=es2022,safari16.4 \
  --alias:mediabunny=$PK/dist/modules/src/index.js --external:node:fs/promises --legal-comments=eof \
  --banner:js="/*! mediabunny 1.66.8 (tree-shaken, unmodified) - MPL-2.0 - source: https://www.npmjs.com/package/mediabunny/v/1.66.8 */" \
  --outfile=$D/mediabunny-lite.min.js
wc -c $D/mediabunny-lite.min.js; gzip -9 -c $D/mediabunny-lite.min.js | wc -c
