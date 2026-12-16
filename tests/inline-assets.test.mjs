import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/inline-assets.mjs', import.meta.url));

function fixture(t, source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inline-assets-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'prototype.html');
  fs.writeFileSync(file, source);
  return file;
}

function run(...args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout;
}

function fails(pattern, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  for (const re of [pattern].flat()) assert.match(result.stderr, re);
}

const core = ['preferences.css', 'preferences.js', 'camera.css', 'camera.js', 'review.css', 'review.js'];

function bundled(t, names) {
  const file = fixture(t, names.map(name => name.endsWith('.css')
    ? `<style>\n/* @inline:assets/${name} */\n</style>`
    : `<script>\n// @inline:assets/${name}\n</script>`).join('\n'));
  run(file);
  return file;
}

test('--check --require-core accepts the core alone or with complete optional pairs and still checks content', t => {
  run('--check', '--require-core', bundled(t, core));
  const file = bundled(t, [...core, 'flows.css', 'flows.js']);
  run('--check', '--require-core', file);
  const stale = fs.readFileSync(file, 'utf8').replace('flows.js\n', 'flows.js\nstale\n');
  fs.writeFileSync(file, stale);
  fails(/assets\/flows\.js is out of sync/, '--check', '--require-core', file);
  assert.equal(fs.readFileSync(file, 'utf8'), stale);
});

test('archive.js is optional and script-only, with normal freshness and duplicate checks', t => {
  const file = bundled(t, [...core, 'archive.js']);
  run('--check', '--require-core', file);
  assert.match(run('--view', file), /@inline:assets\/archive\.js,/);
  const stale = fs.readFileSync(file, 'utf8').replace('archive.js\n', 'archive.js\nstale\n');
  fs.writeFileSync(file, stale);
  fails(/assets\/archive\.js is out of sync/, '--check', '--require-core', file);
  fails(/duplicate inline asset: assets\/archive\.js/, '--check', '--require-core',
    bundled(t, [...core, 'archive.js', 'archive.js']));
  fails(/Missing paired asset: assets\/flows\.css/, '--check', '--require-core',
    bundled(t, [...core, 'archive.js', 'flows.js']));
});

test('--require-core detects a deleted block that plain --check cannot see', t => {
  const file = bundled(t, core);
  const partial = fs.readFileSync(file, 'utf8').replace(
    /\/\/ @inline:assets\/review\.js\n[\s\S]*?\/\/ @end-inline:assets\/review\.js\n/, '');
  fs.writeFileSync(file, partial);
  run('--check', file);
  fails(/Missing core asset: assets\/review\.js/, '--check', '--require-core', file);
  assert.equal(fs.readFileSync(file, 'utf8'), partial);
});

test('--require-core lists every missing core asset even when no blocks remain', t => {
  fails(core.map(name => new RegExp('Missing core asset: assets/' + name.replace('.', '\\.'))),
    '--check', '--require-core', fixture(t, '<main></main>'));
});

test('--require-core reports missing optional CSS and JS together, while plain --check permits partials', t => {
  const file = bundled(t, [...core, 'flows.js', 'specs.css']);
  run('--check', file);
  fails([/Missing paired asset: assets\/flows\.css/, /Missing paired asset: assets\/specs\.js/],
    '--check', '--require-core', file);
});

test('--require-core rejects duplicate core and optional blocks only in strict mode', t => {
  const file = bundled(t, [...core, 'review.js', 'flows.css', 'flows.js', 'flows.css']);
  run('--check', file);
  fails([/duplicate inline asset: assets\/review\.js/, /duplicate inline asset: assets\/flows\.css/],
    '--check', '--require-core', file);
});

test('--require-core is only an option of --check', t => {
  const file = fixture(t, '<script>\n// @inline:assets/review.js\n</script>');
  fails(/Usage/, '--require-core', file);
  fails(/Usage/, '--view', '--require-core', file);
  fails(/Usage/, '--check', '--require-core');
  fails(/Usage/, '--check', '--require-core', file, '--out', file + '.out');
});

test('sync expands adjacent placeholders, preserves CRLF and repairs stale content', t => {
  const source = '<script>\r\n// @inline:assets/preferences.js\r\n// @inline:assets/camera.js\r\n</script>';
  const file = fixture(t, source);
  fails(/missing @end-inline/, '--check', file);
  assert.equal(fs.readFileSync(file, 'utf8'), source);
  run(file);
  const expected = source.replace(/\/\/ @inline:assets\/(.+)\r\n/g, (marker, name) => {
    const asset = fs.readFileSync(new URL('../assets/' + name, import.meta.url), 'utf8').replace(/\r?\n/g, '\r\n');
    return marker + asset + (asset.endsWith('\n') ? '' : '\r\n') + marker.replace('@inline:', '@end-inline:');
  });
  assert.equal(fs.readFileSync(file, 'utf8'), expected);
  run('--check', file);
  const stale = expected.replace('preferences.js\r\n', 'preferences.js\r\nstale\r\n');
  fs.writeFileSync(file, stale);
  fails(/Line 2: assets\/preferences.js is out of sync/, '--check', file);
  assert.equal(fs.readFileSync(file, 'utf8'), stale);
  run(file);
  assert.equal(fs.readFileSync(file, 'utf8'), expected);
});

test('--out expands CSS into a separate file and rejects the input as the destination', t => {
  const source = '<style>\n/* @inline:assets/camera.css */\n</style>\n';
  const file = fixture(t, source);
  const out = file + '.out';
  run(file, '--out', out);
  assert.match(fs.readFileSync(out, 'utf8'), /\/\* @end-inline:assets\/camera.css \*\/\n<\/style>/);
  run('--check', out);
  fails(/must differ/, file, '--out', file);
  assert.equal(fs.readFileSync(file, 'utf8'), source);
});

test('only --view accepts old prototypes without markers, preserving blank and final lines', t => {
  const file = fixture(t, '<main>\r\n\r\n  文本\r\n</main>');
  fails(/No inline markers found/, file);
  fails(/No inline markers found/, '--check', file);
  assert.equal(run('--view', file), '1: <main>\n2: \n3:   文本\n4: </main>\n');
  assert.equal(run('--view', file, '--lines', '2-3'), '2: \n3:   文本\n');
  assert.equal(run('--view', file, '--lines', '5'), '');
  assert.equal(run('--view', fixture(t, '')), '');
});

test('view folds complete JS and CSS blocks using original bytes without loading the assets', t => {
  const js = '// @inline:assets/old/app.js\r\n中文\r\n// @end-inline:assets/old/app.js\r\n';
  const css = '/* @inline:assets/old.css */\r\n/* @end-inline:assets/old.css */\r\n';
  const source = '<script>\r\n' + js + '</script><style>\r\n' + css + '</style>\r\n';
  const file = fixture(t, source);
  const before = fs.statSync(file, { bigint: true });
  const jsRow = '2-4: [@inline:assets/old/app.js, 3 lines, ' + Buffer.byteLength(js) + ' bytes]\n';
  const cssRow = '6-7: [@inline:assets/old.css, 2 lines, ' + Buffer.byteLength(css) + ' bytes]\n';
  const middle = jsRow + '5: </script><style>\n' + cssRow;
  assert.equal(run('--view', file), '1: <script>\n' + middle + '8: </style>\n');
  assert.equal(run('--view', file, '--lines', '3'), jsRow);
  assert.equal(run('--view', file, '--lines', '4-6'), middle);
  assert.equal(run('--view', file, '--lines', '8-100'), '8: </style>\n');
  assert.equal(fs.readFileSync(file, 'utf8'), source);
  const after = fs.statSync(file, { bigint: true });
  assert.equal(after.ino, before.ino);
  assert.equal(after.mtimeNs, before.mtimeNs);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['prototype.html']);
});

test('long data URIs fold in place at 256 characters, leaving attributes, CSS and short URIs', t => {
  const png = 'data:image/png;base64,';
  const svg = 'data:image/svg+xml;charset=utf-8,';
  const payload = 'A'.repeat(256 - png.length);
  const small = png + payload.slice(1);
  const encoded = '%3Csvg%3E'.repeat(50);
  const raw = "<svg xmlns='http://www.w3.org/2000/svg'>" + '中'.repeat(300) + '</svg>';
  const source = [
    '<img src="' + png + payload + '" alt="logo" data-mini="' + small + '">',
    'a{background:url(' + svg + encoded + ')} b{background:url("' + png + payload + '")}',
    '<img src="' + svg + raw + '" width="32">',
  ].join('\n');
  const summary = png + '[' + payload.length + ' bytes omitted]';
  assert.equal(run('--view', fixture(t, source)),
    '1: <img src="' + summary + '" alt="logo" data-mini="' + small + '">\n' +
    '2: a{background:url(' + svg + '[' + encoded.length + ' bytes omitted])} b{background:url("' + summary + '")}\n' +
    '3: <img src="' + svg + '[' + Buffer.byteLength(raw) + ' bytes omitted]" width="32">\n');
});

test('single-line non-JS scripts keep surrounding markup and count UTF-8 body bytes', t => {
  const body = '界'.repeat(1025);
  const small = 'x'.repeat(1024);
  const tag = '<SCRIPT title="x > y" ID="a" TYPE = "Application/Octet-Stream">';
  const other = "<script type='application/json; charset=utf-8' id='tiles'>";
  const keep = '<script type=text/plain>' + small + '</script>';
  const file = fixture(t, 'before' + tag + body + '</SCRIPT>text' + other + body + '</script>after\n' + keep);
  const summary = '[' + Buffer.byteLength(body) + ' bytes]</script>';
  assert.equal(run('--view', file), '1: before' + tag + summary + 'text' + other + summary + 'after\n2: ' + keep + '\n');
});

test('multiline data scripts retain intersecting ranges and separate adjacent host markup', t => {
  const body = '\r\n' + 'xyz'.repeat(400) + '\r\n';
  const file = fixture(t, 'top\r\n<p>a</p><script\r\n id="data" type=text/plain>' + body + '</script><b>b</b>\r\nend\r\n');
  const summary = '2-5: <script id="data" type=text/plain>[' + Buffer.byteLength(body) + ' bytes]</script>\n';
  assert.equal(run('--view', file), '1: top\n2: <p>a</p>\n' + summary + '5: <b>b</b>\n6: end\n');
  assert.equal(run('--view', file, '--lines', '4'), summary);
  assert.equal(run('--view', file, '--lines', '5-6'), summary + '5: <b>b</b>\n6: end\n');
});

test('view retains executable scripts and ignores misleading type attributes and HTML comments', t => {
  const js = 'const value = "' + 'a'.repeat(1050) + '";';
  const attrs = ['', ' type=module', ' type="text/javascript; charset=utf-8"', " type='application/javascript'",
    ' type="text/ecmascript"', ' data-type="application/json"', ' title="a type=text/plain"'];
  const lines = attrs.map(attr => '<script' + attr + '>' + js + '</script>');
  lines.push('<!-- <script type="application/json">' + js + '</script> -->');
  lines.push('<textarea><script type="text/plain">' + js + '</script></textarea>');
  lines.push('<style>div::after{content:\'<script type="text/plain">' + js + '</script>\'}</style>');
  lines.push('<script>const tag = "<script type=text/plain>";' + js + '</script>');
  assert.equal(run('--view', fixture(t, lines.join('\n'))), lines.map((s, i) => (i + 1) + ': ' + s + '\n').join(''));
});

test('view truncates only remaining long lines, preserving both ends and Unicode character counts', t => {
  const left = 'a'.repeat(999) + '🌿';
  const right = '🌍' + 'z'.repeat(999);
  const file = fixture(t, left + right + '\n' + left + '中🪴文' + right + '\nlast');
  assert.equal(run('--view', file), '1: ' + left + right + '\n2: ' + left + '[3 characters omitted]' + right + '\n3: last\n');
});

test('bad markers fail sync and view even outside the requested lines, without partial output', t => {
  const open = '// @inline:assets/camera.js\n';
  const close = '// @end-inline:assets/camera.js\n';
  for (const [block, error] of [
    [close, /Line 2: .*unexpected @end-inline/],
    [open + 'stale\n', /Line 2: .*missing @end-inline/],
    [open + 'code\n' + open + close + close, /Line 2: .*nested block/],
    [open + '// @end-inline:assets/review.js', /Line 2: .*expected matching @end-inline/],
    [open + '</script>\n' + close, /Line 2: .*expected matching @end-inline/],
    ['// @inline:assets/../camera.js', /Line 2: invalid inline marker/],
  ]) {
    const source = '<script>\n' + block;
    const file = fixture(t, source);
    fails(error, file);
    fails(error, '--view', file, '--lines', '1');
    assert.equal(fs.readFileSync(file, 'utf8'), source);
  }
});

test('invalid ranges, mixed modes and non-UTF-8 input fail without writing', t => {
  const file = fixture(t, '// @inline:assets/camera.js\n');
  for (const value of ['0', '0-1', '2-1', '2-', '-2', 'a', '1.5', '1-2-3', '9007199254740992']) {
    fails(/--lines/, '--view', file, '--lines', value);
  }
  fails(/Usage/, '--view', file, '--lines');
  fails(/Usage/, '--view', file, '--out', file + '.out');
  fails(/Usage/, '--view', '--check', file);
  fails(/Usage/, file, '--lines', '1');
  assert.equal(fs.existsSync(file + '.out'), false);
  assert.equal(fs.readFileSync(file, 'utf8'), '// @inline:assets/camera.js\n');
  fails(/UTF-8/, '--view', fixture(t, Buffer.from([0xff])));
});

test('one range query reads scattered code once in original order, including folded boundaries', t => {
  const file = fixture(t, [
    'first', '<script>', '// @inline:assets/camera.js', 'doNotRead();',
    '// @end-inline:assets/camera.js', '</script>', 'skip', 'eighth', 'ninth', 'tenth',
  ].join('\r\n'));
  const output = run('--view', file, '--lines', '9-10,1,5,3-4,8-9,10');
  assert.equal(output, run('--view', file, '--lines', '1') +
    run('--view', file, '--lines', '3') + run('--view', file, '--lines', '8-10'));
  assert.doesNotMatch(output, /doNotRead|skip/);
  for (const value of ['1,', ',2', '1,,2', '2,3-1', '2,0', '2,3.1']) {
    fails(/--lines/, '--view', file, '--lines', value);
  }
});

test('language views isolate adjacent tags, data scripts and comments sharing one line', t => {
  const file = fixture(t, '<!-- <script>phantom()</script> --><script type="application/json">{"x":"phantom"}</script>' +
    '<style>.target { color: green }</style><script type="module">function dispatch() { return 1; }</script>');
  assert.match(run('--view', file, '--logic', 'dispatch'), /Definition.*1/);
  assert.match(run('--view', file, '--styles', '.target'), /1: .*green/);
  fails(/No host/, '--view', file, '--logic', 'phantom');
  for (const flags of [['--logic', '--styles'], ['--logic', '--full'], ['--styles', '--lines'], ['--styles', ' ']]) {
    fails(/Usage/, '--view', file, ...flags);
  }
});

test('line suggestions from several style blocks can be reused directly', t => {
  const file = fixture(t, '<style>.a{color:blue}</style>\n<p>other</p>\n<style>.b{color:red}</style>');
  const output = run('--view', file, '--styles');
  const ranges = output.match(/--lines (\S+)/)[1];
  assert.equal(ranges, '1,3');
  const lines = run('--view', file, '--lines', ranges);
  assert.equal(lines, run('--view', file, '--lines', '1, 3'));
  assert.match(lines, /blue.*\n3: .*red/);
  assert.doesNotMatch(lines, /other/);
});
