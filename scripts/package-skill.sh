#!/bin/sh
# Run from any directory. Only the skill and its runtime files belong in the download.
set -eu
cd "$(dirname "$0")/.."
name=prototype-design
archive="$PWD/$name.zip"

if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != --check ]; }; then
  echo "Usage: sh scripts/package-skill.sh [--check]" >&2
  exit 2
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
package="$work/expected/$name"
mkdir -p "$package/assets" "$package/references" "$package/scripts" "$package/templates"
cp SKILL.md "$package/"
cp assets/*.js assets/*.css assets/icon.svg "$package/assets/"
cp references/*.md "$package/references/"
cp scripts/inline-assets.mjs scripts/init.mjs scripts/style-view.mjs scripts/logic-view.mjs "$package/scripts/"
cp templates/*.html "$package/templates/"

if [ "${1-}" = --check ]; then
  unzip -qo "$archive" -d "$work/actual"
  diff -r "$work/expected" "$work/actual"
  # Resolve links from each document inside the extracted package, including on
  # case-insensitive filesystems. Multiple references need just one test block.
  cd "$work/actual/$name"
  node --input-type=module > "$work/check.html" <<'NODE'
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

function* links(doc) {
  // Ignore code examples. Include inline links, images and reference definitions.
  const markdown = readFileSync(doc, 'utf8')
    .replace(/^ *(`{3,}|~{3,}).*\n[\s\S]*?^ *\1 *$/gm, '')
    .replace(/`[^`\n]*`/g, '');
  const destinations = /(?:\]\(|^ {0,3}\[[^\]\n]+\]:)\s*(?:<([^>\n]+)>|((?:[^\s()]|\([^()\s]*\))+))/gm;
  for (const [, angle, plain] of markdown.matchAll(destinations)) yield angle || plain;
  const html = /<(?:a|img)\b[^>]*?\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  for (const [, target] of markdown.matchAll(html)) yield target;
}

const files = new Set(['SKILL.md']);
for (const dir of ['assets', 'references', 'scripts', 'templates']) {
  for (const name of readdirSync(dir)) files.add(join(dir, name));
}
const referenced = new Set();
const problems = [];
for (const doc of files) {
  if (!doc.endsWith('.md')) continue;
  for (const link of links(doc)) {
    const target = link.split(/[?#]/, 1)[0];
    if (!target || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target)) continue;
    const path = decodeURIComponent(target);
    const file = path.startsWith('/') ? path : join(dirname(doc), path);
    if (!files.has(file)) problems.push(`${doc}: missing package link target: ${target}`);
    else referenced.add(file);
  }
}
for (const file of files) {
  if (!/^assets\/.*\.(css|js)$/.test(file)) continue;
  if (!referenced.has(file)) {
    problems.push(`Unreferenced asset: ${file}`);
    continue;
  }
  if (file.endsWith('.css')) console.log(`<style>\n/* @inline:${file} */\n</style>`);
  else console.log(`<script>\n// @inline:${file}\n</script>`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
NODE
  node scripts/inline-assets.mjs "$work/check.html"
  node scripts/inline-assets.mjs --check --require-core "$work/check.html"
  node scripts/inline-assets.mjs --view "$work/check.html" --full > "$work/view.txt"
  for file in assets/*.css assets/*.js; do
    grep -Fq "[@inline:$file," "$work/view.txt" || { echo "Missing --view fold: $file" >&2; exit 1; }
  done
  node scripts/inline-assets.mjs templates/starter.html --out "$work/starter.html"
  node scripts/inline-assets.mjs --check --require-core "$work/starter.html"
  node scripts/inline-assets.mjs --view "$work/starter.html" --full > "$work/starter.txt"
  node scripts/inline-assets.mjs --view "$work/starter.html" > "$work/index.txt"
  grep -q ' detail ' "$work/index.txt"
  node scripts/inline-assets.mjs --view "$work/starter.html" --screen detail --element save > "$work/target.txt"
  grep -q 'data-proto-el="save"' "$work/target.txt"
  node scripts/inline-assets.mjs --init "$work/new.html" --title Test --screen home=Home --screen detail=Detail > "$work/init.txt"
  node scripts/inline-assets.mjs --check --require-core "$work/new.html"
  node scripts/inline-assets.mjs --view "$work/new.html" --styles --product-bg > "$work/styles.txt"
  grep -q -e '--product-bg' "$work/styles.txt"
  node scripts/inline-assets.mjs --view "$work/new.html" --logic locate > "$work/logic.txt"
  grep -q 'locate' "$work/logic.txt"
  # Strict mode checks pairing, but cannot detect a wholly missing optional pair.
  for component in canvas-nav preview-hints; do
    grep -Fq "[@inline:assets/$component.js," "$work/starter.txt" || { echo "Missing starter component: $component" >&2; exit 1; }
  done
  if grep -Fq '[@inline:assets/archive.js,' "$work/starter.txt"; then
    echo "Keep the archive reader opt-in" >&2
    exit 1
  fi
  exit
fi

(
  cd "$work/expected"
  export TZ=UTC LC_ALL=C
  # Normalize timestamps, permissions and file order across checkouts.
  set -- "$name/SKILL.md" "$name"/assets/* "$name"/references/* "$name"/scripts/* "$name"/templates/*
  chmod 644 "$@"
  touch -t 200001010000 "$@"
  zip -qX "$work/$name.zip" "$@"
)
mv "$work/$name.zip" "$archive"
