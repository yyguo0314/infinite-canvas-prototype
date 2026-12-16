import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/inline-assets.mjs', import.meta.url));
function fixture(t, html) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'logic-view-'));
  const file = path.join(cwd, 'host.html');
  fs.writeFileSync(file, html);
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  return (symbol, missing = false) => {
    const args = [script, '--view', file, '--logic'];
    if (symbol) args.push(symbol);
    const result = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, missing ? 1 : 0, result.stderr);
    assert.equal(missing ? result.stdout : result.stderr, '');
    assert.equal(fs.readFileSync(file, 'utf8'), html);
    return missing ? result.stderr : result.stdout;
  };
}

const host = [
  '<style>.thing { --count: state.count; }</style>',
  '<script type="application/json">{"target":"adjust-count"}</script>',
  '<script id="not-an-action">function total() { return state.count; }',
  'const state = { count: 0, counter: 0 };',
  'const escape = text => text.replace(/[&<>"\']/g, "");',
  'function draw() {',
  '  return `<button>${total()} ${button("adjust-count")}</button>`;',
  '}',
  'function show() { return draw(); }',
  'function other(action) { return state.counter; }',
  'function action(name) {',
  '  switch (name) {',
  '    case "adjust-count":',
  '      state["count"]++;',
  '      break;',
  '  }',
  '}',
  'const pages = {',
  '  home: { title:"Home", render:show },',
  '  archive: { title:"Archive", render:show },',
  '  settings: { title:"Other", render:other }',
  '};',
  '/* function ghost() { total();',
  '  state.count = 0; } */',
  '// total()',
  'const text = "total() state.count";',
  'throw Error("This file must never run");',
  '</script>',
].join('\r\n');

test('logic overview and named callers stay scoped to host functions and include shared renderers', t => {
  const show = fixture(t, host);
  const overview = show();
  assert.match(overview, /state@4/);
  assert.match(overview, /adjust-count/);
  assert.doesNotMatch(overview, /ghost|This file/);
  const target = show('total');
  assert.match(target, /Definition.*total:3/);
  assert.match(target, /Calls \(1\).*draw:7/);
  assert.match(target, /show@9/);
  assert.match(target, /home@19 archive@20/);
  assert.doesNotMatch(target, /settings|ghost|This file/);
  assert.match(show('ghost', true), /No host/);
  assert.match(show('not-an-action', true), /No host/);
});

test('state fields distinguish initialization, reads and writes, including bracket notation', t => {
  const out = fixture(t, host)('state.count');
  assert.match(out, /Initial value \(1\).*4/);
  assert.match(out, /Reads \(1\).*total:3/);
  assert.match(out, /Possible writes \(1\).*action:14/);
  assert.match(out, /home@19 archive@20/);
  assert.doesNotMatch(out, /other|settings|counter/);
});

test('starter product state is assigned separately and dynamic keys are not literal fields', t => {
  const show = fixture(t, `<script>
const state = { view: "play", nested: { saved: false } };
Object.assign(state, {
  saved: new Set()
});
const saved = "state.saved";
state[saved] = true;
state.saved.add(1);
</script>`);
  const output = show('state.saved');
  assert.match(output, /Initial value \(1\) · 4/);
  assert.match(output, /Possible writes \(1\) · 8/);
  assert.doesNotMatch(output, /Reads|Literal/);
});

test('action queries show the literal and dispatch case, without confusing a parameter for a caller', t => {
  const out = fixture(t, host)('adjust-count');
  assert.match(out, /Literal \(1\).*draw:7/);
  assert.match(out, /Case \(1\).*action:13/);
  assert.doesNotMatch(out, /other|settings/);
});

test('recursion is bounded and large match sets carry an explicit omission count', t => {
  const show = fixture(t, [
    '<script>', 'function aa() { return bb(); }', 'function bb() { return aa(); }',
    ...Array(400).fill('aa();'), '</script>',
  ].join('\n'));
  const out = show('aa');
  assert.match(out, /bb@3/);
  assert.match(out, /Calls \(401\).*\(\+377\)/);
  assert.ok(out.length < 800);
});

test('state writes include nested assignments and collection mutations without treating comparisons as writes', t => {
  const show = fixture(t, `<script>
const state = { prefs: {} };
state.prefs.daysDraft = 3;
state.prefs[key] = !state.prefs[key];
delete state.prefs.daysDraft;
state.prefs.rows.push(row);
if (state.prefs.days === value) done();
Object.assign(state.prefs, update);
</script>`);
  const result = show('state.prefs');
  assert.match(result, /Possible writes \(5\) · 3 4 5 6 8/);
  assert.match(result, /Reads \(2\) · 4 7/);
});

test('event listeners and scheduled animation frames retain callback registration lines', t => {
  const show = fixture(t, `<script>
function refresh() {}
function start() { requestAnimationFrame(refresh); }
function bind() { view.addEventListener('pointerdown', start); }
view.removeEventListener('pointerdown', start);
</script>`);
  assert.match(show('start'), /Callback \(1\) · bind:4/);
  assert.match(show('start'), /Reference \(1\) · 5/);
  assert.match(show('refresh'), /start@3 bind@4/);
  assert.match(show('refresh'), /Callback \(1\) · start:3/);
});

test('regular expressions with quotes never hide subsequent definitions, writes or cases', t => {
  const patterns = [
    "const test = s => /'/.test(s);",
    'const test = s => /"/.test(s);',
    'const test = s => /\x60/.test(s);',
    "if (s && /'/.test(s)) log(s);",
    'const test = s || /\x60/.test(s);',
    "const pats = [/'/g];",
    'const result = value / state.divisor / 2;',
  ];
  for (const pattern of patterns) {
    const show = fixture(t, [
      '<script>', 'const state = { count: 0 };', pattern,
      'function update() { state.count++; }',
      'switch (key) { case "add": update(); }', '</script>',
    ].join('\n'));
    assert.match(show('update'), /Definition.*update:4/);
    assert.match(show('state.count'), /Possible writes.*update:4/);
    assert.match(show('add'), /Case \(1\).*5/);
    if (pattern.includes('divisor')) assert.match(show('state.divisor'), /Reads.*3/);
  }
});

test('only escaped newlines continue quoted strings and template expressions remain visible', t => {
  const show = fixture(t, [
    '<script>', 'const label = "text\\', 'state.fake";',
    'const tpl = `multiline', 'state.fake ${state.count}`;',
    "const unfinished = 'broken",
    'function update() { state.count++; }', '</script>',
  ].join('\r\n'));
  assert.match(show('state.fake', true), /No host/);
  assert.match(show('state.count'), /Reads.*5/);
  assert.match(show('update'), /Definition.*update:7/);
});

test('multiple case labels on the same line keep their action names and locations', t => {
  const show = fixture(t, '<script>\nswitch (x) { case "add": case "edit": break; }\n</script>');
  assert.match(show(), /2 cases[\s\S]*add edit/);
  for (const name of ['add', 'edit']) assert.match(show(name), /Case \(1\) · 2/);
});

test('adjacent template expressions keep reads separate from increments and quote regexes', t => {
  const show = fixture(t, [
    '<script>',
    'const caption = `${state.count}${--n}`;',
    'const status = html`${/\x27/.test(s)}`;',
    'function later() { state.done = true; }',
    '</script>',
  ].join('\n'));
  assert.match(show('state.count'), /Reads.*2/);
  assert.doesNotMatch(show('state.count'), /Possible writes/);
  assert.match(show('state.done'), /Possible writes.*later:4/);
});

test('division after a value does not hide reads or consume a line comment', t => {
  const show = fixture(t, [
    '<script>',
    'const a = "10" / state.divisor + "20" / 2;',
    'const b = "10" / 2; // state.secret = 1',
    'const c = state.in / state.total; // state.secret = 2',
    'const d = i++ / 2; // comment with a `',
    'function after() { state.done = true; }',
    '</script>',
  ].join('\n'));
  assert.match(show('state.divisor'), /Reads.*2/);
  assert.match(show('state.total'), /Reads.*4/);
  assert.match(show('state.secret', true), /No host/);
  assert.match(show('state.done'), /Possible writes.*after:6/);
});

test('a regex may begin the body of a conditional without braces', t => {
  const show = fixture(t, [
    '<script>',
    'if (ok) /`/.test(s);',
    'function after() { state.done = true; }',
    '</script>',
  ].join('\n'));
  assert.match(show('state.done'), /Possible writes.*after:3/);
});
