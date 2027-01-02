#!/bin/sh
# Needs clang with the wasm32 target, and wasm-ld.
cd "$(dirname "$0")"
clang --target=wasm32 -O3 -ffast-math -msimd128 -nostdlib -fno-builtin-memset -fno-builtin-memcpy \
  -Wl,--no-entry -Wl,--import-memory -Wl,--export=__heap_base -Wl,--strip-all \
  -o ../../public/train.wasm train.c
ls -l ../../public/train.wasm
