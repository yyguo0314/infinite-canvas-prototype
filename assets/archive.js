// Optional gzip reader. Inline once before the host starts loading embedded data.
window.PrototypeArchive = (() => {
  function decode64(text) {
    return Uint8Array.fromBase64 ? Uint8Array.fromBase64(text) :
      Uint8Array.from(atob(text), char => char.charCodeAt(0));
  }

  // These functions run unchanged in the worker and on the local retry.
  async function prepare({ blob, bundle }, send) {
    const data = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).json();
    if (!bundle) return { json: data };

    const record = value => value && typeof value === 'object' && !Array.isArray(value);
    if (!Array.isArray(data) || data.length !== 4) throw Error('Invalid archive layout');
    const [entry, css, modules, files] = data;
    if (typeof entry !== 'string' || !entry || typeof css !== 'string' ||
        !record(modules) || !Object.hasOwn(modules, entry) || !record(files)) {
      throw Error('Invalid archive entry, stylesheet or resource maps');
    }

    // Send Blob handles as they become ready. Only sources that need the
    // document's final asset URLs have to cross the worker boundary as text.
    const pending = [];
    for (const [kind, items] of [['files', files], ['modules', modules]]) {
      let batch = [];
      for (const [name, value] of Object.entries(items)) {
        if (kind === 'files') {
          if (!Array.isArray(value) || typeof value[0] !== 'string' || typeof value[1] !== 'string' ||
              (value.length !== 2 && (value.length !== 3 || typeof value[2] !== 'boolean'))) {
            throw Error('Invalid archive file: ' + name);
          }
          const [type, content, plain] = value;
          batch.push([name, new Blob([plain ? content : decode64(content)], { type })]);
        } else {
          if (typeof value !== 'string') throw Error('Invalid archive module: ' + name);
          if (value.includes('/assets/')) {
            pending.push([name, value]);
            continue;
          }
          batch.push([name, new Blob([value], { type: 'text/javascript' })]);
        }
        if (batch.length === 64) {
          send({ kind, batch });
          batch = [];
        }
      }
      if (batch.length) send({ kind, batch });
    }
    return { entry, css, pending, fileCount: Object.keys(files).length, moduleCount: Object.keys(modules).length };
  }

  async function onRequest({ data }) {
    try {
      const result = await prepare(data, message => self.postMessage(message));
      self.postMessage({ result });
    } catch {
      self.postMessage(null);
    }
  }

  async function background(request, receive, timeoutMs) {
    // Only library code belongs in the script. The archive travels as data.
    const source = [decode64, prepare, 'self.onmessage = ' + onRequest].join('\n');
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    let worker, timer;
    try {
      worker = new Worker(url);
      return await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          try {
            if (data?.result) resolve(data.result);
            else receive(data);
          } catch (error) {
            reject(error);
          }
        };
        worker.onerror = event => { event.preventDefault(); reject(Error('Archive worker failed')); };
        worker.onmessageerror = () => reject(Error('Unreadable archive message'));
        timer = setTimeout(() => reject(Error('Archive worker timed out')), timeoutMs);
        worker.postMessage(request);
      });
    } finally {
      clearTimeout(timer);
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
  }

  async function load(input, bundle, { importPrefix = '', worker = true, timeoutMs = 4000 } = {}) {
    const blob = input instanceof Blob ? input : new Blob([typeof input === 'string' ? decode64(input) : input]);
    const request = { blob, bundle };
    const urls = [];
    function register(part) {
      const url = URL.createObjectURL(part);
      urls.push(url);
      return url;
    }
    function dispose() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.length = 0;
    }

    async function attempt(inWorker) {
      const imports = Object.create(null), fileMap = Object.create(null);
      function receive(message) {
        const { kind, batch } = message || {};
        if (!bundle || (kind !== 'files' && kind !== 'modules') || !Array.isArray(batch)) {
          throw Error('Invalid archive batch');
        }
        const target = kind === 'files' ? fileMap : imports;
        for (const [name, part] of batch) {
          const key = kind === 'files' ? name : importPrefix + name;
          if (typeof name !== 'string' || Object.hasOwn(target, key) || !(part instanceof Blob)) {
            throw Error('Invalid or duplicate archive resource');
          }
          target[key] = register(part);
        }
      }
      const result = inWorker ? await background(request, receive, timeoutMs) : await prepare(request, receive);
      if (!bundle) {
        if (!Object.hasOwn(result, 'json')) throw Error('Missing JSON result');
        return result.json;
      }
      const { entry, css, pending, fileCount, moduleCount } = result;
      if (typeof entry !== 'string' || typeof css !== 'string' || !Array.isArray(pending) ||
          Object.keys(fileMap).length !== fileCount || Object.keys(imports).length + pending.length !== moduleCount) {
        throw Error('Incomplete archive');
      }
      // Match whole root-relative paths. Leave external URLs and unknown
      // queries intact, and keep fragments such as SVG symbol references.
      const path = /(^|["'`(\s])(\/assets\/[^"'`\s()?#]+)(?:\?t=\d+)?(?=$|["'`)\s#])/g;
      const rebase = text => text.replace(path,
        (match, before, key) => Object.hasOwn(fileMap, key) ? before + fileMap[key] : match);
      for (const [name, text] of pending) {
        if (typeof name !== 'string' || Object.hasOwn(imports, importPrefix + name)) throw Error('Invalid archive module');
        imports[importPrefix + name] = register(new Blob([rebase(text)], { type: 'text/javascript' }));
      }
      if (!Object.hasOwn(imports, importPrefix + entry)) throw Error('Missing entry module');
      const styles = register(new Blob([rebase(css)], { type: 'text/css' }));
      return { entry, styles, imports, fileMap, dispose };
    }

    if (worker && typeof Worker === 'function') {
      try {
        return await attempt(true);
      } catch {
        dispose();
      }
    }
    // No transferable buffer was detached. Retry once, surfacing local errors.
    try {
      return await attempt(false);
    } catch (error) {
      dispose();
      throw error;
    }
  }

  return {
    json: (input, options) => load(input, false, options),
    unpack: (input, options) => load(input, true, options)
  };
})();
