#!/usr/bin/env bash
# Installs the wasm-bindgen CLI release that exactly matches the version in
# Cargo.lock, avoiding the classic CLI/crate version mismatch.
set -euo pipefail

cd "$(dirname "$0")/.."

version=$(awk -F'"' '/^name = "wasm-bindgen"$/{found=1;next} found && /^version = /{print $2; exit}' Cargo.lock)
if [[ -z "${version:-}" ]]; then
  echo "could not resolve wasm-bindgen version from Cargo.lock" >&2
  exit 1
fi

if wasm-bindgen --version 2>/dev/null | grep -q "$version"; then
  echo "wasm-bindgen ${version} already installed"
  exit 0
fi

case "$(uname -m)" in
  x86_64) machine="x86_64-unknown-linux-musl" ;;
  aarch64) machine="aarch64-unknown-linux-gnu" ;;
  *) echo "unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

base="https://github.com/rustwasm/wasm-bindgen/releases/download/${version}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Newer releases ship `wasm-bindgen-<v>-<target>.tar.gz`; older ones shipped
# `wasm-bindgen-cli-<v>-<target>.tar.xz`.
tarball=""
for candidate in "wasm-bindgen-${version}-${machine}.tar.gz" "wasm-bindgen-cli-${version}-${machine}.tar.xz"; do
  if curl -fsSL "$base/$candidate" -o "$tmp/$candidate"; then
    tarball="$candidate"
    break
  fi
done
if [[ -z "$tarball" ]]; then
  echo "no wasm-bindgen CLI release asset found for ${version} (${machine})" >&2
  exit 1
fi

# Verify the published checksum when one is available.
if curl -fsSL "$base/$tarball.sha256sum" -o "$tmp/$tarball.sha256sum" 2>/dev/null; then
  expected=$(awk '{print $1}' "$tmp/$tarball.sha256sum" | head -1)
  actual=$(sha256sum "$tmp/$tarball" | awk '{print $1}')
  if [[ "$expected" != "$actual" ]]; then
    echo "checksum mismatch for $tarball (expected $expected, got $actual)" >&2
    exit 1
  fi
fi

tar -xf "$tmp/$tarball" -C "$tmp"
binary=$(find "$tmp" -type f -name wasm-bindgen | head -1)
if [[ -z "$binary" ]]; then
  echo "wasm-bindgen binary not found in archive" >&2
  exit 1
fi
install -Dm755 "$binary" "$HOME/.cargo/bin/wasm-bindgen"
"$HOME/.cargo/bin/wasm-bindgen" --version
