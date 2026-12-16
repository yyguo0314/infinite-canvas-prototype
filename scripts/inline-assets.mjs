import fs from 'node:fs';
import { isUtf8 } from 'node:buffer';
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

// Keep the original terminators. indexOf skips long embedded payloads in native code.
function sourceLines(source) {
  const lines = [];
  let start = 0, end;
  while ((end = source.indexOf('\n', start)) !== -1) {
    lines.push(source.slice(start, ++end));
    start = end;
  }
  if (start < source.length) lines.push(source.slice(start));
  return lines;
}

function sync(source, check, requireCore) {
  const lines = sourceLines(source);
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
  const match = /^(\d+)(?:-(\d+))?$/.exec(value.trim());
  const first = Number(match?.[1]);
  const last = Number(match?.[2] ?? first);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first) {
    throw Error('Expected --lines N or --lines START-END with positive integers and START <= END');
  }
  return [first, last];
}

function inlineFolds(source, lines, offsets) {
  const marks = inlineMarkers(lines);
  const folds = [];
  for (let i = 0; i < marks.length; i += 2) {
    const { index, name, css, end } = marks[i];
    const label = `Line ${index + 1}: assets/${name}`;
    if (end) throw Error(`${label}: unexpected @end-inline`);
    const next = marks[i + 1];
    if (!next?.end) throw Error(`${label}: missing @end-inline or nested block`);
    const block = source.slice(offsets[index], offsets[next.index + 1]);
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

function scriptFolds(source, markup) {
  // Skip comments and consume raw text as a unit, including script examples inside JS or CSS.
  const elements = /<!--[\s\S]*?-->|(<(script|style|textarea|title)(?=[\s>])(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*?)<\/\2\s*>/gi;
  const attributes = /\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  const javascript = /^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?|text\/(?:jscript|livescript))$/i;
  const folds = [];
  let cursor = 0;
  for (const match of source.matchAll(elements)) {
    const [block, tag, name, body] = match;
    if (markup) {
      markup.html.push([cursor, match.index]);
      if (!name) markup.comments.push([match.index, match.index + block.length]);
      cursor = match.index + block.length;
    }
    const kind = name?.toLowerCase();
    if (kind === 'style' && markup?.kind === 'style') markup.blocks.push([match.index, cursor]);
    if (kind !== 'script' || (body.length <= 1024 && !markup)) continue;
    const attr = Array.from(tag.matchAll(attributes)).find(a => a[1].toLowerCase() === 'type');
    const type = (attr?.[2] ?? attr?.[3] ?? attr?.[4] ?? '').split(';')[0].trim();
    if (markup && markup.kind !== 'style' && (!type || /^module$/i.test(type) || javascript.test(type))) {
      const start = match.index + tag.length;
      markup.blocks.push([start, start + body.length]);
    }
    if (body.length <= 1024 || !type.includes('/') || javascript.test(type)) continue;
    folds.push({
      start: match.index, end: match.index + block.length,
      summary: `${tag.split('\n').map(s => s.trim()).join(' ')}[${Buffer.byteLength(body)} bytes]</script>`,
    });
  }
  if (markup) markup.html.push([cursor, source.length]);
  return folds;
}

function compactUri(prefix, payload) {
  if (prefix.length + payload.length < 256) return prefix + payload;
  return `${prefix}[${Buffer.byteLength(payload)} bytes omitted]`;
}

function compactLine(line, targets) {
  // Quoted SVGs may contain raw XML, spaces and parentheses inside the URL.
  const svg = /(["'`])(data:image\/svg\+xml(?:;[^,\s"'`]+)?,)(.*?)\1/gi;
  const uri = /\b(data:(?:[\w.+-]+\/[\w.+-]+)?(?:;[\w.+-]+(?:=[\w.+-]+)?)*,)([^\s"'`<>)]+)/gi;
  if (line.length >= 256 && /data:/i.test(line)) {
    line = line.replace(svg, (_, quote, prefix, payload) => quote + compactUri(prefix, payload) + quote)
      .replace(uri, (_, prefix, payload) => compactUri(prefix, payload));
  }
  if (line.length <= 2000) return line;
  // A match in a minified screen can fall between the usual head and tail.
  if (targets) {
    for (const id of targets) {
      const at = line.indexOf(id);
      if (at >= 1000 && at < line.length - 1000) {
        return '[…]' + line.slice(at - 480, at + 960) + '[…]';
      }
    }
  }
  // Count Unicode code points, but only materialize the edges of very long lines.
  let length = 0;
  for (const char of line) length++;
  if (length <= 2000) return line;
  const head = [...line.slice(0, 2000)].slice(0, 1000).join('');
  const tail = [...line.slice(-2000)].slice(-1000).join('');
  return `${head}[${length - 2000} characters omitted]${tail}`;
}

function maskComments(rows, offsets, comments) {
  let line = 1;
  for (const [start, end] of comments.sort((a, b) => a[0] - b[0])) {
    while (offsets[line] <= start) line++;
    for (let n = line; offsets[n - 1] < end; n++) {
      if (!rows[n]) continue;
      const from = Math.max(0, start - offsets[n - 1]), to = Math.min(rows[n].length, end - offsets[n - 1]);
      if (from < to) rows[n] = rows[n].slice(0, from) + ' '.repeat(to - from) + rows[n].slice(to);
    }
  }
}

// Read source declarations only. Never evaluate prototype scripts or load embedded apps.
function screenIndex(source, offsets, markup, rows, code) {
  const pages = [], functions = new Map(), groups = new Map();
  const open = [];
  let line = 1;
  for (const [start, end] of markup.html) {
    const html = source.slice(start, end);
    if (!open.length && !/data-screen-id/i.test(html)) continue;
    const tags = /<(\/?)([a-z][\w:-]*)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
    for (const m of html.matchAll(tags)) {
      const [tag, close, name] = m;
      const type = name.toLowerCase();
      while (offsets[line] <= start + m.index) line++;
      const current = open.at(-1);
      if (close) {
        if (current?.tag === type && --current.depth === 0) {
          current.end = line;
          current.to = start + m.index + tag.length - offsets[line - 1];
          open.pop();
        }
        continue;
      }
      if (!/\sdata-screen-id\s*=/i.test(tag)) {
        if (current?.tag === type && !tag.endsWith('/>')) current.depth++;
        continue;
      }
      const attrs = new Map();
      for (const a of tag.matchAll(/\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
        attrs.set(a[1].toLowerCase(), a[2] ?? a[3] ?? a[4]);
      }
      const id = attrs.get('data-screen-id');
      if (!id || id.includes('${')) continue;
      const page = { id, title: attrs.get('data-title') || attrs.get('aria-label'), line, start: line, end: line };
      page.group = attrs.get('data-group');
      page.from = start + m.index - offsets[line - 1];
      page.to = page.from + tag.length;
      pages.push(page);
      if (!tag.endsWith('/>')) {
        page.tag = type;
        page.depth = 1;
        open.push(page);
      }
    }
  }

  // Existing single-file hosts also build screens from renderer maps or route tuples.
  let prefix = '', catalog = false, collections = false, group;
  for (let n = 1; n < rows.length; n++) {
    const text = rows[n];
    if (!text || text.length > 16384 || /^\s*\/\//.test(text)) continue;
    const fn = code[n].match(/^(\s*)(?:async\s+)?function\s+([\w$]+)\s*\(/) ||
      code[n].match(/^(\s*)(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function\b|(?:\([^)]*\)|[\w$]+)\s*=>)/);
    if (fn) functions.set(fn[2], { start: n, indent: fn[1] });
    if (text.includes('stageId')) {
      const match = text.match(/\bstageId\s*=\s*\(?\w+\)?\s*=>\s*['"]([^'"]+)['"]\s*\+/);
      if (match) prefix = match[1];
    }
    if (text.includes('render') && text.includes('title')) {
      for (const entry of text.matchAll(/(?:^|[,{])\s*['"]?([\w.-]+)['"]?\s*:\s*\{([^{}]+)\}/g)) {
        const title = entry[2].match(/\btitle\s*:\s*['"]([^'"]+)['"]/);
        const render = entry[2].match(/\brender\s*:\s*(?:\([^)]*\)\s*=>\s*)?([\w$]+)/);
        if (title && render) pages.push({ id: entry[1], title: title[1], line: n, render: render[1] });
      }
    }
    if (text.includes('catalog') && /\b(?:const|var|let)\s+catalog\s*=\s*\[/.test(text)) catalog = true;
    if (text.includes('collections') && /\b(?:const|var|let)\s+collections\s*=\s*\[/.test(text)) collections = true;
    if (!catalog && !collections) continue;
    const heading = text.match(/^\s*\[\s*['"]([^'"]+)['"]\s*,\s*\[\s*(.*)/);
    if (collections && /^\s*\]/.test(text)) collections = false;
    if (heading && collections) {
      for (const item of heading[2].matchAll(/['"]([\w.-]+)['"]/g)) groups.set(item[1], heading[1]);
    }
    if (catalog) {
      if (heading) group = heading[1];
      for (const item of text.matchAll(/\[\s*['"]([\w.-]+)['"]\s*,\s*['"]([^'"]+)['"]\s*,\s*['"]\//g)) {
        pages.push({ id: item[1], title: item[2], line: n, group });
      }
      if (/\]\s*;\s*$/.test(text)) catalog = false;
    }
  }
  for (const page of pages) {
    if (!page.render) continue;
    page.group = groups.get(page.id);
    page.id = prefix + page.id;
    const fn = functions.get(page.render);
    if (!fn) continue;
    page.start = page.end = fn.start;
    if (!rows[fn.start].trimEnd().endsWith('{')) continue;
    // Stop at a matching indentation boundary, never pull in the next renderer.
    for (let n = fn.start + 1; n < rows.length; n++) {
      if (!rows[n]) continue;
      if (/^\S/.test(rows[n].slice(fn.indent.length)) && !rows[n].trimStart().startsWith('}')) break;
      page.end = n;
      if (rows[n].startsWith(fn.indent + '}')) break;
    }
  }
  return { pages, functions, offsets, scripts: markup.blocks };
}

function describeIndex({ pages }, size) {
  if (!pages.length) return 'No static screen index (' + size + ' lines). Use --lines START-END or --full.\n';
  const result = [pages.length + ' screens · source lines'];
  let last;
  for (const page of pages) {
    if (page.group !== last?.group && page.group) result.push('[' + page.group + ']');
    if (page.line === last?.line && !page.start && !last.start) {
      result[result.length - 1] += ' ' + page.id;
    } else {
      const loc = page.start ? page.start + (page.end > page.start ? '-' + page.end : '') : page.line;
      result.push(loc + ' ' + page.id + (page.start && page.title ? ' ' + page.title : ''));
    }
    last = page;
  }
  return result.join('\n') + '\n';
}

function noteTargets(text) {
  const targets = new Map();
  let screen, direct = false;
  function add(screen, element) {
    if (!element || !screen.trim()) throw Error('Missing screen or element in feedback');
    targets.set(JSON.stringify([screen, element]), { screen, element });
  }
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('### Direct Edit Log')) direct = true;
    const heading = line.match(/^### #\d+\s+·\s+(.+?)\s*$/);
    if (heading) screen = heading[1];
    else if (line.startsWith('- Feedback:')) screen = undefined;
    else if (screen && line.startsWith('- Element:')) {
      add(screen, line.slice('- Element:'.length).trim());
      screen = undefined;
    } else if (direct) {
      const edit = line.match(/^(.+?) · (?:直接编辑|Direct edit) · (.+)$/);
      if (edit) add(edit[1], edit[2]);
    }
  }
  if (!targets.size) throw Error('No screen and element pairs in the AI feedback export');
  return [...targets.values()];
}

// Scan host lines once for all review targets. A quoted reference in a flow or
// changelog is not proof that a control exists.
function elementLocations(rows, { pages, offsets, scripts }, requests) {
  const wanted = new Map();
  for (const { element } of requests) {
    if (element) wanted.set(element, []);
  }
  if (!wanted.size) return wanted;
  const keys = [...wanted.keys()];
  const literals = keys.map(id => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const bare = /(?:^|\s)(?:data-proto-el|data-editable|id)\s*=\s*([^\s"'\x60=<>]+)/;
  const pattern = new RegExp('(["\x27\x60])(' + literals + ')\\1|' + bare.source, 'g');
  const definition = /(?:(?:^|\s)(?:data-proto-el|data-editable|id)\s*=\s*|\bmark\s*\(\s*)$/;
  for (let n = 1; n < rows.length; n++) {
    const text = rows[n];
    if (!text || (keys.length === 1 && !text.includes(keys[0])) || /^\s*\/\//.test(text)) continue;
    for (const match of text.matchAll(pattern)) {
      const locations = wanted.get(match[2] ?? match[3]);
      if (!locations) continue;
      const defined = !!match[3] || definition.test(text.slice(0, match.index));
      const owners = pages.filter(p => p.start <= n && n <= p.end &&
        !(n === p.start && match.index < p.from) && !(n === p.end && match.index >= p.to));
      const position = offsets[n - 1] + match.index;
      const scripted = !owners.length && scripts.some(([start, end]) => start <= position && position < end);
      locations.push({ n, defined, owners, scripted });
    }
  }
  return wanted;
}

function mentionsScreen(line, id) {
  return line && (line.trimStart().startsWith(id + ':') || line.includes("'" + id + "'") || line.includes('"' + id + '"'));
}

// A computed ID may contain a literal action between the screen and option.
// Offer call sites and handlers as clues only, never as confirmed controls.
function actionLines(rows) {
  const actions = new Map();
  for (let n = 1; n < rows.length; n++) {
    if (!rows[n]?.includes('-')) continue;
    for (const m of rows[n].matchAll(/(?:\bcase\s+|\w\(\s*)['"](\w+(?:-\w+)+)['"]/g)) {
      if (!actions.has(m[1])) actions.set(m[1], []);
      actions.get(m[1]).push(n);
    }
  }
  return actions;
}

function focusSource(rows, index, requests, displayRows) {
  const { pages, functions } = index;
  const locations = elementLocations(rows, index, requests);
  const lines = new Map(), hints = new Set();
  let actions;
  function include(start, end = start, owner) {
    for (let n = start; n <= end; n++) {
      const text = owner?.render && displayRows ? displayRows[n] : rows[n];
      if (!text?.trim()) continue;
      // A minified line may end one screen and start the next.
      const from = n === owner?.start ? owner.from : undefined;
      const to = n === owner?.end ? owner.to : undefined;
      if (!lines.has(n)) lines.set(n, new Set());
      lines.get(n).add(text.slice(from, to));
    }
  }
  for (const { screen, element } of requests) {
    const matches = screen ? pages.filter(p => p.id === screen) : [];
    if (screen && !matches.length) {
      hints.add('Unknown screen: ' + screen);
      continue;
    }
    if (matches.length > 1) hints.add('Ambiguous screen: ' + screen);
    if (!element) {
      for (const p of matches) {
        if (p.line !== p.start) include(p.line);
        if (p.start) {
          include(p.start, p.end, p);
          const shared = p.render && pages.filter(other => other !== p && other.render === p.render);
          if (shared?.length) hints.add('Shared renderer ' + p.render + ' also used by ' + shared.map(o => o.id).join(', '));
        } else {
          hints.add('Dynamic screen: ' + p.id + ' (declaration and references only)');
          for (let n = 1; n < rows.length; n++) if (mentionsScreen(rows[n], p.id)) include(n);
        }
      }
      continue;
    }
    const refs = new Set(), hits = [];
    for (const location of locations.get(element)) {
      const { n, owners, defined, scripted } = location;
      if (screen && owners.length && !owners.some(p => p.id === screen)) continue;
      // Outside the frames only a script can generate a control inside a page.
      if (screen && defined && !owners.length && !scripted) continue;
      if (defined) hits.push(location);
      else if (!screen || owners.length || mentionsScreen(rows[n], screen)) refs.add(n);
    }
    if (!hits.length) {
      hints.add((refs.size ? 'References only: ' : 'Not found: ') + [screen, element].filter(Boolean).join(' / '));
      for (const n of [...refs].slice(0, 5)) include(n, n, matches.find(p => p.start <= n && n <= p.end));
      if (refs.size && /\w-\w[\w-]*-\w/.test(element)) {
        actions ??= actionLines(rows);
        for (const [key, candidates] of actions) {
          if (key === element || !('-' + element + '-').includes('-' + key + '-')) continue;
          hints.add('Possible action for ' + element + ': ' + key + ' (verify at runtime)');
          for (const n of candidates.slice(0, 3)) include(n);
        }
      }
    } else {
      for (const { n, owners, scripted } of hits) {
        const owner = owners.find(p => p.id === screen) || owners[0];
        const label = owners.map(p => p.id).join(', ') || (scripted ? 'Shared or dynamic' : 'Outside screens');
        hints.add(label + ' · ' + element + ' @' + n + (owner?.render ? ' in ' + owner.render + ':' + owner.start : ''));
        if (!owner && !scripted) include(n);
        else if (owner && owner.end - owner.start <= 10) include(owner.start, owner.end, owner);
        else include(Math.max(owner?.start ?? 1, n - 2), Math.min(owner?.end ?? rows.length - 1, n + 6), owner);
      }
      if (refs.size) hints.add('References: ' + [...refs].slice(0, 12).join(', '));
    }
  }
  if (!lines.size) throw Error([...hints].slice(0, 10).join('\n') || 'No matching source lines');
  const helpers = new Set();
  const result = [];
  let size = 0;
  for (const n of [...lines.keys()].sort((a, b) => a - b)) {
    const text = [...lines.get(n)].join(' … ');
    const line = n + ': ' + compactLine(text, locations.keys());
    if (size + line.length > 12000) {
      result.push('[More source from line ' + n + '. Use --lines or a narrower target.]');
      break;
    }
    result.push(line);
    size += line.length + 1;
    for (const call of text.matchAll(/\b([a-zA-Z_$][\w$]*)\(/g)) {
      const fn = functions.get(call[1]);
      if (fn && !lines.has(fn.start)) helpers.add(call[1] + ':' + fn.start);
    }
  }
  if (helpers.size) hints.add('Helpers: ' + [...helpers].slice(0, 16).join(' '));
  return [...hints, ...result].join('\n') + '\n';
}

// Restrict cross-screen searches to the requested host language. Walk original
// positions so adjacent tags can share a line without leaking code or data.
function hostRows(source, offsets, blocks, managed, reader) {
  const rows = [];
  let n = 1, fold = 0;
  for (const [start, end] of blocks) {
    reader?.reset();
    while (offsets[n] <= start) n++;
    for (let i = n; offsets[i - 1] < end; i++) {
      const left = Math.max(start, offsets[i - 1]);
      while (managed[fold]?.end <= left) fold++;
      if (managed[fold]?.start <= left) continue;
      const right = Math.min(end, offsets[i]);
      const raw = source.slice(left, right).replace(/\r?\n$/, '');
      const text = reader ? reader.read(raw, i, left) : raw;
      rows[i] = rows[i] ? rows[i] + ' ' + text : text;
    }
  }
  return rows;
}

async function view(source, { ranges, full, requests, kind, query }) {
  const last = ranges ? ranges.reduce((max, [, end]) => Math.max(max, end), 0) : Infinity;
  const markup = full || ranges ? null : { html: [], comments: [], kind, blocks: [] };
  if (!source && !requests && !kind) return '';
  const lines = sourceLines(source);
  const offsets = [0];
  for (const line of lines) offsets.push(offsets.at(-1) + line.length);
  const managed = inlineFolds(source, lines, offsets);
  const data = scriptFolds(source, markup);
  let index;
  if (kind === 'style') {
    const { styleView } = await import('./style-view.mjs');
    return styleView(hostRows(source, offsets, markup.blocks, managed), query);
  }
  if (markup) {
    const { scriptReader, logicView } = await import('./logic-view.mjs');
    const reader = scriptReader(query, markup.comments);
    const host = hostRows(source, offsets, markup.blocks, managed, reader);
    index = screenIndex(source, offsets, markup, host, reader.code);
    if (kind === 'script') return logicView(reader, index, query);
  }
  const folds = managed.concat(data).sort((a, b) => a.start - b.start);
  const output = [], rows = [];
  let rangeIndex = 0;
  function emit(start, end, text) {
    if (ranges) {
      // Emit overlapping spans and folds only once, in source order.
      while (ranges[rangeIndex]?.[1] < start) rangeIndex++;
      if (!ranges[rangeIndex] || end < ranges[rangeIndex][0]) return;
    }
    if (markup) {
      if (start === end && !text.startsWith('[@inline:')) rows[start] = text;
      return;
    }
    const label = start === end ? start : `${start}-${end}`;
    output.push(`${label}: ${compactLine(text)}\n`);
  }

  // Walk original offsets. A multiline script can share both boundary lines with host markup.
  let next = 0;
  for (let i = 0; i < lines.length && i < last; i++) {
    let cursor = offsets[i], text = '';
    function append(chunk) {
      // Restore original columns only for visible host content. Adjacent
      // payloads and trailing whitespace do not require any padding.
      const column = cursor - offsets[i];
      if (markup && column > text.length && /\S/.test(chunk)) text = text.padEnd(column);
      text += chunk;
    }
    while (next < folds.length && folds[next].start < offsets[i + 1]) {
      const fold = folds[next++];
      if (fold.start < cursor) continue;
      append(source.slice(cursor, fold.start));
      cursor = fold.end;
      if (cursor <= offsets[i + 1]) {
        if (!markup) text += fold.summary;
      } else {
        if (text.trim()) emit(i + 1, i + 1, text);
        const start = i + 1;
        while (offsets[i + 1] < cursor) i++;
        if (!markup) emit(start, i + 1, fold.summary);
        text = '';
      }
    }
    append(source.slice(cursor, offsets[i + 1]).replace(/\r?\n$/, ''));
    if (cursor === offsets[i] || text.trim()) emit(i + 1, i + 1, text);
  }
  if (!markup) return output.join('');
  // Search only live code, but show the source comments in a requested renderer.
  const displayRows = requests?.some(r => !r.element) ? rows.slice() : undefined;
  maskComments(rows, offsets, markup.comments);
  if (!requests && !index.pages.length) {
    const visibleSize = rows.reduce((size, row) => size + row.length + 8, 0);
    if (visibleSize + folds.length * 80 <= 16384) return view(source, { full: true });
  }
  const text = requests ? focusSource(rows, index, requests, displayRows) : describeIndex(index, lines.length);
  const limit = requests ? 14000 : 5200;
  if (text.length <= limit) return text;
  const cut = text.lastIndexOf('\n', limit);
  return text.slice(0, cut > 0 ? cut : limit) + '\n[Output limited. Use --lines or a narrower target.]\n';
}

// Large offline bundles often put several MB of data on a single line. Fold
// only standalone, unambiguous data scripts before allocating a UTF-16 string.
// Keep line breaks and validate the complete input, including skipped bytes.
function decodeView(bytes) {
  const parts = [];
  let cursor = 0;
  for (let pos = 0; pos < bytes.length;) {
    const start = pos;
    const newline = bytes.indexOf(10, start);
    pos = newline < 0 ? bytes.length : newline + 1;
    if (pos - start < 65536 || bytes[start] !== 60) continue;
    const tag = bytes.toString('latin1', start, start + 256)
      .match(/^<script (?:id="[\w.-]+" )?type="application\/(?:octet-stream|json)">/i)?.[0];
    if (!tag) continue;
    const body = start + tag.length;
    const end = bytes.indexOf(60, body);
    if (end < body || end >= pos || pos - end > 11 ||
        !/^<\/script>\r?\n?$/i.test(bytes.toString('latin1', end, pos))) continue;
    parts.push(bytes.toString('utf8', cursor, body), '[' + (end - body) + ' bytes]');
    cursor = end;
  }
  if (!cursor) return bytes.toString('utf8');
  parts.push(bytes.toString('utf8', cursor));
  return parts.join('');
}

function readSource(file, compact = false) {
  const bytes = fs.readFileSync(file);
  if (!isUtf8(bytes)) throw Error('Expected a UTF-8 HTML file');
  return compact && bytes.length >= 1024 * 1024 ? decodeView(bytes) : bytes.toString('utf8');
}

async function main(args) {
  const usage = 'Usage: node scripts/inline-assets.mjs <input.html> [--out <output.html>] | --check [--require-core] <input.html> | --init NEW.html --title TITLE [--size WxH] [--group NAME] --screen ID=TITLE ... | --view <input.html> [--screen ID [--element ID] | --element ID | --notes FILE | --styles [QUERY] | --logic [QUERY] | --lines N|START-END[,...] | --full]';
  if (args[0] === '--init') {
    const [, dest, ...flags] = args;
    if (!dest || dest.startsWith('-') || !/\.html?$/i.test(dest)) throw Error(usage);
    const { starterSource, editPoints } = await import('./init.mjs');
    const template = readSource(new URL('../templates/starter.html', import.meta.url));
    const html = sync(starterSource(template, flags, usage), false, false);
    sync(html, true, true);
    const points = editPoints(html);
    const fd = fs.openSync(dest, 'wx');
    try {
      try { fs.writeFileSync(fd, html); }
      finally { fs.closeSync(fd); }
    } catch (error) {
      fs.unlinkSync(dest);
      throw error;
    }
    process.stdout.write(points);
    return;
  }
  if (args[0] === '--view') {
    const [, input, ...flags] = args;
    if (!input || input.startsWith('-')) throw Error(usage);
    const options = {};
    if (flags.length === 1 && flags[0] === '--full') options.full = true;
    else if (flags[0] === '--styles' || flags[0] === '--logic') {
      const [mode, query] = flags;
      const styles = mode === '--styles';
      const reserved = /^--(?:view|init|full|check|out|lines|notes|screen|element|logic|styles|require-core)$/;
      const cssVariable = styles && /^--[\w-]+$/.test(query) && !reserved.test(query);
      if (flags.length > 2 || (query != null && (!query.trim() || (query.startsWith('--') && !cssVariable)))) throw Error(usage);
      options.kind = styles ? 'style' : 'script';
      options.query = query;
    } else if (flags.length) {
      const query = new Map();
      for (let i = 0; i < flags.length; i += 2) {
        const key = flags[i], value = flags[i + 1];
        if (!['--lines', '--screen', '--element', '--notes'].includes(key) || query.has(key) ||
            !value?.trim() || value.startsWith('--')) throw Error(usage);
        query.set(key, value);
      }
      if (query.size > 1 && (query.has('--lines') || query.has('--notes'))) throw Error(usage);
      if (query.has('--lines')) options.ranges = query.get('--lines').split(',').map(parseRange).sort((a, b) => a[0] - b[0]);
      else if (query.has('--notes')) options.requests = noteTargets(readSource(query.get('--notes')));
      else options.requests = [{ screen: query.get('--screen'), element: query.get('--element') }];
    }
    process.stdout.write(await view(readSource(input, !options.full && !options.ranges), options));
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
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
