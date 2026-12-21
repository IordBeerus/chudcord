#!/usr/bin/env bash
# Assembles the deployable static site from `web/` plus wasm-bindgen output.
# The result (`dist/`) is what GitHub Pages serves.
set -euo pipefail

cd "$(dirname "$0")/.."

out="dist"
rm -rf "$out"
mkdir -p "$out/pkg"

# Copy the whole web tree: the Discord token client, the Classic app,
# its static data catalog, fonts and badge assets.
cp -R web/. "$out/"

wasm-bindgen target/wasm32-unknown-unknown/release/chudcord.wasm \
  --target web \
  --out-dir "$out/pkg" \
  --no-typescript

# Keep GitHub Pages from running Jekyll processing on the artifact.
touch "$out/.nojekyll"

echo "dist ready: $(du -sh "$out" | cut -f1)"
