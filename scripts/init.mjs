import { randomUUID } from 'node:crypto';

// Labels are HTML text and attribute values only. Read them from the DOM in the
// host so a product name can never become JavaScript or CSS.
function escapeLabel(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function starterSource(template, flags, usage) {
  const screens = new Map();
  let title, size, group, pendingGroup = false;
  for (let i = 0; i < flags.length; i += 2) {
    const key = flags[i], value = flags[i + 1]?.trim();
    if (!value || value.startsWith('--') || /[\r\n]/.test(value)) throw Error(usage);
    if (key === '--title' && !title) title = escapeLabel(value);
    else if (key === '--size' && !size) {
      if (!/^[1-9]\d{0,4}x[1-9]\d{0,4}$/.test(value)) throw Error('Expected --size WIDTHxHEIGHT in pixels');
      size = value;
    } else if (key === '--group' && !pendingGroup) {
      group = escapeLabel(value);
      pendingGroup = true;
    } else if (key === '--screen') {
      const match = /^([a-zA-Z0-9][\w.-]*)=(.+)$/.exec(value);
      if (!match || !match[2].trim()) throw Error('Expected --screen ID=Title');
      const id = match[1];
      if (screens.has(id)) throw Error('Duplicate screen ID: ' + id);
      screens.set(id, { group, label: escapeLabel(match[2].trim()) });
      pendingGroup = false;
    } else throw Error(usage);
  }
  if (!title || !screens.size || pendingGroup) throw Error(usage);

  const [width, height] = (size || '390x844').split('x').map(Number);
  const columns = Math.min(screens.size, Math.ceil(Math.sqrt(screens.size * height / width)));
  const frames = [...screens].map(([id, { group, label }]) =>
    `    <section data-screen-id="${id}" data-title="${label}"${group ? ' data-group="' + group + '"' : ''}>
      <div data-scroll-key="${id}">
        <h1 data-proto-el="title" data-selector="${id} > h1" data-editable="title">${label}</h1>
      </div>
    </section>`);

  const regions = new Map([
    ['brand', `      <strong>${title}</strong>`],
    ['screens', frames.join('\n')],
    ['styles', `[data-view="canvas"] #canvas-stage { display: grid; grid-template-columns: repeat(${columns}, max-content); }
[data-view="canvas"] [data-group-start] { grid-column-start: 1; }
[data-screen-id] {
  --product-bg: #fff;
  --product-ink: #192536;
  width: ${width}px; height: ${height}px; overflow: clip;
  background: var(--product-bg); color: var(--product-ink); color-scheme: light;
  font: 16px/1.5 system-ui, sans-serif;
}
[data-screen-id] > [data-scroll-key] { box-sizing: border-box; height: 100%; overflow: auto; padding: 24px; }`],
    ['state', 'Object.assign(state, {\n  // Product state\n});'],
    ['actions', 'function render() {\n  // Update affected screens here.\n}\n// Product handlers'],
  ]);

  // Keep one toolbar, camera, review and navigation implementation in starter.html.
  const marker = /^[ \t]*(?:<!--|\/\*|\/\/) @sample:(\w+)[^\n]*\n[\s\S]*?^[ \t]*(?:<!--|\/\*|\/\/) @end-sample[^\n]*/gm;
  const source = template.replace(/data-prototype-id="[^"]*"/, () => 'data-prototype-id="' + randomUUID() + '"')
    .replace(/<title>.*?<\/title>/, () => '<title>' + title + '</title>')
    .replace(marker, (_, key) => {
      const content = regions.get(key);
      if (!regions.delete(key)) throw Error('Unexpected starter region: ' + key);
      return content;
    });
  if (regions.size) throw Error('Missing starter regions: ' + [...regions.keys()].join(', '));
  return source;
}

export function editPoints(html) {
  // Read just the edit sites. Additional pages use the same structure and are
  // available individually through --screen.
  const lines = html.split('\n').map(line => line.trim());
  const locations = [
    ['/* Product styles', '</style>'],
    ['<div class="ic-brand">', '</div>'],
    ['<section data-screen-id=', '</section>'],
    ['const state = { view:', '});'],
    ['function render()', '// Product handlers'],
  ].map(([open, close]) => {
    const first = lines.findIndex(line => line.startsWith(open));
    const last = lines.indexOf(close, first);
    if (first < 0 || last < 0) throw Error('Missing starter edit point: ' + open);
    return (first + 1) + '-' + (last + 1);
  });
  return 'Scaffold created. Styles, brand, first screen, state and actions: --lines ' + locations.join(',') + '\n';
}
