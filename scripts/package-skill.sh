#!/bin/sh
# Run from any directory. Only the skill and its runtime files belong in the download.
set -eu
cd "$(dirname "$0")/.."
name=infinite-canvas-prototype
archive="$PWD/$name.zip"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/$name/assets" "$work/$name/scripts"
cp SKILL.md "$work/$name/"
cp assets/*.js assets/*.css assets/icon.svg "$work/$name/assets/"
cp scripts/inline-assets.mjs "$work/$name/scripts/"

if [ "${1-}" = --check ]; then
  unzip -q "$archive" -d "$work/check"
  diff -r "$work/$name" "$work/check/$name"
  exit
fi

(
  cd "$work"
  export TZ=UTC LC_ALL=C
  # Fixed timestamps keep unchanged downloads byte-identical.
  touch -t 200001010000 "$name/SKILL.md" "$name"/assets/* "$name"/scripts/*
  zip -qX "$name.zip" "$name/SKILL.md" "$name"/assets/* "$name"/scripts/*
)
mv "$work/$name.zip" "$archive"
