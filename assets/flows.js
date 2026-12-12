// Inline this file after the canvas markup.
window.PrototypeFlows = (() => {
  let sequence = 0;
  const ns = 'http://www.w3.org/2000/svg';

  function svgElement(tag, attributes = {}) {
    const node = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  function visibleRect(node) {
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return rect.width && rect.height && style.visibility === 'visible' && style.opacity !== '0' ? rect : null;
  }

  function clippedRect(node, screen, screenRect) {
    const rect = visibleRect(node);
    if (!rect) return null;
    const clipped = {
      left: Math.max(rect.left, screenRect.left),
      top: Math.max(rect.top, screenRect.top),
      right: Math.min(rect.right, screenRect.right),
      bottom: Math.min(rect.bottom, screenRect.bottom)
    };
    for (let parent = node.parentElement; parent && parent !== screen; parent = parent.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(parent);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const box = parent.getBoundingClientRect();
      if (overflowX !== 'visible') {
        clipped.left = Math.max(clipped.left, box.left);
        clipped.right = Math.min(clipped.right, box.right);
      }
      if (overflowY !== 'visible') {
        clipped.top = Math.max(clipped.top, box.top);
        clipped.bottom = Math.min(clipped.bottom, box.bottom);
      }
    }
    return clipped.left < clipped.right && clipped.top < clipped.bottom ? clipped : null;
  }

  function boundsOf(a, b) {
    const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
    const right = Math.max(a.right, b.right), bottom = Math.max(a.bottom, b.bottom);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  function resolve(stage, endpoint) {
    const selector = '[data-screen-id="' + CSS.escape(endpoint.screen) + '"]';
    for (const screen of stage.querySelectorAll(selector)) {
      const screenRect = visibleRect(screen);
      if (!screenRect) continue;
      if (endpoint.target) {
        const node = screen.querySelector('[data-proto-el="' + CSS.escape(endpoint.target) + '"]');
        const rect = node && clippedRect(node, screen, screenRect);
        if (rect) return { node, rect, screenRect };
      }
      return { node: screen, rect: screenRect, screenRect };
    }
    return null;
  }

  function measureRoute(from, to, matrix) {
    const space = rect => {
      const a = new DOMPoint(rect.left, rect.top).matrixTransform(matrix);
      const b = new DOMPoint(rect.right, rect.bottom).matrixTransform(matrix);
      return { left: a.x, right: b.x, top: a.y, bottom: b.y, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const a = space(from.rect), b = space(to.rect);
    const cardA = space(from.screenRect), cardB = space(to.screenRect);
    const gapX = Math.max(cardB.left - cardA.right, cardA.left - cardB.right);
    const gapY = Math.max(cardB.top - cardA.bottom, cardA.top - cardB.bottom);
    const apart = Math.max(gapX, gapY) >= 1;
    const horizontal = apart ? gapX >= gapY : Math.abs(b.y - a.y) >= Math.abs(b.x - a.x);
    const forward = horizontal ? cardB.x >= cardA.x : cardB.y >= cardA.y;
    const port = (rect, card, positive) => horizontal ? [positive ? card.right : card.left, rect.y] : [rect.x, positive ? card.bottom : card.top];
    const exit = port(a, cardA, apart ? forward : true);
    const entry = port(b, cardB, apart ? !forward : true);
    const crossRange = card => horizontal ? [card.top, card.bottom] : [card.left, card.right];
    return { horizontal, apart, forward, exit, entry, fromRange: crossRange(cardA), toRange: crossRange(cardB) };
  }

  function clampPort(preferred, range, padding = 10) {
    const inset = Math.min(padding, (range[1] - range[0]) / 2);
    return Math.max(range[0] + inset, Math.min(range[1] - inset, preferred));
  }

  function alignTracks(tracks) {
    const first = tracks[0];
    const cross = first.horizontal ? 1 : 0;
    if (tracks.length === 1) {
      const { exit, entry, fromRange, toRange } = first;
      const middle = (exit[cross] + entry[cross]) / 2;
      // Keep lone connectors close to the source and target heights within a short bend.
      exit[cross] = clampPort(clampPort(exit[cross], [middle - 24, middle + 24], 0), fromRange);
      entry[cross] = clampPort(clampPort(entry[cross], [middle - 24, middle + 24], 0), toRange);
      return;
    }

    // Give all routes the same lane order at both card edges, including reverse flows.
    tracks.sort((a, b) => Number(b.forward) - Number(a.forward));
    const earlier = first.forward ? first.fromRange : first.toRange;
    const later = first.forward ? first.toRange : first.fromRange;
    const overlap = [Math.max(earlier[0], later[0]), Math.min(earlier[1], later[1])];
    const middle = tracks.reduce((sum, track) => sum + track.exit[cross] + track.entry[cross], 0) / (2 * tracks.length);
    const lastLane = tracks.length - 1;
    const preferredStep = first.horizontal ? 32 : Math.max(...tracks.map(track => track.labelWidth)) + 8;
    const common = overlap[1] - overlap[0] >= lastLane * preferredStep + 20;
    const trackStart = range => {
      const inset = Math.min(10, (range[1] - range[0]) / 2);
      const step = Math.min(preferredStep, (range[1] - range[0] - inset * 2) / lastLane);
      const half = step * lastLane / 2;
      return [clampPort(middle, range, inset + half) - half, step];
    };
    const [earlyStart, earlyStep] = trackStart(common ? overlap : earlier);
    const [lateStart, lateStep] = trackStart(common ? overlap : later);
    tracks.forEach((track, lane) => {
      const early = earlyStart + lane * earlyStep, late = lateStart + lane * lateStep;
      track.exit[cross] = track.forward ? early : late;
      track.entry[cross] = track.forward ? late : early;
    });
  }

  function route({ horizontal, apart, exit, entry }) {
    const axis = horizontal ? 0 : 1;
    const controlA = [...exit], controlB = [...entry];
    if (apart) {
      const bend = (entry[axis] - exit[axis]) * .45;
      controlA[axis] += bend;
      controlB[axis] -= bend;
    } else {
      // When cards overlap or share a screen, place the curve to one side.
      exit[axis] = entry[axis] = Math.max(exit[axis], entry[axis]);
      controlA[axis] = controlB[axis] = exit[axis] + 48;
    }
    const center = exit.map((value, i) => (value + 3 * controlA[i] + 3 * controlB[i] + entry[i]) / 8);
    return { path: 'M ' + exit + ' C ' + controlA + ' ' + controlB + ' ' + entry, center };
  }

  function mount({ stage, svg, flows, locate, filterContainer }) {
    if (!stage?.contains(svg) || typeof locate !== 'function') {
      throw new Error('Flows require an SVG inside the canvas stage and a locate callback.');
    }
    const bind = window.PrototypePreferences?.bind ?? ((node, zh, en, attr) => {
      if (attr) node.setAttribute(attr, zh);
      else node.textContent = zh;
    });
    const arrow = 'icf-arrow-' + ++sequence;
    const defs = svgElement('defs');
    const marker = svgElement('marker', {
      id: arrow, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '8', markerHeight: '8',
      markerUnits: 'userSpaceOnUse', orient: 'auto'
    });
    marker.append(svgElement('path', { d: 'M 2 1 L 9 5 L 2 9', fill: 'none', stroke: 'context-stroke', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    defs.append(marker);
    svg.classList.add('icf-flow-layer');
    svg.setAttribute('role', 'group');
    bind(svg, '流程连线', 'Flow connectors', 'aria-label');
    svg.replaceChildren(defs);

    let focused = [], clearTimer, revision = 0, frame = 0, filter = null, onCanvas = true;
    const pendingScreens = new Set();
    const groups = new Set();
    const entries = flows.map(flow => {
      const groupName = typeof flow.group === 'string' ? flow.group.trim() : '';
      if (groupName) groups.add(groupName);
      const labelText = flow.label || flow.from.screen + ' → ' + flow.to.screen;
      const group = svgElement('g', { 'data-flow-id': flow.id, role: 'button', tabindex: '0' });
      bind(group, '定位连线两端：' + labelText, 'Show both ends of ' + labelText, 'aria-label');
      const line = svgElement('path', { class: 'icf-flow-line', 'marker-end': 'url(#' + arrow + ')' });
      const hit = svgElement('path', { class: 'icf-flow-hit' });
      const label = svgElement('g', { class: 'icf-flow-label', 'data-flow-label': flow.id, 'aria-hidden': 'true' });
      const text = svgElement('text', { 'aria-hidden': 'true' });
      text.textContent = labelText;
      const rect = svgElement('rect', { y: -11, height: 22, rx: '11' });
      label.append(rect, text);
      group.append(line, hit);
      svg.append(group);
      const pair = JSON.stringify([flow.from.screen, flow.to.screen].sort());
      const entry = { flow, groupName, group, line, hit, label, text, rect, pair };
      for (const control of [group, label]) {
        control.addEventListener('pointerdown', event => event.stopPropagation());
        control.addEventListener('mousedown', event => event.stopPropagation());
        control.addEventListener('click', event => {
          event.stopPropagation();
          activate(entry);
        });
      }
      group.addEventListener('keydown', event => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
          event.preventDefault();
          event.stopPropagation();
          activate(entry);
        }
      });
      return entry;
    });
    // Label clicks take precedence over the wide hit areas of any crossing lines.
    svg.append(...entries.map(entry => entry.label));

    const bar = groups.size >= 2 && filterContainer;
    const buttons = new Map();
    if (bar) {
      bar.classList.add('icf-filter');
      bar.setAttribute('role', 'group');
      bind(bar, '流程筛选', 'Filter flows', 'aria-label');
      for (const name of [null, ...groups]) {
        const button = document.createElement('button');
        button.type = 'button';
        if (name === null) bind(button, '全部', 'All');
        else button.textContent = name;
        button.setAttribute('aria-pressed', String(name === filter));
        button.addEventListener('click', () => setFilter(name));
        buttons.set(name, button);
      }
      bar.append(...buttons.values());
      bar.hidden = false;
    }

    function setView(view) {
      const wasOnCanvas = onCanvas;
      onCanvas = view === 'canvas';
      if (onCanvas && !wasOnCanvas) scheduleRefresh();
      if (!bar) return;
      bar.hidden = !onCanvas;
      if (bar.hidden) highlight(null);
    }

    function setFilter(value) {
      const name = typeof value === 'string' ? value.trim() : '';
      const next = groups.has(name) ? name : null;
      if (next === filter) return;
      filter = next;
      buttons.forEach((button, key) => button.setAttribute('aria-pressed', String(key === filter)));
      // Keep every route in the layout, including reverse and ungrouped connections.
      for (const { groupName, group, label } of entries) {
        const dimmed = filter !== null && groupName !== filter;
        group.classList.toggle('is-dimmed', dimmed);
        label.classList.toggle('is-dimmed', dimmed);
        group.setAttribute('tabindex', dimmed ? '-1' : '0');
        group.setAttribute('aria-disabled', String(dimmed));
        if (dimmed && group === document.activeElement) group.blur();
        if (dimmed && group.classList.contains('is-active')) highlight(null);
      }
    }

    function draw(routes) {
      if (!onCanvas || !routes.length) return;
      const matrix = svg.getScreenCTM()?.inverse();
      if (!matrix || !Number.isFinite(matrix.a)) return;
      const endpoints = new Map();
      function current(endpoint) {
        const key = JSON.stringify([endpoint.screen, endpoint.target]);
        if (!endpoints.has(key)) endpoints.set(key, resolve(stage, endpoint));
        return endpoints.get(key);
      }

      const screenPairs = new Map();
      const measurements = routes.map(entry => {
        const from = current(entry.flow.from), to = current(entry.flow.to);
        if (!from || !to || from.node === to.node) return null;
        const geometry = measureRoute(from, to, matrix);
        if (geometry.apart) {
          geometry.labelWidth = 16 + Array.from(entry.text.textContent).length * 11;
          if (!screenPairs.has(entry.pair)) screenPairs.set(entry.pair, []);
          screenPairs.get(entry.pair).push(geometry);
        }
        return geometry;
      });
      screenPairs.forEach(alignTracks);
      routes.forEach(({ group, line, hit, label }, index) => {
        const geometry = measurements[index];
        group.toggleAttribute('data-flow-hidden', !geometry);
        label.toggleAttribute('data-flow-hidden', !geometry);
        if (!geometry) return;
        const { path, center } = route(geometry);
        const transform = 'translate(' + center + ')';
        if (line.getAttribute('d') !== path) line.setAttribute('d', path);
        if (hit.getAttribute('d') !== path) hit.setAttribute('d', path);
        if (label.getAttribute('transform') !== transform) label.setAttribute('transform', transform);
      });
      const widths = routes.map((entry, index) => {
        if (!measurements[index] || entry.rect.hasAttribute('width')) return 0;
        return entry.text.getComputedTextLength() + 16;
      });
      routes.forEach(({ rect }, index) => {
        if (widths[index]) {
          rect.setAttribute('width', widths[index]);
          rect.setAttribute('x', -widths[index] / 2);
        }
      });
    }

    function clearFocus() {
      clearTimeout(clearTimer);
      focused.forEach(node => node.removeAttribute('data-icf-highlight'));
      focused = [];
    }

    function highlight(id) {
      for (const { group, label, flow } of entries) {
        const active = flow.id === id && !group.classList.contains('is-dimmed');
        if (!active && group.classList.contains('is-active')) {
          // Invalidate a pending locate before it can outline an unrelated screen.
          ++revision;
          clearFocus();
        }
        group.classList.toggle('is-active', active);
        label.classList.toggle('is-active', active);
      }
    }

    async function activate(entry) {
      if (entry.group.classList.contains('is-dimmed')) return;
      const { flow } = entry;
      const from = resolve(stage, flow.from), to = resolve(stage, flow.to);
      const rect = stage.getBoundingClientRect();
      if (!from || !to || !rect.width || !rect.height) return;
      highlight(flow.id);
      const serial = ++revision;
      const box = boundsOf(from.rect, to.rect);
      const scaleX = stage.offsetWidth / rect.width, scaleY = stage.offsetHeight / rect.height;
      // Locate in the original stage CSS space, before its pan/zoom transform.
      const bounds = {
        left: (box.left - rect.left) * scaleX,
        top: (box.top - rect.top) * scaleY,
        right: (box.right - rect.left) * scaleX,
        bottom: (box.bottom - rect.top) * scaleY,
        width: box.width * scaleX,
        height: box.height * scaleY
      };
      try {
        await locate({ from: from.node, to: to.node, bounds });
      } finally {
        if (serial === revision) {
          clearFocus();
          focused = [resolve(stage, flow.from)?.node, resolve(stage, flow.to)?.node].filter(Boolean);
          focused.forEach(node => node.setAttribute('data-icf-highlight', ''));
          clearTimer = setTimeout(clearFocus, 1400);
          refresh();
        }
      }
    }

    function refresh() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      pendingScreens.clear();
      draw(entries);
    }

    function scheduleRefresh(event) {
      if (!onCanvas) return;
      const screen = event?.type === 'scroll' && event.target.closest?.('[data-screen-id]');
      // A non-screen event invalidates every route, even when a scroll already queued this frame.
      pendingScreens.add(screen ? screen.dataset.screenId : null);
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        // Include all lanes of each affected pair, including reverse and dimmed routes.
        const routes = pendingScreens.has(null) ? entries : entries.filter(({ flow }) =>
          pendingScreens.has(String(flow.from.screen)) || pendingScreens.has(String(flow.to.screen)));
        pendingScreens.clear();
        draw(routes);
      });
    }
    window.addEventListener('resize', scheduleRefresh);
    document.addEventListener('prototype:languagechange', scheduleRefresh);
    stage.addEventListener('scroll', scheduleRefresh, { capture: true, passive: true });
    new ResizeObserver(scheduleRefresh).observe(stage);
    refresh();
    return { refresh, highlight, setView, setFilter, getFilter: () => filter };
  }

  return { mount };
})();
