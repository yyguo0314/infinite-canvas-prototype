import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/inline-assets.mjs', import.meta.url));

function fixture(t, source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'style-view-'));
  const file = path.join(dir, 'sample.html');
  fs.writeFileSync(file, source);
  const stamp = fs.statSync(file, { bigint: true }).mtimeNs;
  t.after(() => {
    try {
      assert.deepEqual(fs.readdirSync(dir), ['sample.html']);
      assert.equal(fs.statSync(file, { bigint: true }).mtimeNs, stamp);
      assert.equal(fs.readFileSync(file, 'utf8'), source);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  return (...args) => {
    const result = spawnSync(process.execPath, [script, '--view', file, '--styles', ...args], { encoding: 'utf8' });
    assert.ifError(result.error);
    if (result.status !== 0) {
      assert.equal(result.stdout, '');
      throw Error(result.stderr);
    }
    assert.equal(result.stderr, '');
    return result.stdout;
  };
}

const page = [
  '<!-- <style>.ghost{color:red}</style> -->',
  '<script>const str = "<style>.ghost{color:red}</style>";</script><style>',
  '/* @inline:assets/review.css */',
  '.ghost { --accent: red }',
  '/* @end-inline:assets/review.css */',
  '/* .ghost { --accent: red }',
  '   .ghost { color: green } */',
  ':root {',
  '  --accent: #AABBCC; --accent-muted: #aabbcc80;',
  '  --primary: var(--accent);',
  '}',
  '.card { color: var(--primary); padding: 2px; } .card-row { background-color: var(--accent-muted); }',
  '@media (max-width: 640px) {',
  '  .card:hover { color: var(--accent); content: "a; }"; }',
  '}',
  '</style><style media="print">[data-tone="bold"] { --accent: #123; }</style>',
  '<textarea><style>.ghost{color:red}</style></textarea>',
].join('\r\n');

test('styles index reports host variable scopes and ignores comments, embedded code and managed CSS', t => {
  const styles = fixture(t, page);
  const result = styles();
  assert.match(result, /4 variable definitions/);
  assert.match(result, /9: --accent: #AABBCC/);
  assert.match(result, /@media print/);
  assert.doesNotMatch(result, /ghost|red\b/);
  assert.throws(() => styles('.ghost'), /No matching/);
});

test('CSS variable queries include definitions and direct uses without similarly named variables', t => {
  const styles = fixture(t, page);
  const result = styles('--accent');
  assert.match(result, /:root .*--accent: #AABBCC/);
  assert.match(result, /--primary: var\(--accent\)/);
  assert.match(result, /14: @media \(max-width: 640px\).*\.card:hover/);
  assert.match(result, /16: @media print.*--accent: #123/);
  assert.doesNotMatch(result, /accent-muted|ghost|padding/);
  assert.throws(() => styles('--absent'), /No matching/);
});

test('selector, property and hexadecimal color searches keep each rule in scope', t => {
  const styles = fixture(t, page);
  const selector = styles('.card');
  assert.match(selector, /12: \.card .*padding: 2px/);
  assert.match(selector, /14: .*\.card:hover .*content: "a; }"/);
  assert.doesNotMatch(selector, /card-row/);
  assert.doesNotMatch(styles('color'), /background-color|padding|content:/);
  const color = styles('#aabbcc');
  assert.match(color, /9: :root .*--accent: #AABBCC/);
  assert.doesNotMatch(color, /#aabbcc80/);
});

test('style output is bounded and points to original lines for large matches', t => {
  const image = 'data:image/png;base64,' + 'Z'.repeat(20000);
  const css = Array.from({ length: 1200 }, (_, n) => '.box-' + n + '{border-radius:12px}').join('\n');
  const styles = fixture(t, '<style>.hero { background: url("' + image + '"); }\n' + css + '</style>');
  assert.doesNotMatch(styles('.hero'), /ZZZZ/);
  const result = styles('border-radius');
  assert.ok(result.length < 6500);
  assert.match(result, /1200 matching rules/);
  assert.match(result, /--lines \d+/);
});

test('absent styles, mixed queries and invalid managed markers cannot dump the file', t => {
  const styles = fixture(t, '<div style="color:red">Private text</div>');
  assert.match(styles(), /No host CSS/);
  assert.throws(() => styles('.card'), /No matching/);
  assert.throws(() => styles('--full'), /Usage/);
  assert.throws(() => styles('--screen', 'list'), /Usage/);
  assert.throws(() => fixture(t, page + '\n// @inline:assets/../bad.js')('.card'), /invalid inline/i);
});

test('data URLs fold independently without hiding following layers, fallback colors or variables', t => {
  const styles = fixture(t, `<style>
.hero { background: url("data:image/svg+xml,<svg>(x)</svg>") no-repeat, #183d3a; }
.panel { background: url(data:image/png;base64,AAAA), url('data:image/gif;base64,BBBB'), var(--surface); }
</style>`);
  assert.match(styles(), /#183d3a ×1/);
  assert.match(styles('#183d3a'), /url\(…\) no-repeat, #183d3a/);
  assert.match(styles('--surface'), /url\(…\), url\(…\), var\(--surface\)/);
  assert.doesNotMatch(styles('background'), /AAAA|BBBB|<svg>/);
});

test('nested rules keep the outermost source ranges and selector positions', t => {
  const styles = fixture(t, `<style>
.outer {
  background: #112233;
  padding: 12px;
  .inner { color: #445566; }
}
</style>`);
  const result = styles();
  assert.match(result, /--lines 2-6/);
  assert.match(result, /\.outer @2/);
  assert.match(result, /\.inner @5/);
});
