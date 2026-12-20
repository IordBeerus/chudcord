#!/usr/bin/env bash
# Build the wasm client: compile chudcord-wasm for wasm32-unknown-unknown and
# emit the bindgen glue into web/. The committed artifacts (web/chudcord.js +
# web/chudcord_bg.wasm) let the client run from any static file server with no
# node_modules, no bundler and no runtime code fetches.
#
# Requires: rustup (stable + wasm32-unknown-unknown target) and
# wasm-bindgen-cli matching the resolved wasm-bindgen crate version.
set -euo pipefail
cd "$(dirname "$0")/.."

cargo build --release --target wasm32-unknown-unknown -p chudcord-wasm

WASM="target/wasm32-unknown-unknown/release/chudcord_wasm.wasm"
wasm-bindgen --target web --out-dir web --out-name chudcord "$WASM"

echo "wasm build complete: web/chudcord.js + web/chudcord_bg.wasm"
