import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/inline-assets.mjs', import.meta.url));

function fixture(t, html, notes) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'focused-view-'));
  const files = { 'sample.html': html };
  if (notes !== undefined) files['feedback.md'] = notes;
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(cwd, name), text);
  const snapshot = () => fs.readdirSync(cwd).map(name => {
    const file = path.join(cwd, name);
    return [name, fs.statSync(file, { bigint: true }).mtimeNs, fs.readFileSync(file, 'utf8')];
  });
  const before = snapshot();
  t.after(() => {
    try { assert.deepEqual(snapshot(), before); }
    finally { fs.rmSync(cwd, { recursive: true, force: true }); }
  });
  function run(args, status) {
    const result = spawnSync(process.execPath, [script, '--view', 'sample.html', ...args], { cwd, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr);
    assert.equal(status ? result.stdout : result.stderr, '');
    if (status) assert.match(result.stderr, /\S/);
    return status ? result.stderr : result.stdout;
  }
  return { view: (...args) => run(args, 0), fail: (...args) => run(args, 1) };
}

const screens = [
  '<!-- <section data-screen-id="ghost"></section> -->',
  '<section data-screen-id="list" data-title="清单">',
  '  <section>Nested</section>',
  '  <button data-proto-el="save">List action</button>',
  '</section>',
  '<section data-screen-id="detail">',
  '  <button class="save-btn" data-proto-el="save">Detail action</button>',
  '</section>',
  '<section data-screen-id="about">',
  '  <h1 data-editable="About > h1">Edit this title</h1>',
  '</section>',
].join('\r\n');

test('screen index and scoped controls retain original lines without leaking adjacent screens', t => {
  const { view } = fixture(t, screens);
  const index = view();
  for (const id of ['list', 'detail', 'about']) assert.ok(index.includes(id));
  assert.doesNotMatch(index, /ghost|action|Edit this title/);
  const list = view('--screen', 'list');
  assert.match(list, /4: .*List action/);
  assert.doesNotMatch(list, /Detail action/);
  assert.match(view('--full'), /10: .*Edit this title/);
  assert.equal(view('--lines', '7'), '7: ' + screens.split('\r\n')[6] + '\n');
  assert.match(view('--element', 'list'), /references only/i);
  const save = view('--screen', 'detail', '--element', 'save');
  assert.match(save, /7: .*Detail action/);
  assert.doesNotMatch(save, /List action|Edit this title/);
});

test('renderer maps support quoted keys, shared functions and arrow wrappers', t => {
  const { view } = fixture(t, `<script>
function drawItem() {
  return mark('item-price');
}
function unrelated() { return 'other code'; }
const pages = {
  home: { title: 'Home', render: drawItem },
  'old-home': { title: 'Archive', render: () => drawItem('old') },
};
const stageId = key => 'screen-' + key;
</script>`);
  assert.match(view(), /screen-old-home/);
  for (const id of ['screen-home', 'screen-old-home']) {
    const result = view('--screen', id);
    assert.match(result, /3: .*item-price/);
    assert.doesNotMatch(result, /other code/);
  }
  assert.match(view('--element', 'item-price'), /mark\('item-price'\)/);
});

test('catalog indexes every route on a line and labels a reference without a definition', t => {
  const { view } = fixture(t, `<script>
const catalog = [
  ['Tools', [['search','Search','/search'], ['tasks','Tasks','/tasks','open']]],
];
const flow = { screen: 'tasks', target: 'cancel-only' };
</script>`);
  const index = view();
  assert.ok(index.includes('search') && index.includes('tasks'));
  assert.match(view('--screen', 'tasks'), /\/tasks/);
  assert.match(view('--element', 'cancel-only'), /references only/i);
});

test('Copy for AI merges repeated notes, scopes elements by screen and includes direct edits', t => {
  const note = n => `### #${n} · list

- Note ID: note-${n}
- Selector: List > button
- Element: save
- Feedback: private note ${n}`;
  const { view } = fixture(t, screens, [
    '## UI Prototype Annotations (For AI Coding Agent)', 'File: sample.html', note(1), note(2),
    '### Direct Edit Log (Sync to Source)', 'about · 直接编辑 · About > h1\n文案：旧文案 → 新文案',
  ].join('\n\n').replaceAll('\n', '\r\n'));
  const output = view('--notes', 'feedback.md');
  assert.equal(output.match(/List action/g)?.length, 1);
  assert.match(output, /Edit this title/);
  assert.doesNotMatch(output, /Detail action|private note|旧文案|新文案/);
});

test('unknown targets and conflicting modes fail without printing unrelated source', t => {
  const { fail } = fixture(t, screens, '## No annotations');
  for (const args of [
    ['--screen', 'missing'], ['--element', 'missing'], ['--notes', 'feedback.md'],
    ['--screen', 'list', '--lines', '1'], ['--notes', 'feedback.md', '--full'],
    ['--element', 'save', '--out', 'copy.html'], ['--element', 'save', '--element', 'other'],
  ]) assert.doesNotMatch(fail(...args), /List action|Detail action/);
  const empty = fixture(t, screens, '### #1 · list\n\n- Element:  \n- Feedback: private note');
  assert.doesNotMatch(empty.fail('--notes', 'feedback.md'), /private note|List action/);
});

test('large unindexed files do not fall back to a full dump by default', t => {
  const { view } = fixture(t, '<p>Unindexed content</p>\n'.repeat(1000));
  const output = view();
  assert.doesNotMatch(output, /Unindexed content/);
  assert.match(output, /--lines/);
  assert.ok(output.length < 1000);
  assert.match(view('--lines', '999'), /999: .*Unindexed content/);
});

test('same-line screens, comments and unrelated references cannot supply another screen’s target', t => {
  const { view, fail } = fixture(t, [
    '<!-- <button data-proto-el="removed">obsolete</button> -->',
    '<section data-screen-id="a"><button data-proto-el=save>Save</button></section>' +
    '<section data-screen-id="b"><button data-proto-el="open">Open</button></section>',
    '<script>const changes = [{screen:"a",target:"save"}];</script>',
  ].join('\n'));
  assert.match(view('--screen', 'a', '--element', 'save'), /2: .*Save/);
  assert.doesNotMatch(view('--screen', 'b'), /Save/);
  assert.doesNotMatch(view('--element', 'open'), /Save/);
  assert.match(fail('--screen', 'b', '--element', 'save'), /not found/i);
  assert.match(fail('--element', 'removed'), /not found/i);
});

test('bulk lookups flag misses, reject a wholly stale export and never expand empty targets', t => {
  const note = (n, id) => '### #' + n + ' · list\n\n- Element: ' + id + '\n- Feedback: private\n';
  const stale = note(1, 'old') + note(2, 'absent');
  assert.match(fixture(t, screens, stale).fail('--notes', 'feedback.md'), /not found/i);
  assert.match(fixture(t, screens, note(1, '')).fail('--notes', 'feedback.md'), /missing/i);
  const mixed = fixture(t, screens, stale + note(3, 'save')).view('--notes', 'feedback.md');
  assert.match(mixed, /not found.*old/i);
  assert.match(mixed, /List action/);
  assert.doesNotMatch(mixed, /private|Detail action/);
});

test('large data scripts keep line numbers, validation and legacy byte counts', t => {
  const data = '<script id="payload" type="application/octet-stream">' + 'x'.repeat(1100000) + '</script>\r\n';
  const { view } = fixture(t, data + screens);
  assert.match(view(), /3-6 list/);
  assert.match(view('--element', 'save', '--screen', 'detail'), /8: .*Detail action/);
  assert.match(view('--full'), /\[1100000 bytes\]/);
  const invalid = fixture(t, data + screens + '\n// @inline:assets/../bad.js');
  assert.match(invalid.fail('--screen', 'detail'), /invalid inline/i);
  const invalidBytes = Buffer.concat([Buffer.from(data.slice(0, 88)), Buffer.of(255), Buffer.from(data.slice(88))]);
  assert.match(fixture(t, invalidBytes).fail(), /UTF-8/);
});

test('large responses point to further source instead of silently discarding it', t => {
  const body = Array.from({ length: 2000 }, (_, i) => '<p>Line ' + i + '</p>').join('\n');
  const { view } = fixture(t, '<section data-screen-id="long">\n' + body + '\n</section>');
  const output = view('--screen', 'long');
  assert.ok(output.length < 14500);
  assert.match(output, /--lines/);
  assert.match(view('--lines', '2001'), /2001: <p>Line 1999/);
});

test('computed IDs suggest possible action sites without presenting them as a match', t => {
  const { view } = fixture(t, `<script>
function renderPage() {
  return segments("view-mode", options);
}
const pages = { home: { title: "Home", render: renderPage } };
const log = {screen:"home",target:"home-view-mode-day"};
switch (name) {
  case "view-mode": break;
}
</script>`);
  const output = view('--screen', 'home', '--element', 'home-view-mode-day');
  assert.match(output, /references only/i);
  assert.match(output, /possible action.*view-mode/i);
  assert.match(output, /3: .*segments/);
  assert.match(output, /8: .*case/);
});

test('the focus stays visible in the middle of a long minified line', t => {
  const pad = '<p>Long unrelated content</p>'.repeat(100);
  const { view } = fixture(t, '<section data-screen-id="demo">' + pad +
    '<button data-proto-el="submit-form">Submit</button>' + pad + '</section>');
  const output = view('--element', 'submit-form');
  assert.match(output, /data-proto-el="submit-form">Submit/);
  assert.ok(output.length < 2100);
});

test('discovery and annotation costs stay small as unrelated screens grow', t => {
  const pages = Array.from({ length: 120 }, (_, id) =>
    '<section data-screen-id="page-' + id + '">\n' + '<p>Unrelated screen content</p>\n'.repeat(80) +
    '<button data-proto-el="save">Save item ' + id + '</button>\n</section>');
  const { view } = fixture(t, pages.join('\n'), '### #1 · page-116\n- Element: save\n- Feedback: revise');
  const baseline = view('--full');
  const index = view(), local = view('--notes', 'feedback.md');
  assert.match(index, /page-119/);
  assert.match(local, /Save item 116/);
  assert.doesNotMatch(local, /Save item 115|Save item 117/);
  for (const output of [index, local]) assert.ok(Buffer.byteLength(output) * 100 < Buffer.byteLength(baseline));
});

test('folded payloads next to a screen preserve the original boundary columns', t => {
  const screen = '<section data-screen-id="page"><button data-proto-el="save">Needle</button></section>';
  const other = '<section data-screen-id="other">Unrelated</section>';
  for (const newline of ['', '\r\n']) {
    const { view } = fixture(t, '<script type="application/json">' + 'x'.repeat(1500) + newline + '</script>' + screen + other);
    const expected = (newline ? 2 : 1) + ': ' + screen + '\n';
    assert.equal(view('--screen', 'page'), expected);
    assert.ok(view('--screen', 'page', '--element', 'save').endsWith(expected));
  }
});

test('page-scoped lookups ignore a toolbar button with the same ID but retain generated helpers', t => {
  const { view, fail } = fixture(t, [
    '<header><button id="save">Toolbar</button></header>',
    '<section data-screen-id="list"><button data-proto-el="save">Save item</button></section>',
    '<section data-screen-id="other">Unrelated</section>',
    '<script>', "function caption() { return mark('status'); }", '</script>',
  ].join('\n'), '### #1 · list\n- Element: save\n- Feedback: update the item');
  assert.match(fail('--screen', 'other', '--element', 'save'), /not found/i);
  const target = view('--notes', 'feedback.md');
  assert.match(target, /Save item/);
  assert.doesNotMatch(target, /Toolbar|Unrelated/);
  assert.match(view('--screen', 'list', '--element', 'status'), /Shared or dynamic/);
});

test('commented-out functions, renderer entries and controls cannot replace live code', t => {
  const { view, fail } = fixture(t, [
    '<script>',
    'const state = { count: 0 };',
    'function renderHome() { return state.count + 1; }',
    'const text = "/*";',
    '/*',
    "function renderHome() { return mark('retired'); }",
    "const legacy = { old: { title: 'Old', render: renderHome } };",
    '*/',
    "const pages = { home: { title: 'Home', render: renderHome } };",
    '</script>',
  ].join('\n'));
  assert.match(view('--screen', 'home'), /3: .*state\.count/);
  assert.doesNotMatch(view(), /old|retired/);
  assert.match(fail('--element', 'retired'), /not found/i);
  assert.match(view('--logic', 'state.count'), /Possible screens.*home@9[\s\S]*Reads.*renderHome:3/);
});

test('a folded data script at end of line does not pad the host result', t => {
  for (const ending of ['\n', '\r\n']) {
    const { view } = fixture(t, [
      '<section data-screen-id="home">',
      '<p>Intro</p><script type="application/json">' + 'a'.repeat(100000) + '</script>   ',
      '<p>End</p></section>',
    ].join(ending));
    const result = view('--screen', 'home');
    assert.match(result, /2: <p>Intro<\/p> *\n3: <p>End/);
    assert.ok(result.length < 150);
  }
});

test('multiple and tagged interpolations preserve later screen and action ownership', t => {
  for (const tag of ['', 'html']) {
    const { view } = fixture(t, [
      '<script>',
      'const state = { query: "", saved: false };',
      "const screens = { list: { title: 'List', render: renderList }, detail: { title: 'Detail', render: renderDetail } };",
      'function renderList() {',
      '  return ' + tag + '`<div>${state.query}<span>${/\x27/.test(state.query) ? "a" : "b"}</span></div>`;',
      '}',
      'function renderDetail() {',
      '  state.saved = true;',
      '  return \'<button data-proto-el="save-btn">Save</button>\';',
      '}',
      '</script>',
    ].join('\n'));
    assert.match(view(), /7-10 detail/);
    assert.match(view('--screen', 'detail'), /8: .*state\.saved/);
    assert.match(view('--element', 'save-btn'), /detail · save-btn @9/);
    assert.match(view('--logic', 'renderDetail'), /Definition.*renderDetail:7/);
    assert.match(view('--logic', 'state.saved'), /Possible writes.*renderDetail:8/);
  }
});

test('leading and inline comments stay readable in the renderer without becoming lookup targets', t => {
  const { view, fail } = fixture(t, [
    '<script>',
    '/* lead */ function renderHome() {',
    "  // retired mark('legacy')",
    '  const x = 1; // default quantity',
    '  return x;',
    '}',
    "const pages = { home: { title: 'Home', render: renderHome } };",
    '</script>',
  ].join('\n'));
  assert.match(view(), /2-6 home/);
  const output = view('--screen', 'home');
  assert.match(output, /3: .*retired/);
  assert.match(output, /4: .*default quantity/);
  assert.match(output, /5: .*return x/);
  assert.match(fail('--element', 'legacy'), /not found/i);
});

test('adjacent data scripts at the end of a host line leave no padding', t => {
  const data = '<script type="application/json">' + 'x'.repeat(4000) + '</script>';
  const { view } = fixture(t, '<section data-screen-id="home">\n<p>Hi</p>' + data + data + '\n</section>');
  assert.match(view('--screen', 'home'), /2: <p>Hi<\/p>\n3: <\/section>/);
});
