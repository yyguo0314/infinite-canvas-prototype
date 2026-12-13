// Inline this file once, after the prototype's markup.
window.PrototypeChangelog = (() => {
  const activationEvent = 'prototype:review-activate';
  const kinds = { added: ['新增', 'Added'], changed: ['调整', 'Changed'], removed: ['移除', 'Removed'] };
  const bind = window.PrototypePreferences?.bind ?? ((node, zh, en, attribute) => {
    if (attribute) node.setAttribute(attribute, zh);
    else node.textContent = zh;
  });

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (Array.isArray(text)) bind(node, ...text);
    else if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(label, className, action) {
    const node = element('button', label, className);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  // Clip the badge anchor to the screen and any inner scrolling containers.
  function position(target, screen, bounds) {
    if (target.closest('[hidden], [inert], [aria-hidden="true"]') ||
        getComputedStyle(target).visibility !== 'visible' || target.checkVisibility?.({ checkOpacity: true }) === false) return;
    const rect = target.getBoundingClientRect();
    let left = Math.max(rect.left, bounds.left), right = Math.min(rect.right, bounds.right);
    let top = Math.max(rect.top, bounds.top), bottom = Math.min(rect.bottom, bounds.bottom);
    for (let parent = target.parentElement; parent && parent !== screen; parent = parent.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(parent);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const box = parent.getBoundingClientRect();
      if (overflowX !== 'visible') {
        left = Math.max(left, box.left);
        right = Math.min(right, box.right);
      }
      if (overflowY !== 'visible') {
        top = Math.max(top, box.top);
        bottom = Math.min(bottom, box.bottom);
      }
    }
    if (right <= left || bottom <= top) return;
    return {
      x: (right - bounds.left) * screen.offsetWidth / bounds.width - screen.clientLeft,
      y: (top - bounds.top) * screen.offsetHeight / bounds.height - screen.clientTop,
      height: (bottom - top) * screen.offsetHeight / bounds.height
    };
  }

  function mount({ version, updatedAt, items, locate, onToggle }) {
    const more = document.querySelector('[data-review-more]');
    const tools = more || document.querySelector('[data-review-tools]');
    if (!tools || typeof locate !== 'function') throw Error('Changelog requires data-review-tools and a locate callback.');
    const root = document.documentElement;
    const panel = element('aside', '', 'icc-panel');
    panel.id = 'icc-panel';
    bind(panel, '本轮变更', 'Changes', 'aria-label');
    panel.hidden = true;
    const header = element('header');
    header.append(element('h2', ['本轮变更', 'Changes']), element('span', [version, updatedAt].filter(Boolean).join(' · ')),
      button(['关闭', 'Close'], 'icc-close', close));
    const filters = element('div', '', 'icc-filters');
    const list = element('div', '', 'icc-list');
    const status = element('p', '', 'icc-status');
    status.setAttribute('role', 'status');
    panel.append(header, filters, list, status);
    document.body.append(panel);

    let active = false, composing = false, selection, highlighted, revision = 0, frame = 0;
    const toggle = button('', 'icr-button icc-toggle', () => setActive(!active));
    const hint = element('kbd', 'C');
    hint.setAttribute('aria-hidden', 'true');
    toggle.append(element('span', ['变更', 'Changes']), ' ', hint);
    bind(toggle, '本轮变更 (C)', 'Changes (C)', 'title');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-keyshortcuts', 'C');
    toggle.setAttribute('aria-controls', panel.id);
    tools.insertBefore(toggle, more ? null : tools.querySelector('[data-review-drawer]'));

    const byScreen = new Map();
    const entries = items.map((item, index) => {
      const entry = { ...item, number: String(index + 1), pins: new Map() };
      if (entry.kind !== 'removed' && entry.screen && entry.target) {
        const id = String(entry.screen);
        if (!byScreen.has(id)) byScreen.set(id, []);
        byScreen.get(id).push(entry);
      }
      return entry;
    });
    for (const [kind, labels] of Object.entries({ all: ['全部', 'All'], ...kinds })) {
      const count = kind === 'all' ? entries.length : entries.filter(entry => entry.kind === kind).length;
      if (!count && kind !== 'all') continue;
      const tab = button(labels.map(label => label + ' ' + count), 'icc-filter', () => filter(kind));
      tab.dataset.kind = kind;
      tab.setAttribute('aria-pressed', String(kind === 'all'));
      filters.append(tab);
    }
    let built = false;
    // Review must link notes at mount even when the drawer is never opened.
    document.dispatchEvent(new CustomEvent('prototype:changelog', { detail: { version, items } }));

    function ensureContent() {
      if (built) return;
      for (const entry of entries) {
        const row = button('', 'icc-item', () => select(entry));
        row.dataset.kind = entry.kind;
        const heading = element('strong', entry.title);
        if (Object.hasOwn(kinds, entry.kind)) heading.append(element('span', kinds[entry.kind], 'icc-kind'));
        row.append(element('span', entry.number, 'icc-number'), heading, element('span', entry.summary));
        if (entry.reason) row.append(element('small', ['原因 · ' + entry.reason, 'Reason · ' + entry.reason]));
        entry.row = row;
        list.append(row);
      }
      if (!entries.length) list.append(element('p', ['本轮暂无变更。', 'No changes yet.']));
      built = true;
    }

    function clearSelection() {
      ++revision;
      highlighted?.removeAttribute('data-icc-highlight');
      list.querySelector('[aria-current]')?.removeAttribute('aria-current');
      highlighted = selection = null;
      bind(status, '', '');
    }

    function filter(kind) {
      ensureContent();
      clearSelection();
      for (const tab of filters.children) tab.setAttribute('aria-pressed', String(tab.dataset.kind === kind));
      for (const entry of entries) entry.row.hidden = kind !== 'all' && entry.kind !== kind;
      list.scrollTop = 0;
      refresh();
    }

    function close() {
      setActive(false);
      (more ? document.querySelector('.ic-more-trigger') : toggle)?.focus({ preventScroll: true });
    }

    function setActive(next) {
      if (next === active) return;
      if (next) {
        ensureContent();
        document.dispatchEvent(new CustomEvent(activationEvent, { detail: 'changelog' }));
      }
      active = next;
      root.toggleAttribute('data-icc-active', active);
      toggle.setAttribute('aria-pressed', String(active));
      toggle.setAttribute('aria-expanded', String(active));
      panel.hidden = !active;
      onToggle?.(active);
      if (active) {
        refresh();
        if (more) panel.querySelector('.icc-close').focus({ preventScroll: true });
      } else {
        removePins();
        filter('all');
      }
    }

    async function select(entry, fromPin = false) {
      if (!active || entry.row.hidden) return;
      clearSelection();
      const serial = revision;
      entry.row.setAttribute('aria-current', 'true');
      if (fromPin) entry.row.scrollIntoView({ block: 'nearest' });
      if (entry.kind === 'removed') {
        bind(status, '此项已移除，页面上不再显示。', 'This item has been removed from the page.');
        return;
      }
      try {
        if (entry.screen && entry.target) await locate(entry.screen, entry.target);
        if (serial !== revision) return;
        selection = entry;
        refresh();
      } catch {
        if (serial === revision) bind(status, '暂时无法定位，请重试。', 'Could not locate the element. Try again.');
      }
    }

    function removePins(visible) {
      for (const { pins } of entries) {
        for (const [target, pin] of pins) {
          if (visible?.has(pin)) continue;
          pin.remove();
          pins.delete(target);
        }
      }
    }

    function refresh() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (!active) return;
      const placements = [], visible = new Set();
      for (const screen of document.querySelectorAll('[data-screen-id]')) {
        const rows = byScreen.get(screen.dataset.screenId);
        if (!rows) continue;
        const bounds = screen.getBoundingClientRect();
        if (!bounds.width || !bounds.height) continue;
        for (const entry of rows) {
          if (entry.row.hidden) continue;
          for (const target of screen.querySelectorAll('[data-proto-el="' + CSS.escape(entry.target) + '"]')) {
            if (target.closest('[data-screen-id]') !== screen) continue;
            const point = position(target, screen, bounds);
            if (!point) continue;
            let pin = entry.pins.get(target);
            if (!pin) {
              pin = button('', 'icc-pin', event => {
                event.stopPropagation();
                select(entry, true);
              });
              pin.append(element('span', entry.number, 'icc-number'));
              const label = entry.number + ' · ' + entry.title;
              bind(pin, '变更 ' + label, 'Change ' + label, 'aria-label');
              entry.pins.set(target, pin);
            }
            visible.add(pin);
            placements.push({ pin, screen, point });
          }
        }
      }
      // Insert all pins before measuring their badges to avoid a layout per change.
      removePins(visible);
      for (const { pin, screen } of placements) {
        if (pin.parentElement !== screen) screen.append(pin);
      }
      for (const item of placements) {
        const { pin, screen, point } = item;
        const badge = pin.firstElementChild;
        const inside = point.height > 3 * badge.offsetHeight;
        const overlap = 9;
        const left = (inside ? point.x - badge.offsetWidth - 4 : point.x - overlap) - badge.offsetLeft;
        const top = (inside ? point.y + 4 : point.y - badge.offsetHeight + overlap) - badge.offsetTop;
        item.left = Math.max(0, Math.min(left, screen.clientWidth - pin.offsetWidth)) + screen.scrollLeft;
        item.top = Math.max(0, Math.min(top, screen.clientHeight - pin.offsetHeight)) + screen.scrollTop;
      }
      for (const { pin, left, top } of placements) {
        pin.style.left = left + 'px';
        pin.style.top = top + 'px';
      }
      // A scenario change can replace the selected element or make it visible again.
      if (!selection) return;
      const target = selection.pins.keys().next().value;
      if (target === highlighted) return;
      highlighted?.removeAttribute('data-icc-highlight');
      highlighted = target;
      highlighted?.setAttribute('data-icc-highlight', '');
      if (highlighted) bind(status, '', '');
      else bind(status, '当前场景未显示此处，可切换场景查看。', 'Switch scenarios to see this item.');
    }

    function scheduleRefresh(event) {
      if (!active || frame || (event.type === 'scroll' && panel.contains(event.target))) return;
      frame = requestAnimationFrame(refresh);
    }

    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'submit']) {
      document.addEventListener(type, event => {
        if (!active || !event.target.closest?.('[data-screen-id]') || event.target.closest('.icc-pin')) return;
        event.stopImmediatePropagation();
        if (['mousedown', 'click', 'dblclick', 'submit'].includes(type)) event.preventDefault();
      }, true);
    }
    document.addEventListener(activationEvent, event => {
      if (event.detail !== 'changelog') setActive(false);
    });
    document.addEventListener('compositionstart', () => { composing = true; }, true);
    document.addEventListener('compositionend', () => { composing = false; }, true);
    document.addEventListener('keydown', event => {
      if (composing || event.isComposing || event.keyCode === 229 || event.defaultPrevented || event.repeat ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"], [role="searchbox"], [role="combobox"]')) return;
      if (active && event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
      } else if (event.key.toLowerCase() === 'c') {
        event.preventDefault();
        setActive(!active);
      }
    }, true);
    document.addEventListener('scroll', scheduleRefresh, { capture: true, passive: true });
    window.addEventListener('resize', scheduleRefresh);
    return { refresh };
  }

  return { mount };
})();
