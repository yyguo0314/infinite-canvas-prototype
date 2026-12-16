// Read host script locations, never run the prototype. Keep interpolations in
// template literals, but hide strings and comments from the identifier scan.
export function scriptReader(query, comments) {
  const field = query?.match(/^state\.([\w$]+)$/)?.[1];
  const code = [], literals = new Set(), cases = new Map();
  const templates = [];
  const regex = /\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^[/\\])+\/[a-z]*/y;
  const beforeRegex = /(?:^|[=(\[{},!?:;>&|^~*%<\/]|(?<!\+)\+|(?<!-)-|(?<!\.)\b(?:return|case|throw|in|of|typeof|void|delete|yield|await|else|do|instanceof))\s*$/;
  function canStartRegex(text) {
    if (beforeRegex.test(text)) return true;
    // A slash after if (condition) can start a statement. After a call or
    // parenthesized value it is division. Account for nested conditions.
    const prefix = text.trimEnd();
    if (!prefix.endsWith(')')) return false;
    let level = 1;
    for (let i = prefix.length - 2; i >= 0; i--) {
      if (prefix[i] === ')') level++;
      if (prefix[i] === '(' && --level === 0) {
        return /(?<!\.)\b(?:if|while|for|with)\s*$/.test(prefix.slice(0, i));
      }
    }
    return false;
  }
  let quote = '', block = false, depth = 0;
  function reset() {
    quote = '';
    block = false;
    depth = templates.length = 0;
  }
  function read(row, n, offset) {
    let text = '', start = -1, continued = false, comment = 0;
    // Mask comments in the renderer map as well as the control lookup,
    // preserving the positions used to clip adjacent screens.
    function hide(from, to) {
      comments.push([offset + from, offset + to]);
      row = row.slice(0, from) + ' '.repeat(to - from) + row.slice(to);
    }
    for (let i = 0; i < row.length; i++) {
      const c = row[i], next = row[i + 1];
      if (block) {
        if (c === '*' && next === '/') {
          hide(comment, i + 2);
          block = false;
          i++;
          // A leading comment is not part of the declaration's indentation.
          if (!text.trim()) while (row[i + 1] === ' ' || row[i + 1] === '\t') i++;
        }
      } else if (quote) {
        if (c === '\\') { i++; continued = i === row.length; }
        else if (quote === '`' && c === '$' && next === '{') {
          templates.push(depth++);
          quote = '';
          // Every interpolation starts a fresh expression, even after a tag
          // or another interpolation. Keep it out of the object brace count.
          text += ' (';
          i++;
        } else if (c === quote) {
          const value = start < 0 ? '' : row.slice(start, i);
          if (value === query && !field) literals.add(n);
          if (/\bcase\s*$/.test(text) && /^[\w.-]+$/.test(value)) {
            if (!cases.has(n)) cases.set(n, []);
            cases.get(n).push(value);
          }
          if (/^[$\w]+$/.test(value) && /\bstate\[\s*$/.test(text)) text = text.replace(/\[\s*$/, '.' + value);
          else text += value === field && /^\s*:/.test(row.slice(i + 1)) ? value : ' 0 ';
          quote = '';
        }
      } else if (c === '/' && next === '/') { hide(i, row.length); break; }
      else if (c === '/' && next === '*') { comment = i; block = true; if (text.trim()) text += ' '; i++; }
      else if (c === '/' && canStartRegex(text)) {
        regex.lastIndex = i;
        if (regex.test(row)) {
          i = regex.lastIndex - 1;
          text += ' 0 ';
        } else text += '/';
      }
      else if (c === "'" || c === '"' || c === '`') { quote = c; start = i + 1; }
      else {
        if (c === '{') depth++;
        if (c === '}') depth--;
        if (c === '}' && depth === templates.at(-1)) {
          templates.pop();
          text += ') ';
          quote = '`';
          start = -1;
        } else text += c;
      }
    }
    if (block) hide(comment, row.length);
    // Only templates and backslash-continued strings may span source lines.
    if (quote !== '`' && !continued) quote = '';
    code[n] = code[n] ? code[n] + ' ' + text : text;
    return row;
  }
  return { reset, read, code, literals, cases, field };
}

function list(items, max = 24) {
  const more = items.length - max;
  return items.slice(0, max).join(' ') + (more > 0 ? ' … (+' + more + ')' : '');
}

function common(counts) {
  return [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
}

function writesState(before, after) {
  if (/(?:\bdelete|\+\+|--|\bObject\.assign\()\s*$/.test(before)) return true;
  // A nested assignment also mutates its parent field. Quoted state["x"]
  // has already been normalized to state.x with its closing bracket retained.
  const path = /^(?:\])?(?:\s*(?:\.[\w$]+|\[[^\[\]]*\]))*\s*/.exec(after)[0];
  if (/^(?:[+*%\-/?|&^]*=(?!=|>)|\+\+|--)/.test(after.slice(path.length))) return true;
  return after[path.length] === '(' && /\.(?:add|set|delete|clear|push|pop|shift|unshift|splice|sort|reverse)\s*$/.test(path);
}

export function logicView({ code, literals, cases, field: state }, { pages, functions }, query) {
  const starts = new Map(), owners = [], callers = new Map(), uses = new Map(), fields = new Map();
  const hits = new Map(), stack = [];
  for (const [name, fn] of functions) {
    if (code[fn.start]?.includes(name)) starts.set(fn.start, { name, indent: fn.indent });
  }
  const add = (n, role) => {
    if (!hits.has(role)) hits.set(role, new Set());
    hits.get(role).add(n);
  };
  let stateStart, stateDepth = 0;
  for (let n = 1; n < code.length; n++) {
    const line = code[n];
    if (!line?.trim()) continue;
    const fn = starts.get(n);
    if (fn) {
      while (stack.length && stack.at(-1).indent.length >= fn.indent.length) stack.pop();
      if (line.trimEnd().endsWith('{')) stack.push(fn);
    }
    const owner = owners[n] = fn?.name || stack.at(-1)?.name;
    if (stack.length && line.startsWith(stack.at(-1).indent + '}')) stack.pop();
    const init = line.match(/\b(?:(?:const|let|var)\s+state\s*=|Object\.assign\(\s*state\s*,)\s*\{/);
    if (init) stateStart ??= n;
    if (state && (init || stateDepth)) {
      for (const [token, key] of line.slice(init?.index).matchAll(/[{}]|([\w$]+)\s*:/g)) {
        if (token === '{') stateDepth++;
        if (token === '}' && --stateDepth === 0) break;
        if (stateDepth === 1 && key === state) add(n, 'Initial value');
      }
    }
    for (const m of line.matchAll(/\bstate\??\.([\w$]+)/g)) {
      const key = m[1];
      fields.set(key, (fields.get(key) || 0) + 1);
      if (key === state) {
        const tail = line.slice(m.index + m[0].length);
        add(n, writesState(line.slice(0, m.index), tail) ? 'Possible writes' : 'Reads');
      }
    }
    if (literals.has(n)) add(n, cases.get(n)?.includes(query) ? 'Case' : 'Literal');
    for (const m of line.matchAll(/(?<![\w$.])([a-zA-Z_$][\w$]*)/g)) {
      const name = m[1];
      const known = starts.has(functions.get(name)?.start);
      if (!known && name !== query) continue;
      const before = line.slice(0, m.index);
      const declaration = /\b(?:function|const|let|var)\s+$/.test(before);
      // Shared action dispatchers often have the same name as parameters.
      // Only actual calls and recognizable callbacks form graph edges.
      const call = !declaration && (/^\s*\(/.test(line.slice(m.index + name.length)) ||
        /\.(?:map|flatMap|filter|some|every|find|reduce|forEach|sort)\(\s*$/.test(before));
      const callback = !declaration && !call && (/(?:\b(?:requestAnimationFrame|requestIdleCallback|queueMicrotask|setTimeout|setInterval)|\.(?:then|catch|finally))\(\s*$/.test(before) ||
        /(?:\.addEventListener\([^,]*,|\.on\w+\s*=)\s*$/.test(before));
      if (name === query) {
        if (declaration) add(n, 'Definition');
        else if (call) add(n, 'Calls');
        else if (callback) add(n, 'Callback');
        else if (!known || /(?:\brender\s*:|\.removeEventListener\([^,]*,)\s*$/.test(before)) add(n, 'Reference');
      }
      if (!known || !(call || callback)) continue;
      if (!callers.has(name)) callers.set(name, new Set());
      if (owner) callers.get(name).add(owner);
      uses.set(name, (uses.get(name) || 0) + 1);
    }
  }

  const summary = ['Static candidates only · confirm with --lines N or --screen ID'];
  if (!query) {
    const handlers = [...new Set([...cases.keys()].map(n => owners[n]).filter(Boolean))];
    const actions = [...cases.values()].flat();
    summary.push(starts.size + ' functions · ' + pages.length + ' screens · ' + actions.length + ' cases');
    if (fields.size) summary.push('state' + (stateStart ? '@' + stateStart : '') + ' · ' + list(common(fields), 36));
    if (uses.size) summary.push('Shared helpers · ' + list(common(uses).map(k => k + '@' + functions.get(k).start)));
    if (cases.size) summary.push('Actions · ' + list(handlers.map(k => k + '@' + functions.get(k).start)) +
      '\n' + list(actions));
    summary.push('Narrow with --logic NAME, --logic state.FIELD or --logic ACTION');
  } else {
    if (!hits.size) throw Error('No host script references found for ' + query.slice(0, 128));
    // Walk named callers backwards. A Set terminates mutual recursion.
    const affected = new Set();
    if (functions.has(query) && starts.has(functions.get(query).start)) affected.add(query);
    for (const lines of hits.values()) for (const n of lines) if (owners[n]) affected.add(owners[n]);
    for (const name of affected) for (const fn of callers.get(name) || []) affected.add(fn);
    const screens = pages.filter(p => affected.has(p.render));
    summary.push(query + (affected.size ? ' · ' + list([...affected].map(name => name + '@' + functions.get(name).start)) : ''));
    if (screens.length) summary.push('Possible screens · ' + list(screens.map(p => p.id + '@' + p.line), 40));
    for (const [role, lines] of hits) {
      summary.push(role + ' (' + lines.size + ') · ' + list([...lines].map(n => owners[n] ? owners[n] + ':' + n : n)));
    }
  }
  const result = summary.join('\n');
  return result.length <= 5200 ? result + '\n' : result.slice(0, 5200) + '\n[Output limited. Narrow with --logic or --lines.]\n';
}
