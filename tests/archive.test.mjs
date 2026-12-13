import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const script = readFileSync(new URL('../assets/archive.js', import.meta.url), 'utf8');
const compress = value => gzipSync(JSON.stringify(value));

// Run the actual generated worker source in a separate realm. Count local
// inflations so a broken worker cannot pass by silently falling back.
function browser(fault) {
  const urls = new Map();
  const calls = { started: 0, stopped: 0, local: 0 };
  let next = 0;
  const URL = {
    createObjectURL(blob) {
      const url = 'blob:test/' + ++next;
      urls.set(url, blob);
      return url;
    },
    revokeObjectURL(url) { urls.delete(url); }
  };
  const globals = { Blob, Uint8Array, ArrayBuffer, atob, Response, DecompressionStream };
  class Worker {
    constructor(url) {
      if (fault === 'denied') throw new Error('Worker blocked');
      calls.started++;
      this.script = urls.get(url);
    }
    async postMessage(data) {
      if (fault === 'timeout') return;
      const scope = { ...globals, postMessage: message => {
        if (this.closed) return;
        if (fault === 'missing batch' && message?.kind === 'files') return;
        this.onmessage({ data: structuredClone(message) });
        if (fault === 'partial' && message?.kind === 'files') this.onmessageerror();
      } };
      scope.self = scope;
      runInNewContext(await this.script.text(), scope);
      await scope.onmessage({ data: structuredClone(data) });
    }
    terminate() { this.closed = true; calls.stopped++; }
  }
  const page = { ...globals, Worker, URL, setTimeout, clearTimeout,
    DecompressionStream: class extends DecompressionStream {
      constructor(format) { super(format); calls.local++; }
    }
  };
  page.window = page;
  runInNewContext(script, page);
  return { api: page.PrototypeArchive, calls, urls };
}

test('JSON accepts base64 and byte inputs, including a null worker result', async () => {
  const { api, calls, urls } = browser();
  assert.deepEqual(await api.json(compress({ label: '首页' }).toString('base64')), { label: '首页' });
  assert.equal(await api.json(Uint8Array.from(compress(null)).buffer), null);
  assert.deepEqual(calls, { started: 2, stopped: 2, local: 0 });
  assert.equal(urls.size, 0);
});

function bundle() {
  const modules = { 'main.js': 'export default "/assets/icon.bin?t=123"' };
  for (let i = 0; i < 70; i++) modules[i + '.js'] = 'export default ' + i;
  return compress(['main.js', 'a{background:url(/assets/icon.bin)}', modules, {
    '/assets/icon.bin': ['application/octet-stream', 'AP8='],
    'label.txt': ['text/plain', '首页', true]
  }]);
}

for (const worker of [true, false]) {
  test(`bundle URLs survive loading until disposal (worker=${worker})`, async () => {
    const { api, calls, urls } = browser();
    const result = await api.unpack(new Blob([bundle()]), { importPrefix: 'demo/', worker });
    assert.equal(calls.started, Number(worker));
    assert.equal(calls.stopped, calls.started);
    assert.equal(calls.local, Number(!worker));
    const { entry, imports, fileMap, styles } = result;
    assert.equal(entry, 'main.js');
    assert.equal(Object.keys(imports).length, 71);
    assert.equal(urls.size, 74);
    const icon = fileMap['/assets/icon.bin'];
    assert.deepEqual(new Uint8Array(await urls.get(icon).arrayBuffer()), Uint8Array.of(0, 255));
    assert.equal(await urls.get(fileMap['label.txt']).text(), '首页');
    assert.equal(await urls.get(styles).text(), 'a{background:url(' + icon + ')}');
    assert.equal(await urls.get(imports['demo/main.js']).text(), 'export default "' + icon + '"');
    assert.equal(await urls.get(imports['demo/69.js']).text(), 'export default 69');
    result.dispose();
    result.dispose();
    assert.equal(urls.size, 0);
  });
}

test('only whole bundled paths are rewritten, with URL fragments preserved', async () => {
  const { api, urls } = browser();
  const key = '/assets/图标.svg';
  const untouched = ['https://example.org' + key, '/other' + key, key + '.bak', key + '?v=1'];
  const css = 'a{mask:url(' + key + '#check)}';
  const source = 'export default ' + JSON.stringify([key + '?t=7', ...untouched]);
  const result = await api.unpack(compress(['main', css, { main: source }, {
    [key]: ['image/svg+xml', '<svg/>', true]
  }]));
  const url = result.fileMap[key];
  assert.equal(await urls.get(result.styles).text(), 'a{mask:url(' + url + '#check)}');
  assert.equal(await urls.get(result.imports.main).text(), 'export default ' + JSON.stringify([url, ...untouched]));
  result.dispose();
});

for (const fault of ['denied', 'timeout', 'partial', 'missing batch']) {
  test(`worker failure (${fault}) retries locally once and releases temporary URLs`, async () => {
    const { api, calls, urls } = browser(fault);
    const input = bundle();
    const original = Buffer.from(input);
    const result = await api.unpack(input, { timeoutMs: fault === 'timeout' ? 10 : 4000 });
    assert.equal(calls.local, 1);
    assert.equal(calls.started, fault === 'denied' ? 0 : 1);
    assert.equal(calls.stopped, calls.started);
    assert.deepEqual(input, original);
    assert.ok(urls.has(result.imports[result.entry]));
    result.dispose();
    assert.equal(urls.size, 0);
  });
}

test('bad gzip and invalid bundles reject without leaking URLs', async () => {
  const { api, calls, urls } = browser();
  await assert.rejects(api.json(new Uint8Array([1, 2, 3])));
  await assert.rejects(api.unpack(compress(['missing.js', '', {}, {}])));
  // Files have already been registered when module validation fails.
  await assert.rejects(api.unpack(compress(['main', '', { main: 1 }, { img: ['image/png', 'AA=='] }])));
  assert.equal(calls.stopped, calls.started);
  assert.equal(urls.size, 0);
});
