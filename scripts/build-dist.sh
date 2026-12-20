#!/usr/bin/env bash
# Assembles the deployable static site from `web/` plus wasm-bindgen output.
# The result (`dist/`) is what GitHub Pages serves.
set -euo pipefail

cd "$(dirname "$0")/.."

out="dist"
rm -rf "$out"
mkdir -p "$out/pkg"

cp web/index.html web/main.js web/styles.css web/favicon.svg "$out/"

wasm-bindgen target/wasm32-unknown-unknown/release/chudcord.wasm \
  --target web \
  --out-dir "$out/pkg" \
  --no-typescript

# Keep GitHub Pages from running Jekyll processing on the artifact.
touch "$out/.nojekyll"

echo "dist ready: $(du -sh "$out" | cut -f1)"
