// Inline this file once, after the prototype's markup.
window.PrototypeSpecs = (() => {
  const screenSelector = '[data-screen-id]';
  const activationEvent = 'prototype:review-activate';
  const t = window.PrototypePreferences?.t ?? (zh => zh);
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

  function targets(rule) {
    return document.querySelectorAll(`[data-screen-id="${CSS.escape(rule.screen)}"] [data-proto-el="${CSS.escape(rule.target)}"]`);
  }

  function anchor(target, screen, bounds) {
    if (target.closest('[hidden], [inert], [aria-hidden="true"]') || getComputedStyle(target).visibility !== 'visible') return null;
    const rect = target.getBoundingClientRect();
    let left = Math.max(rect.left, bounds.left), right = Math.min(rect.right, bounds.right);
    let top = Math.max(rect.top, bounds.top), bottom = Math.min(rect.bottom, bounds.bottom);
    for (let parent = target.parentElement; parent && parent !== screen; parent = parent.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(parent);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const clip = parent.getBoundingClientRect();
      if (overflowX !== 'visible') {
        left = Math.max(left, clip.left);
        right = Math.min(right, clip.right);
      }
      if (overflowY !== 'visible') {
        top = Math.max(top, clip.top);
        bottom = Math.min(bottom, clip.bottom);
      }
    }
    return right > left && bottom > top ? { right, top } : null;
  }

  function formatSummary({ title, description, sections = [], flows = [], scenarios = [], walkthrough = [], changelog }, ruleGroups) {
    const prose = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    const section = (level, heading, body) => body && (heading ? `${level} ${heading}\n\n${body}` : body);
    const pageTitles = new Map();
    const modules = sections.map(group => {
      const pages = (group.pages || []).flatMap(page => {
        const name = prose(page.title);
        if (!name) return [];
        if (page.screen) pageTitles.set(page.screen, name);
        return [`- ${name}`];
      });
      return section('###', prose(group.title), pages.join('\n'));
    }).filter(Boolean);

    const paths = flows.flatMap(flow => {
      const from = pageTitles.get(flow.from?.screen);
      const to = pageTitles.get(flow.to?.screen);
      const group = prose(flow.group);
      const trigger = prose(flow.label);
      if (!from || !to) return [];
      return [`- ${group ? `**${group}** · ` : ''}${from}${trigger ? ` —(${trigger})→ ` : ' → '}${to}`];
    });

    const states = scenarios.flatMap(scenario => {
      const name = prose(scenario.title);
      const detail = prose(scenario.description);
      return name ? [`- **${name}**${detail ? ' ' + detail : ''}`] : [];
    });

    const requirements = ruleGroups.map(group => {
      const entries = group.rules.flatMap(rule => {
        const name = prose(rule.title);
        if (!name) return [];
        const number = `${rule.number}. `;
        const indent = ' '.repeat(number.length);
        const detail = prose(rule.description);
        const boundary = prose(rule.boundary);
        const lines = [`${number}**${name}**`];
        if (detail) lines.push(`${indent}- ${detail}`);
        if (boundary) lines.push(`${indent}- **${t('边界条件', 'Edge cases')}** ${boundary}`);
        return [lines.join('\n')];
      });
      return section('###', prose(group.title), entries.join('\n'));
    }).filter(Boolean);

    const steps = walkthrough.flatMap((step, index) => {
      const name = prose(step.title);
      const point = prose(step.point);
      return name ? [`${index + 1}. **${name}**${point ? ' · ' + point : ''}`] : [];
    });

    const kinds = { added: t('新增', 'Added'), changed: t('调整', 'Changed'), removed: t('移除', 'Removed') };
    const changes = (changelog?.items || []).flatMap(item => {
      const name = prose(item.title);
      if (!name || !Object.hasOwn(kinds, item.kind)) return [];
      const detail = prose(item.summary), reason = prose(item.reason);
      return [`- **${kinds[item.kind]} · ${name}**${detail ? ' ' + detail : ''}${reason ? '\n  - **' + t('原因', 'Reason') + '** ' + reason : ''}`];
    });

    const name = prose(title);
    return [
      name && `# ${name}`, prose(description),
      section('##', t('模块与页面清单', 'Modules and pages'), modules.join('\n\n')),
      section('##', t('页面流转路径', 'Page flows'), paths.join('\n')),
      section('##', t('覆盖场景状态', 'Scenarios'), states.join('\n')),
      section('##', t('核心业务与交互规则', 'Business and interaction rules'), requirements.join('\n\n')),
      section('##', t('评审演示路径', 'Review walkthrough'), steps.join('\n')),
      section('##', [t('本轮变更记录', 'Changes'), prose(changelog?.version)].filter(Boolean).join(' · '), changes.join('\n'))
    ].filter(Boolean).join('\n\n');
  }

  function mountSummary(panel, list, getMarkdown) {
    const text = getMarkdown();
    if (!text) return null;
    const preview = element('textarea', '', 'ics-summary-text');
    preview.id = 'ics-summary-preview';
    preview.readOnly = true;
    preview.value = text;
    preview.hidden = true;
    bind(preview, '产品摘要 Markdown', 'Product summary Markdown', 'aria-label');
    const footer = element('footer', '', 'ics-summary-footer');
    const status = element('p', '', 'ics-summary-status');
    status.setAttribute('role', 'status');
    const actions = element('div', '', 'ics-summary-actions');
    let copyRevision = 0;

    const toggle = button(['预览摘要', 'Preview summary'], 'icr-button ics-summary-toggle', () => {
      const show = preview.hidden;
      clearFeedback();
      setPreview(show);
      (show ? preview : toggle).focus({ preventScroll: true });
    });
    toggle.setAttribute('aria-controls', preview.id);
    toggle.setAttribute('aria-expanded', 'false');
    actions.append(toggle, button(['复制产品摘要', 'Copy summary'], 'icr-button ics-summary-copy', async () => {
      clearFeedback();
      const request = copyRevision;
      try {
        await navigator.clipboard.writeText(preview.value);
      } catch {
        if (request !== copyRevision) return;
        setPreview(true);
        preview.focus({ preventScroll: true });
        preview.select();
        status.textContent = t('已选中摘要，请手动复制。', 'Summary selected. Copy it manually.');
        return;
      }
      if (request === copyRevision) status.textContent = t('已复制产品摘要。', 'Product summary copied.');
    }));
    footer.append(status, actions);
    list.after(preview);
    panel.append(footer);
    document.addEventListener('prototype:languagechange', () => {
      clearFeedback();
      const scrollTop = preview.scrollTop;
      preview.value = getMarkdown();
      preview.scrollTop = scrollTop;
    });

    function setPreview(show) {
      preview.hidden = !show;
      list.hidden = show;
      if (show) bind(toggle, '返回说明', 'Back to specs');
      else bind(toggle, '预览摘要', 'Preview summary');
      toggle.setAttribute('aria-expanded', String(show));
    }

    function clearFeedback() {
      ++copyRevision;
      status.textContent = '';
    }

    return function showRules() {
      clearFeedback();
      setPreview(false);
    };
  }

  function mount({ groups, locate, onToggle, summary } = {}) {
    const more = document.querySelector('[data-review-more]');
    const tools = more || document.querySelector('[data-review-tools]');
    if (!tools || typeof locate !== 'function') throw new Error('Specs require data-review-tools and a locate callback.');
    const root = document.documentElement;
    const panel = element('aside', '', 'ics-panel');
    panel.id = 'ics-panel';
    panel.hidden = true;
    bind(panel, '需求说明', 'Requirements', 'aria-label');
    const header = element('header');
    header.append(element('h2', ['需求说明', 'Requirements']), button(['关闭', 'Close'], 'ics-close', close));
    const list = element('div', '', 'ics-list');
    const status = element('p', '', 'ics-status');
    status.setAttribute('role', 'status');
    status.hidden = true;
    panel.append(header, list, status);
    document.body.append(panel);

    let active = false, selection, highlighted, revision = 0, frame = 0, composingTarget;
    const toggle = button('', 'icr-button ics-toggle', () => setActive(!active));
    const hint = element('kbd', 'S');
    hint.setAttribute('aria-hidden', 'true');
    toggle.append(element('span', ['说明', 'Specs']), ' ', hint);
    bind(toggle, '需求说明 (S)', 'Requirements (S)', 'title');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-keyshortcuts', 'S');
    toggle.setAttribute('aria-controls', panel.id);
    tools.insertBefore(toggle, tools.querySelector(more ? '.icc-toggle' : '.icc-toggle, [data-review-drawer]'));

    const rules = [];
    const byScreen = new Map();
    const ruleGroups = [];
    for (const group of groups) {
      const first = rules.length;
      const id = String(group.screen);
      if (!byScreen.has(id)) byScreen.set(id, []);
      for (const spec of group.rules) {
        const rule = { ...spec, screen: group.screen, number: rules.length + 1, pins: new Map() };
        rules.push(rule);
        byScreen.get(id).push(rule);
      }
      ruleGroups.push({ title: group.title, rules: rules.slice(first) });
    }

    // Keep the panel available to hosts at mount. Build rows and localized
    // Markdown once, before the first opening can trigger layout or focus.
    let showRules, built = false;
    function ensureContent() {
      if (built) return;
      for (const group of ruleGroups) {
        const section = element('section');
        section.append(element('h3', group.title));
        for (const rule of group.rules) {
          rule.row = button('', 'ics-rule', () => select(rule));
          const copy = element('span', '', 'ics-rule-copy');
          copy.append(element('strong', rule.title), element('span', rule.description), element('small', rule.boundary));
          rule.row.append(element('span', String(rule.number), 'ics-number'), copy);
          section.append(rule.row);
        }
        list.append(section);
      }
      if (summary) showRules = mountSummary(panel, list, () => formatSummary(summary, ruleGroups));
      built = true;
    }

    function clearSelection() {
      highlighted?.removeAttribute('data-ics-highlight');
      selection?.row.removeAttribute('aria-current');
      highlighted = selection = null;
      status.hidden = true;
    }

    function close() {
      setActive(false);
      (more ? document.querySelector('.ic-more-trigger') : toggle)?.focus({ preventScroll: true });
    }

    function setActive(next) {
      if (active === next) return;
      if (next) {
        ensureContent();
        document.dispatchEvent(new CustomEvent(activationEvent, { detail: 'spec' }));
      }
      active = next;
      ++revision;
      root.toggleAttribute('data-ics-active', active);
      toggle.setAttribute('aria-pressed', String(active));
      toggle.setAttribute('aria-expanded', String(active));
      panel.hidden = !active;
      if (!active) {
        clearSelection();
        removePins();
        showRules?.();
      }
      onToggle?.(active);
      refresh();
      if (active && more) panel.querySelector('.ics-close').focus({ preventScroll: true });
    }

    async function select(rule, fromPin = false) {
      if (!active) return;
      const serial = ++revision;
      clearSelection();
      if (fromPin) {
        showRules?.();
        rule.row.scrollIntoView({ block: 'nearest' });
      }
      try {
        await locate(rule.screen, rule.target);
        if (!active || serial !== revision) return;
        highlighted = [...targets(rule)].find(node => {
          const screen = node.closest(screenSelector);
          return screen.dataset.screenId === String(rule.screen) && anchor(node, screen, screen.getBoundingClientRect());
        });
        if (highlighted) {
          selection = rule;
          selection.row.setAttribute('aria-current', 'true');
          highlighted.setAttribute('data-ics-highlight', '');
          return;
        }
        bind(status, '当前场景没有显示这项说明的对应元素。', 'This element is hidden in the current scenario.');
      } catch {
        if (!active || serial !== revision) return;
        bind(status, '暂时无法定位，请重试。', 'Could not locate the element. Try again.');
      }
      status.hidden = false;
    }

    function removePins(visible) {
      for (const { pins } of rules) {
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
      if (highlighted && (!highlighted.isConnected || !highlighted.getClientRects().length || highlighted.closest('[inert]'))) clearSelection();
      // Index the rules, not DOM nodes. Scenarios can replace an entire screen.
      const placements = [], visible = new Set();
      for (const screen of document.querySelectorAll(screenSelector)) {
        const rows = byScreen.get(screen.dataset.screenId);
        if (!rows) continue;
        const bounds = screen.getBoundingClientRect();
        if (!bounds.width || !bounds.height) continue;
        for (const rule of rows) {
          for (const target of screen.querySelectorAll('[data-proto-el="' + CSS.escape(rule.target) + '"]')) {
            if (target.closest(screenSelector) !== screen) continue;
            const point = anchor(target, screen, bounds);
            if (!point) continue;
            let pin = rule.pins.get(target);
            if (!pin) {
              pin = button(String(rule.number), 'ics-pin', event => {
                event.stopPropagation();
                select(rule, true);
              });
              const label = rule.number + ' · ' + rule.title;
              bind(pin, '说明 ' + label, 'Spec ' + label, 'aria-label');
              rule.pins.set(target, pin);
            }
            visible.add(pin);
            placements.push({ pin, screen, point, bounds });
          }
        }
      }
      removePins(visible);
      for (const { pin, screen } of placements) {
        if (pin.parentElement !== screen) screen.append(pin);
      }
      // Convert to unscaled screen coordinates, allowing for the rounded corner.
      const overlap = 9;
      for (const item of placements) {
        const { pin, screen, point, bounds } = item;
        const x = (point.right - bounds.left) * screen.offsetWidth / bounds.width - screen.clientLeft;
        const y = (point.top - bounds.top) * screen.offsetHeight / bounds.height - screen.clientTop;
        item.left = Math.max(0, Math.min(x - overlap, screen.clientWidth - pin.offsetWidth)) + screen.scrollLeft;
        item.top = Math.max(0, Math.min(y - pin.offsetHeight + overlap, screen.clientHeight - pin.offsetHeight)) + screen.scrollTop;
      }
      for (const { pin, left, top } of placements) {
        pin.style.left = left + 'px';
        pin.style.top = top + 'px';
      }
    }

    function scheduleRefresh(event) {
      if (!active || frame || (event.type === 'scroll' && panel.contains(event.target))) return;
      frame = requestAnimationFrame(refresh);
    }

    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'submit']) {
      document.addEventListener(type, event => {
        const node = event.target;
        if (!active || !node.closest?.(screenSelector) || node.closest('.ics-pin')) return;
        event.stopImmediatePropagation();
        if (['mousedown', 'click', 'dblclick', 'submit'].includes(type)) event.preventDefault();
      }, true);
    }
    document.addEventListener(activationEvent, event => {
      if (event.detail !== 'spec') setActive(false);
    });
    document.addEventListener('compositionstart', event => { composingTarget = event.target; }, true);
    document.addEventListener('compositionend', () => { composingTarget = null; }, true);
    document.addEventListener('keydown', event => {
      if (event.isComposing || event.keyCode === 229 || event.target === composingTarget) return;
      if (active && event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
        return;
      }
      if (event.key.toLowerCase() !== 's' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat ||
          event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"], [role="searchbox"], [role="combobox"]')) return;
      event.preventDefault();
      setActive(!active);
    }, true);
    document.addEventListener('scroll', scheduleRefresh, { capture: true, passive: true });
    window.addEventListener('resize', scheduleRefresh);
    return { refresh };
  }

  return { mount };
})();
