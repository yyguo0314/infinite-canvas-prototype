import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const script = fileURLToPath(new URL('../scripts/inline-assets.mjs', import.meta.url));

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'prototype-init-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  function run(...args) {
    const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  }
  function ok(...args) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  return { cwd, run, ok, read: name => fs.readFileSync(path.join(cwd, name), 'utf8') };
}

test('--init wires named screens into the shared offline shell without sample business content', t => {
  const { ok, read } = fixture(t);
  const file = '运营 原型.html';
  const message = ok('--init', file, '--title', '运营中心', '--size', '390x844',
    '--group', '订单管理', '--screen', 'home=首页', '--screen', 'detail=订单详情',
    '--group', '账户管理', '--screen', 'profile=个人中心');
  ok('--check', '--require-core', file);
  const html = read(file);
  assert.doesNotMatch(html, /west-lake-walk|西湖漫步|断桥残雪|平湖秋月/);
  for (const part of ['运营中心', '订单管理', '账户管理', '390px', '844px', 'id="directory"',
    'data-view-button="canvas"', 'data-view-button="play"', 'data-review-tools', 'id="zoom"',
    'id="page-picker"', '@inline:assets/preview-hints.js', '@inline:assets/canvas-nav.js']) {
    assert.ok(html.includes(part), 'Missing ' + part);
  }
  const ranges = message.match(/--lines ([0-9,-]+)/)?.[1];
  assert.ok(ranges);
  const editSites = ok('--view', file, '--lines', ranges);
  for (const bit of ['--product-bg', '运营中心', '首页', 'Object.assign(state', 'function render()']) {
    assert.ok(editSites.includes(bit), 'Missing edit site ' + bit);
  }
  assert.doesNotMatch(editSites, /@inline|PrototypeReview|订单详情/);
  const index = ok('--view', file);
  assert.match(index, /订单管理.*账户管理/s);
  assert.match(index, /\bhome\b.*首页.*\bdetail\b.*订单详情.*\bprofile\b.*个人中心/s);
  assert.doesNotMatch(ok('--view', file, '--screen', 'detail'), /data-screen-id="(?:home|profile)"/);
});

test('--init creates independent identities and treats all user labels as text', t => {
  const { ok, read } = fixture(t);
  const ids = ['one.html', 'two.html'].map(file => {
    ok('--init', file, '--title', 'A & B </title><x-brand>',
      '--group', "Bob's </script><x-group>", '--screen', 'home=首页 "A" <x-page>');
    const html = read(file);
    assert.doesNotMatch(html, /<x-(?:brand|group|page)>/i);
    assert.match(html, /<title>A &amp; B .*&lt;x-brand.*<\/title>/);
    for (const [, code] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new Script(code);
    const id = html.match(/<html\b[^>]*\bdata-prototype-id="([^"]+)"/)?.[1];
    assert.ok(id?.trim());
    return id;
  });
  assert.notEqual(ids[0], ids[1]);
  ok('--init', 'default.html', '--title', '未分组', '--screen', 'home=首页');
  ok('--check', '--require-core', 'default.html');
  assert.match(ok('--view', 'default.html'), /\bhome\b.*首页/);
});

test('--init rejects invalid input and existing outputs without writing any files', t => {
  const { cwd, run, read } = fixture(t);
  const valid = ['--title', '产品', '--screen', 'home=首页'];
  fs.writeFileSync(path.join(cwd, 'keep.html'), 'original');
  for (const args of [
    ['keep.html', ...valid], ['new.html', '--title', '产品'], ['new.html', '--screen', 'home=首页'],
    ['new.html', ...valid, '--group', '另一组', '--screen', 'home=重复'],
    ['new.html', ...valid, '--screen', '=缺少标识'], ['new.html', ...valid, '--size', '390x0'],
    ['new.html', ...valid, '--out', 'copy.html'],
  ]) {
    const result = run('--init', ...args);
    assert.notEqual(result.status, 0, String(args));
    assert.match(result.stderr, /\S/);
    assert.deepEqual(fs.readdirSync(cwd), ['keep.html']);
    assert.equal(read('keep.html'), 'original');
  }
});
