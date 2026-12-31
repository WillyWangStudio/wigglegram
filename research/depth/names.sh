#!/bin/sh
# a build with names, for the profiler: names.sh <dir>
set -e; cd "$(dirname "$0")"; clang --target=wasm32 -O3 -msimd128 -nostdlib -fno-builtin-memcpy -fno-builtin-memset -Wall -Wno-unused -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=65536 -Wl,--initial-memory=1048576 -Wl,--max-memory=1073741824 -o $1/paint.wasm paint.c
