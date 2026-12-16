// Inline this file after the canvas markup.
window.PrototypeCanvasNav = (() => {
  function button(label, className, action) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = label;
    node.addEventListener('click', action);
    return node;
  }

  function sectionBounds(pages) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { frame } of pages) {
      const width = frame.offsetWidth, height = frame.offsetHeight;
      if (!width || !height) continue;
      const x = frame.offsetLeft, y = frame.offsetTop;
      left = Math.min(left, x - 16);
      top = Math.min(top, y - 34);
      right = Math.max(right, x + width + 16);
      bottom = Math.max(bottom, y + height + 16);
    }
    return left === Infinity ? null : { left, top, width: right - left, height: bottom - top };
  }

  function mount({ stage, container, groups, locate, locateGroup, playPages = document.querySelector('[data-play-pages]') }) {
    const bind = window.PrototypePreferences?.bind ?? ((node, zh, en, attr) => {
      if (attr) node.setAttribute(attr, zh);
      else node.textContent = zh;
    });
    const panel = document.createElement('nav');
    panel.id = 'icn-directory';
    panel.className = 'icn-panel';
    let view;
    const toggle = button('', 'icn-toggle', () => setOpen(panel.hidden));
    bind(toggle, '目录', 'Pages');
    for (const node of [panel, toggle]) bind(node, '页面目录', 'Page directory', 'aria-label');
    toggle.setAttribute('aria-controls', panel.id);
    container.classList.add('icn-directory');
    container.append(toggle, panel);

    // Keep the individual frames on the canvas. A shared flow can span several sections.
    const families = new Map();
    for (const group of groups) {
      if (!group.flowGroup) continue;
      if (!families.has(group.flowGroup)) families.set(group.flowGroup, []);
      families.get(group.flowGroup).push(group);
    }
    const headings = [];
    function heading(title, group, nested = false) {
      const node = document.createElement(nested ? 'h4' : 'h3');
      const label = document.createElement('span');
      label.textContent = title;
      if (locateGroup) {
        const buttonNode = button(title, 'icn-group', () => {
          if (view !== 'canvas') return;
          const bounds = sectionBounds(group.pages);
          setOpen(false, true);
          if (bounds) locateGroup(bounds, group);
        });
        buttonNode.dataset.flowGroup = group.flowGroup || group.title;
        headings.push({ node, label, buttonNode, nested });
      } else {
        node.append(label);
      }
      return node;
    }

    const rowsByScreen = new Map();
    const entries = groups.map(group => {
      const { title, pages, flowGroup } = group;
      const frame = document.createElement('div');
      frame.className = 'icn-section';
      frame.dataset.canvasFit = '';
      frame.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('span');
      caption.textContent = title;
      frame.append(caption);
      stage.prepend(frame);

      const section = document.createElement('section');
      const family = families.get(flowGroup);
      const nested = family?.length > 1;
      if (nested && family[0] === group) {
        section.append(heading(flowGroup, { title: flowGroup, flowGroup, pages: family.flatMap(part => part.pages) }));
      }
      const sectionTitle = nested ? group.shortTitle || title : title;
      section.append(heading(sectionTitle, group, nested));
      for (const page of pages) {
        const row = button(page.title, 'icn-page', () => {
          setOpen(false, true);
          locate(page.screen);
        });
        if (!rowsByScreen.has(page.screen)) rowsByScreen.set(page.screen, []);
        rowsByScreen.get(page.screen).push(row);
        section.append(row);
      }
      panel.append(section);
      return { pages, frame };
    });
    let currentRows, currentFilter;

    function setOpen(open, restoreFocus = false) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) {
        const target = panel.querySelector('[aria-current="page"]') || panel.querySelector('.icn-page');
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
      if (restoreFocus) toggle.focus({ preventScroll: true });
    }

    function layoutSections() {
      // Measure every group before changing any frame or menu layout.
      const sections = view === 'canvas' ? entries.map(({ pages }) => sectionBounds(pages)) : [];
      for (const [index, { frame }] of entries.entries()) {
        const bounds = sections[index];
        frame.toggleAttribute('hidden', !bounds);
        if (!bounds) continue;
        for (const [key, value] of Object.entries(bounds)) frame.style[key] = value + 'px';
      }
    }

    function refresh(nextView, screen, filter = null) {
      const viewChanged = view !== nextView;
      if (viewChanged && !panel.hidden) setOpen(false);
      view = nextView;
      playPages?.toggleAttribute('hidden', view !== 'play');
      if (viewChanged || view === 'canvas') layoutSections();
      if (viewChanged || filter !== currentFilter) {
        // Play keeps the page list, but group fitting and filtering belong to Canvas.
        for (const { node, label, buttonNode, nested } of headings) {
          if (viewChanged) node.replaceChildren(view === 'canvas' ? buttonNode : label);
          if (!nested) buttonNode.setAttribute('aria-pressed', String(buttonNode.dataset.flowGroup === filter));
        }
        currentFilter = filter;
      }
      const rows = rowsByScreen.get(screen);
      if (rows !== currentRows) {
        currentRows?.forEach(row => row.removeAttribute('aria-current'));
        rows?.forEach(row => row.setAttribute('aria-current', 'page'));
        currentRows = rows;
      }
    }

    function dismiss(event) {
      if (!panel.hidden && !container.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss, true);
    document.addEventListener('keydown', event => {
      if (panel.hidden || event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false, true);
    }, true);
    document.addEventListener('prototype:review-activate', () => setOpen(false));
    const observer = new ResizeObserver(() => {
      if (view === 'canvas') layoutSections();
    });
    for (const group of groups) {
      for (const page of group.pages) observer.observe(page.frame);
    }
    setOpen(false);
    refresh(stage.closest('[data-view]')?.dataset.view === 'play' ? 'play' : 'canvas');
    container.hidden = false;
    return { refresh };
  }

  return { mount, sectionBounds };
})();
