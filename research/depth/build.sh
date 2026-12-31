#!/bin/sh
# clang 18 + lld: dav2s.c and paint.c -> dav2s.wasm, dav2s-relaxed.wasm, paint.wasm. sh build.sh [folder]   (by default the site's js/depth)
set -e; O=$(cd "$(dirname "$0")" && cd "${1:-../../../site/js/depth}" && pwd); cd "$(dirname "$0")"
F="--target=wasm32 -O3 -msimd128 -nostdlib -fno-builtin-memcpy -fno-builtin-memset -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -Wl,-z,stack-size=65536 -Wl,--initial-memory=1048576 -Wl,--max-memory=1073741824"
clang $F -ffast-math -fno-finite-math-only -o $O/dav2s.wasm dav2s.c
clang $F -ffast-math -fno-finite-math-only -mrelaxed-simd -DRELAXED -o $O/dav2s-relaxed.wasm dav2s.c
clang $F -o $O/paint.wasm paint.c
chmod 644 $O/dav2s.wasm $O/dav2s-relaxed.wasm $O/paint.wasm; ls -l $O/*.wasm
