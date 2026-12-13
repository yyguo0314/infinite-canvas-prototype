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
    const frames = pages.map(page => page.frame).filter(frame => frame.offsetWidth && frame.offsetHeight);
    if (!frames.length) return null;
    const left = Math.min(...frames.map(frame => frame.offsetLeft)) - 16;
    const top = Math.min(...frames.map(frame => frame.offsetTop)) - 34;
    const right = Math.max(...frames.map(frame => frame.offsetLeft + frame.offsetWidth)) + 16;
    const bottom = Math.max(...frames.map(frame => frame.offsetTop + frame.offsetHeight)) + 16;
    return { left, top, width: right - left, height: bottom - top };
  }

  function mount({ stage, container, groups, locate, locateGroup, playPages = document.querySelector('[data-play-pages]') }) {
    const bind = window.PrototypePreferences?.bind ?? ((node, zh, en, attr) => {
      if (attr) node.setAttribute(attr, zh);
      else node.textContent = zh;
    });
    const panel = document.createElement('nav');
    panel.id = 'icn-directory';
    panel.className = 'icn-panel';
    let view = 'canvas';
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
    function heading(title, group, nested = false) {
      const node = document.createElement(nested ? 'h4' : 'h3');
      if (locateGroup) {
        const buttonNode = button(title, 'icn-group', () => {
          const bounds = sectionBounds(group.pages);
          setOpen(false, true);
          if (bounds) locateGroup(bounds, group);
        });
        buttonNode.dataset.flowGroup = group.flowGroup || group.title;
        node.append(buttonNode);
      } else {
        const label = document.createElement('span');
        label.textContent = title;
        node.append(label);
      }
      return node;
    }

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
      const rows = pages.map(page => {
        const row = button(page.title, 'icn-page', () => {
          setOpen(false, true);
          locate(page.screen);
        });
        return { screen: page.screen, row };
      });
      section.append(...rows.map(({ row }) => row));
      panel.append(section);
      return { pages, frame, rows };
    });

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
        frame.hidden = !bounds;
        if (!bounds) continue;
        for (const [key, value] of Object.entries(bounds)) frame.style[key] = value + 'px';
      }
    }

    function refresh(nextView, screen, filter = null) {
      if (view !== nextView && !panel.hidden) setOpen(false);
      const layoutChanged = view !== nextView || nextView === 'canvas';
      view = nextView;
      container.hidden = view !== 'canvas';
      if (playPages) playPages.hidden = view !== 'play';
      if (layoutChanged) layoutSections();
      for (const heading of panel.querySelectorAll('h3 .icn-group')) {
        heading.setAttribute('aria-pressed', String(heading.dataset.flowGroup === filter));
      }
      for (const { rows } of entries) {
        for (const { screen: id, row } of rows) {
          if (id === screen) row.setAttribute('aria-current', 'page');
          else row.removeAttribute('aria-current');
        }
      }
    }

    document.addEventListener('pointerdown', event => {
      if (!panel.hidden && !container.contains(event.target) && !event.target.closest?.('[data-preferences]')) setOpen(false);
    }, true);
    document.addEventListener('keydown', event => {
      if (panel.hidden || event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false, true);
    }, true);
    document.addEventListener('prototype:review-activate', () => setOpen(false));
    const observer = new ResizeObserver(layoutSections);
    for (const group of groups) {
      for (const page of group.pages) observer.observe(page.frame);
    }
    setOpen(false);
    refresh(view);
    return { refresh };
  }

  return { mount, sectionBounds };
})();
