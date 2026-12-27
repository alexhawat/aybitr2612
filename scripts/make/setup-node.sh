#!/bin/sh
# Make sure Node.js 22.13+ (22.x) and npm are available. If they are not, download the
# official Node.js 22 build into .tools/node inside this repository. Nothing is installed
# system-wide and no administrator rights are needed. The Makefile puts .tools/node/bin
# first on PATH, so later targets pick it up.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
dest="$root/.tools/node"

# Succeeds for 22.13 and newer within the 22 line.
node_ok() {
  command -v "$1" >/dev/null 2>&1 || return 1
  version=$("$1" --version 2>/dev/null | sed 's/^v//') || return 1
  major=${version%%.*}
  rest=${version#*.}
  minor=${rest%%.*}
  [ "$major" = 22 ] && [ "$minor" -ge 13 ] 2>/dev/null
}

if node_ok node && command -v npm >/dev/null 2>&1; then
  [ "${AYBI_QUIET_READY:-}" = 1 ] || echo "Node.js $(node --version) and npm $(npm --version) are ready."
  exit 0
fi
if node_ok "$dest/bin/node" && [ -x "$dest/bin/npm" ]; then
  [ "${AYBI_QUIET_READY:-}" = 1 ] || echo "Using the local Node.js $("$dest/bin/node" --version) in .tools/node."
  exit 0
fi

case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *)
    echo "Automatic setup supports Linux and macOS. On Windows use WSL, or install Node.js 22 from https://nodejs.org and rerun." >&2
    exit 1
    ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *)
    echo "Unsupported processor $(uname -m). Install Node.js 22 from https://nodejs.org and rerun." >&2
    exit 1
    ;;
esac

if command -v curl >/dev/null 2>&1; then
  fetch() { curl -fsSL --retry 3 -o "$2" "$1"; }
elif command -v wget >/dev/null 2>&1; then
  fetch() { wget -q -O "$2" "$1"; }
else
  echo "Need curl or wget to download Node.js. Install one of them, or install Node.js 22 yourself." >&2
  exit 1
fi
command -v tar >/dev/null 2>&1 || { echo "Need tar to unpack Node.js." >&2; exit 1; }
if command -v sha256sum >/dev/null 2>&1; then
  sha() { sha256sum "$1" | cut -d' ' -f1; }
elif command -v shasum >/dev/null 2>&1; then
  sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
else
  echo "Need sha256sum or shasum to verify the Node.js download." >&2
  exit 1
fi

if ! mkdir -p "$root/.tools" 2>/dev/null || [ ! -w "$root/.tools" ]; then
  echo "Cannot write to $root/.tools. Check the folder's permissions and free disk space, or install Node.js 22 yourself." >&2
  exit 1
fi

base=https://nodejs.org/dist/latest-v22.x
work=$(mktemp -d)
offline() {
  echo "Could not download Node.js from nodejs.org. Check the network connection or proxy settings (HTTPS_PROXY), or install Node.js 22 from https://nodejs.org and rerun." >&2
  exit 1
}
trap 'rm -rf "$work"' EXIT INT TERM

echo "Node.js 22.13+ not found. Downloading the latest Node.js 22 for $os-$arch into .tools/node ..."
fetch "$base/SHASUMS256.txt" "$work/sums" || offline
line=$(grep " node-v22\.[0-9.]*-$os-$arch\.tar\.gz\$" "$work/sums" | head -n 1)
[ -n "$line" ] || { echo "No Node.js 22 build listed for $os-$arch." >&2; exit 1; }
expected=${line%% *}
file=${line##* }
fetch "$base/$file" "$work/$file" || offline
[ "$(sha "$work/$file")" = "$expected" ] || { echo "Checksum mismatch for $file. Nothing was installed." >&2; exit 1; }

rm -rf "$dest"
mkdir -p "$dest"
tar -xzf "$work/$file" -C "$dest" --strip-components=1 || {
  rm -rf "$dest"
  echo "Could not unpack Node.js into .tools/node. Check free disk space." >&2
  exit 1
}
node_ok "$dest/bin/node" || { echo "The downloaded Node.js did not start." >&2; exit 1; }
echo "Installed Node.js $("$dest/bin/node" --version) with npm in .tools/node (this repository only)."
