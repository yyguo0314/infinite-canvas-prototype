#!/bin/sh
# Run from any directory. Only the skill and its runtime files belong in the download.
set -eu
cd "$(dirname "$0")/.."
name=infinite-canvas-prototype
archive="$PWD/$name.zip"

if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != --check ]; }; then
  echo "Usage: sh scripts/package-skill.sh [--check]" >&2
  exit 2
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
package="$work/expected/$name"
mkdir -p "$package/assets" "$package/scripts"
cp SKILL.md "$package/"
cp assets/*.js assets/*.css assets/icon.svg "$package/assets/"
cp scripts/inline-assets.mjs "$package/scripts/"

if [ "${1-}" = --check ]; then
  unzip -qo "$archive" -d "$work/actual"
  diff -r "$work/expected" "$work/actual"
  # Exercise the packaged bundler with the components referenced by the skill.
  cd "$work/actual/$name"
  node --input-type=module > "$work/check.html" <<'NODE'
import { readFileSync } from 'node:fs';
const links = readFileSync('SKILL.md', 'utf8').matchAll(/\]\((assets\/[^)]+\.(?:css|js))\)/g);
for (const [, file] of links) {
  if (file.endsWith('.css')) console.log(`<style>\n/* @inline:${file} */\n</style>`);
  else console.log(`<script>\n// @inline:${file}\n</script>`);
}
NODE
  node scripts/inline-assets.mjs "$work/check.html"
  node scripts/inline-assets.mjs --check "$work/check.html"
  exit
fi

(
  cd "$work/expected"
  export TZ=UTC LC_ALL=C
  # Normalize timestamps, permissions and file order across checkouts.
  chmod 644 "$name/SKILL.md" "$name"/assets/* "$name"/scripts/*
  touch -t 200001010000 "$name/SKILL.md" "$name"/assets/* "$name"/scripts/*
  zip -qX "$work/$name.zip" "$name/SKILL.md" "$name"/assets/* "$name"/scripts/*
)
mv "$work/$name.zip" "$archive"
