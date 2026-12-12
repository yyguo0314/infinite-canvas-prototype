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

function sync(source, check) {
  // Keep original line endings, including the last line without a newline.
  const lines = source.split(/(?<=\n)/);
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
  if (!marks.length) throw Error('No inline markers found');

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
  if (check && differences.length) throw Error(differences.join('\n'));
  return output.join('') + lines.slice(cursor).join('');
}

function main(args) {
  const check = args[0] === '--check';
  const input = args[check ? 1 : 0];
  const out = !check && args[1] === '--out' && args[2];
  const expected = check ? 2 : out ? 3 : 1;
  if (!input || input.startsWith('-') || args.length !== expected || (out && out.startsWith('-'))) {
    throw Error('Usage: node scripts/inline-assets.mjs <input.html> [--out <output.html>] | --check <input.html>');
  }
  const file = fs.realpathSync(input);
  const dest = out ? path.resolve(out) : file;
  if (out && fs.existsSync(dest) && fs.realpathSync(dest) === file) throw Error('--out must differ from the input');
  const bytes = fs.readFileSync(file);
  const source = bytes.toString('utf8');
  if (!bytes.equals(Buffer.from(source))) throw Error('Expected a UTF-8 HTML file');
  const result = sync(source, check);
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
