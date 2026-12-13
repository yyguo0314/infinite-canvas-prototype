import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = fs.realpathSync(fileURLToPath(new URL('../assets/', import.meta.url))) + path.sep;
const marker = /^[ \t\uFEFF]*(?:\/\/|\/\*)[ \t]*@(?:end-)?inline:/;
const scriptEnd = /<\/script(?:[\s/>]|$)/i;
const styleEnd = /<\/style(?:[\s/>]|$)/i;

function readAsset(name, closingTag) {
  const file = path.join(assets, name);
  // Also check the resolved path so a symlink cannot escape assets/.
  if (!fs.realpathSync(file).startsWith(assets) || !fs.statSync(file).isFile()) {
    throw Error(`Invalid asset path: assets/${name}`);
  }
  const text = fs.readFileSync(file, 'utf8');
  if (closingTag.test(text)) {
    throw Error(`Unsafe HTML closing tag in assets/${name}`);
  }
  if (text.split('\n').some(line => marker.test(line))) throw Error(`Nested marker in assets/${name}`);
  return text;
}

function inlineMarkers(lines) {
  const marks = [];
  for (const [index, line] of lines.entries()) {
    if (!marker.test(line)) continue;
    const css = line.trimStart().startsWith('/*');
    const match = line.trim().match(css ? /^\/\*\s*@(end-)?inline:assets\/(\S+)\s*\*\/$/ : /^\/\/\s*@(end-)?inline:assets\/(\S+)$/);
    const name = match?.[2];
    if (!name || !/^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/.test(name) || !name.endsWith(css ? '.css' : '.js')) {
      throw Error(`Line ${index + 1}: invalid inline marker or asset path: ${line.trim()}`);
    }
    marks.push({ index, name, css, end: !!match[1] });
  }
  return marks;
}

function checkComponents(marks, differences) {
  const core = ['preferences', 'camera', 'review'];
  const components = new Set(core);
  const seen = new Set();
  for (const { name, index, end } of marks) {
    if (end) continue;
    if (seen.has(name)) differences.push(`Line ${index + 1}: duplicate inline asset: assets/${name}`);
    seen.add(name);
    if (name === 'archive.js') continue; // Optional loader with no UI or stylesheet.
    components.add(name.slice(0, name.lastIndexOf('.')));
  }
  for (const component of components) {
    for (const ext of ['css', 'js']) {
      const name = `${component}.${ext}`;
      if (!seen.has(name)) {
        differences.push(`Missing ${core.includes(component) ? 'core' : 'paired'} asset: assets/${name}`);
      }
    }
  }
}

function sync(source, check, requireCore) {
  // Keep original line endings, including the last line without a newline.
  const lines = source.split(/(?<=\n)/);
  const marks = inlineMarkers(lines);
  if (!marks.length && !requireCore) throw Error('No inline markers found');

  const output = [], differences = [];
  let cursor = 0;
  for (let i = 0; i < marks.length; i++) {
    const { index, name, css, end } = marks[i];
    const label = `Line ${index + 1}: assets/${name}`;
    if (end) throw Error(`${label}: unexpected @end-inline`);
    const next = marks[i + 1];
    const body = lines.slice(index + 1, next?.index).join('');
    const closingTag = css ? styleEnd : scriptEnd;
    const line = lines[index];
    const eol = line.endsWith('\r\n') ? '\r\n' : '\n';
    let asset = readAsset(name, closingTag).replace(/\r?\n/g, eol);
    if (asset && !asset.endsWith('\n')) asset += eol;
    output.push(lines.slice(cursor, index).join(''));

    if (next?.end) {
      if (name !== next.name || closingTag.test(body)) {
        throw Error(`${label}: expected matching @end-inline before line ${next.index + 1}`);
      }
      if (body !== asset) differences.push(`${label} is out of sync`);
      output.push(line, asset, lines[next.index]);
      cursor = next.index + 1;
      i++;
    } else {
      // Expand only an unambiguous placeholder. Never guess where stale code ends.
      const rest = body.trimStart();
      if (rest && rest.search(closingTag) !== 0) throw Error(`${label}: missing @end-inline or nested block`);
      differences.push(`${label} is missing @end-inline`);
      const close = line.replace('@inline:', '@end-inline:').replace(/^\uFEFF/, '');
      output.push(line, line.endsWith('\n') ? '' : eol, asset, close);
      cursor = index + 1;
    }
  }
  if (requireCore) checkComponents(marks, differences);
  if (check && differences.length) throw Error(differences.join('\n'));
  return output.join('') + lines.slice(cursor).join('');
}

function parseRange(value) {
  const match = /^(\d+)(?:-(\d+))?$/.exec(value);
  const first = Number(match?.[1]);
  const last = Number(match?.[2] ?? first);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first) {
    throw Error('Expected --lines N or --lines START-END with positive integers and START <= END');
  }
  return [first, last];
}

function inlineFolds(lines, offsets) {
  const marks = inlineMarkers(lines);
  const folds = [];
  for (let i = 0; i < marks.length; i += 2) {
    const { index, name, css, end } = marks[i];
    const label = `Line ${index + 1}: assets/${name}`;
    if (end) throw Error(`${label}: unexpected @end-inline`);
    const next = marks[i + 1];
    if (!next?.end) throw Error(`${label}: missing @end-inline or nested block`);
    const block = lines.slice(index, next.index + 1).join('');
    if (name !== next.name || (css ? styleEnd : scriptEnd).test(block)) {
      throw Error(`${label}: expected matching @end-inline before line ${next.index + 1}`);
    }
    const count = next.index - index + 1;
    folds.push({
      start: offsets[index], end: offsets[next.index + 1],
      summary: `[@inline:assets/${name}, ${count} lines, ${Buffer.byteLength(block)} bytes]`,
    });
  }
  return folds;
}

function scriptFolds(source) {
  // Skip comments and consume raw text as a unit, including script examples inside JS or CSS.
  const elements = /<!--[\s\S]*?-->|(<(script|style|textarea|title)(?=[\s>])(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*?)<\/\2\s*>/gi;
  const attributes = /\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  const javascript = /^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?|text\/(?:jscript|livescript))$/i;
  const folds = [];
  for (const match of source.matchAll(elements)) {
    const [block, tag, name, body] = match;
    if (name?.toLowerCase() !== 'script' || body.length <= 1024) continue;
    const attr = Array.from(tag.matchAll(attributes)).find(a => a[1].toLowerCase() === 'type');
    const type = (attr?.[2] ?? attr?.[3] ?? attr?.[4] ?? '').split(';')[0].trim();
    if (!type.includes('/') || javascript.test(type)) continue;
    folds.push({
      start: match.index, end: match.index + block.length,
      summary: `${tag.split('\n').map(s => s.trim()).join(' ')}[${Buffer.byteLength(body)} bytes]</script>`,
    });
  }
  return folds;
}

function compactUri(prefix, payload) {
  if (prefix.length + payload.length < 256) return prefix + payload;
  return `${prefix}[${Buffer.byteLength(payload)} bytes omitted]`;
}

function compactLine(line) {
  // Quoted SVGs may contain raw XML, spaces and parentheses inside the URL.
  const svg = /(["'`])(data:image\/svg\+xml(?:;[^,\s"'`]+)?,)(.*?)\1/gi;
  const uri = /\b(data:(?:[\w.+-]+\/[\w.+-]+)?(?:;[\w.+-]+(?:=[\w.+-]+)?)*,)([^\s"'`<>)]+)/gi;
  line = line.replace(svg, (_, quote, prefix, payload) => quote + compactUri(prefix, payload) + quote)
    .replace(uri, (_, prefix, payload) => compactUri(prefix, payload));
  if (line.length <= 2000) return line;
  // Count Unicode code points, but only materialize the edges of very long lines.
  let length = 0;
  for (const char of line) length++;
  if (length <= 2000) return line;
  const head = [...line.slice(0, 2000)].slice(0, 1000).join('');
  const tail = [...line.slice(-2000)].slice(-1000).join('');
  return `${head}[${length - 2000} characters omitted]${tail}`;
}

function view(source, [first, last]) {
  if (!source) return '';
  const lines = source.split(/(?<=\n)/);
  const offsets = [0];
  for (const line of lines) offsets.push(offsets.at(-1) + line.length);
  const folds = inlineFolds(lines, offsets).concat(scriptFolds(source)).sort((a, b) => a.start - b.start);
  const output = [];
  function emit(start, end, text) {
    if (end < first || start > last) return;
    const label = start === end ? start : `${start}-${end}`;
    output.push(`${label}: ${compactLine(text)}\n`);
  }

  // Walk original offsets. A multiline script can share both boundary lines with host markup.
  let next = 0;
  for (let i = 0; i < lines.length && i < last; i++) {
    let cursor = offsets[i], text = '';
    while (next < folds.length && folds[next].start < offsets[i + 1]) {
      const fold = folds[next++];
      if (fold.start < cursor) continue;
      text += source.slice(cursor, fold.start);
      cursor = fold.end;
      if (cursor <= offsets[i + 1]) {
        text += fold.summary;
      } else {
        if (text.trim()) emit(i + 1, i + 1, text);
        const start = i + 1;
        while (offsets[i + 1] < cursor) i++;
        emit(start, i + 1, fold.summary);
        text = '';
      }
    }
    text += source.slice(cursor, offsets[i + 1]).replace(/\r?\n$/, '');
    if (cursor === offsets[i] || text.trim()) emit(i + 1, i + 1, text);
  }
  return output.join('');
}

function readSource(file) {
  const bytes = fs.readFileSync(file);
  const source = bytes.toString('utf8');
  if (!bytes.equals(Buffer.from(source))) throw Error('Expected a UTF-8 HTML file');
  return source;
}

function main(args) {
  const usage = 'Usage: node scripts/inline-assets.mjs <input.html> [--out <output.html>] | --check [--require-core] <input.html> | --view <input.html> [--lines N|START-END]';
  if (args[0] === '--view') {
    const [, input, flag, value] = args;
    if (!input || input.startsWith('-') || (args.length !== 2 && (flag !== '--lines' || args.length !== 4))) {
      throw Error(usage);
    }
    const bounds = flag ? parseRange(value) : [1, Infinity];
    process.stdout.write(view(readSource(input), bounds));
    return;
  }

  const check = args[0] === '--check';
  const requireCore = check && args[1] === '--require-core';
  const inputIndex = requireCore ? 2 : check ? 1 : 0;
  const input = args[inputIndex];
  const out = !check && args[1] === '--out' && args[2];
  const expected = out ? 3 : inputIndex + 1;
  if (!input || input.startsWith('-') || args.length !== expected || (out && out.startsWith('-'))) {
    throw Error(usage);
  }
  const file = fs.realpathSync(input);
  const dest = out ? path.resolve(out) : file;
  if (out && fs.existsSync(dest) && fs.realpathSync(dest) === file) throw Error('--out must differ from the input');
  const source = readSource(file);
  const result = sync(source, check, requireCore);
  if (check || (!out && source === result)) return;

  const temp = dest + '.' + process.pid + '.tmp';
  const fd = fs.openSync(temp, 'wx', fs.statSync(file).mode);
  try {
    try { fs.writeFileSync(fd, result); }
    finally { fs.closeSync(fd); }
    fs.renameSync(temp, dest);
  } catch (error) {
    fs.unlinkSync(temp);
    throw error;
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
