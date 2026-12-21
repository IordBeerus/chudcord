#!/usr/bin/env bash
# Copies the assembled dist/ site to the repository root and stages it.
# GitHub Pages serves main / root, so the build output must live there.
# Run scripts/build-dist.sh first, then this, then commit and push.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f dist/index.html || ! -d dist/pkg ]]; then
  echo "dist/ is missing or incomplete - run scripts/build-dist.sh first" >&2
  exit 1
fi

cp -R dist/. .

shopt -s dotglob nullglob
for entry in dist/*; do
  git add -A -- "${entry#dist/}"
done

echo "repo root updated from dist/ and staged; commit and push to republish Pages"
