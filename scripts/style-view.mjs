// The HTML reader supplies only host <style> elements, with original line numbers.
// Tokenize CSS boundaries without splitting strings, comments or functions.
function readRules(source, line, media) {
  const rules = [], stack = [];
  const parts = /\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|\\[\s\S]|\s+|[^/{}"'\\();\s]+|./g;
  let text = '', start, depth = 0, dataDepth = 0;
  for (const [part] of source.matchAll(parts)) {
    if (!text) start = line;
    if (part.includes('\n')) line += part.match(/\n/g).length;
    if (/^\s/.test(part) || part.startsWith('/*')) {
      if (text) text += ' ';
      continue;
    }
    if (part === '(') depth++;
    if (part === ')' && depth) depth--;
    // Keep later background layers and fallbacks. Quoted payloads are already
    // single tokens, so parentheses inside an SVG cannot end the URL early.
    if (dataDepth) {
      if (depth >= dataDepth) continue;
      dataDepth = 0;
    } else if (depth && /^['"]?data:/i.test(part) && /\burl\(\s*$/i.test(text)) {
      dataDepth = depth;
      text += '…';
      continue;
    }
    if (depth || !'{};'.includes(part)) {
      text += part;
      continue;
    }
    if (part === '{') {
      const scope = [stack.at(-1)?.scope || media, text.trim()].filter(Boolean).join(' / ');
      const rule = { scope, start, props: [] };
      stack.push(rule);
      rules.push(rule);
    } else if (stack.length) {
      const rule = stack.at(-1);
      const colon = text.indexOf(':');
      if (colon > 0) {
        const name = text.slice(0, colon).trim();
        const value = text.slice(colon + 1).trim();
        rule.props.push({ name, value, start, end: line });
      }
      if (part === '}') stack.pop().end = line;
    }
    text = '';
  }
  return rules.filter(rule => rule.end);
}

const range = (start, end) => start === end ? start : start + '-' + end;
const short = (text, size) => text.length > size ? text.slice(0, size) + '…' : text;

function overview(rules, blocks) {
  const colors = new Map(), uses = new Map(), selectors = new Map(), definitions = [], scopes = [];
  for (const rule of rules) {
    for (const [selector] of rule.scope.matchAll(/[.#][a-z_-][\w-]*/gi)) {
      if (!selectors.has(selector)) selectors.set(selector, { count: 0, start: rule.start });
      selectors.get(selector).count++;
    }
    const before = definitions.length;
    for (const prop of rule.props) {
      if (prop.name.startsWith('--')) definitions.push(prop);
      for (const [, id] of prop.value.matchAll(/var\(\s*(--[\w-]+)/g)) uses.set(id, (uses.get(id) || 0) + 1);
      for (const [color] of prop.value.toLowerCase().matchAll(/#[\da-f]{3,8}\b/g)) colors.set(color, (colors.get(color) || 0) + 1);
    }
    const count = definitions.length - before;
    if (count) scopes.push({ count, rule });
  }
  const count = rules.filter(rule => rule.props.length).length;
  const result = ['Host CSS · ' + count + ' rules · --lines ' + blocks.slice(0, 10).join(',') +
    (blocks.length > 10 ? ' (+' + (blocks.length - 10) + ' blocks)' : '')];
  if (colors.size) {
    const top = [...colors].sort((a, b) => b[1] - a[1]).slice(0, 10);
    result.push('Colors: ' + top.map(([color, n]) => color + ' ×' + n).join('  '));
  }
  if (definitions.length) {
    result.push(definitions.length + ' variable definitions · largest scopes');
    for (const { count, rule } of scopes.sort((a, b) => b.count - a.count).slice(0, 6)) {
      result.push(range(rule.start, rule.end) + ': ' + short(rule.scope, 90) + ' (' + count + ')');
    }
    definitions.sort((a, b) => (uses.get(b.name) || 0) - (uses.get(a.name) || 0));
    for (const { start, name, value } of definitions.slice(0, 24)) {
      result.push(start + ': ' + short(name + ': ' + value, 90) + '  ×' + (uses.get(name) || 0));
    }
  }
  if (selectors.size) {
    const top = [...selectors].sort((a, b) => b[1].count - a[1].count).slice(0, 10);
    result.push('Selectors: ' + top.map(([id, info]) => short(id, 36) + ' @' + info.start).join('  '));
  }
  result.push('Use --styles with a variable, selector, color or property. Use --lines for original CSS.');
  return result.join('\n') + '\n';
}

function matching(rules, query) {
  // Match literals rather than interpreting CSS punctuation as a regular expression.
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp((/^[\w-]/.test(query) ? '(?<![\\w-])' : '') + literal +
    (/[\w-]$/.test(query) ? '(?![\\w-])' : ''), /^#[\da-f]{3,8}$/i.test(query) ? 'i' : '');
  const property = !query.startsWith('--') && rules.some(r => r.props.some(p => p.name === query));
  const definitions = [], matches = [];
  for (const rule of rules) {
    const selector = !property && pattern.test(rule.scope);
    const props = selector ? rule.props : rule.props.filter(p =>
      p.name === query || (!property && p.name !== 'content' && pattern.test(p.value)));
    if (!props.length) continue;
    const loc = selector ? range(rule.start, rule.end) : range(props[0].start, props.at(-1).end);
    const text = loc + ': ' + rule.scope + ' { ' + props.map(p => p.name + ': ' + p.value).join('; ') + ' }';
    const target = query.startsWith('--') && props.some(p => p.name === query) ? definitions : matches;
    target.push({ text, start: rule.start, end: rule.end });
  }
  if (!definitions.length && !matches.length) throw Error('No matching host CSS. Check --styles or inspect shared assets.');
  let output = 'Host CSS · ' + (definitions.length + matches.length) + ' matching rules\n';
  for (const { text, start, end } of [...definitions, ...matches]) {
    if (output.length > 5200) {
      output += '[More matches. Use --lines ' + range(start, end) + ' or narrow --styles.]\n';
      break;
    }
    output += short(text, 900) + (text.length > 900 ? ' [--lines ' + range(start, end) + ']' : '') + '\n';
  }
  return output;
}

export function styleView(rows, query) {
  const source = rows.join('\n');
  const tags = /(<style(?=[\s>])(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*?)<\/style\s*>/gi;
  const rules = [], blocks = [];
  let cursor = 0, line = 0;
  for (const { index, 1: tag, 2: css } of source.matchAll(tags)) {
    const start = index + tag.length;
    line += source.slice(cursor, start).match(/\n/g)?.length || 0;
    cursor = start;
    const media = tag.match(/\smedia\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const parsed = readRules(css, line, media && '@media ' + (media[1] || media[2] || media[3]));
    if (!parsed.some(rule => rule.props.length)) continue;
    for (const rule of parsed) rules.push(rule);
    const end = parsed.reduce((last, rule) => Math.max(last, rule.end), 0);
    blocks.push(range(parsed[0].start, end));
  }
  if (query) return matching(rules, query);
  if (!rules.length) return 'No host CSS rules. Check shared assets or use --lines.\n';
  return overview(rules, blocks);
}
