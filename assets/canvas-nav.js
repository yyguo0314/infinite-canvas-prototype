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

  function mount({ stage, container, groups, locate, locateGroup }) {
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

    const entries = groups.map(({ title, pages }) => {
      const frame = document.createElement('div');
      frame.className = 'icn-section';
      frame.dataset.canvasFit = '';
      frame.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('span');
      caption.textContent = title;
      frame.append(caption);
      stage.prepend(frame);

      const heading = document.createElement('h3');
      const label = document.createElement('span');
      label.textContent = title;
      const focusGroup = button(title, 'icn-group', () => {
        const bounds = sectionBounds(pages);
        setOpen(false, true);
        if (bounds) locateGroup(bounds);
      });
      heading.append(label, focusGroup);
      const rows = pages.map(page => {
        const row = button(page.title, 'icn-page', () => {
          setOpen(false, true);
          locate(page.screen);
        });
        return { screen: page.screen, row };
      });
      const section = document.createElement('section');
      section.append(heading, ...rows.map(({ row }) => row));
      panel.append(section);
      return { pages, frame, label, focusGroup, rows };
    });

    function setOpen(open, restoreFocus = false) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) (panel.querySelector('[aria-current="page"]') || panel.querySelector('.icn-page'))?.focus({ preventScroll: true });
      if (restoreFocus) toggle.focus({ preventScroll: true });
    }

    function layoutSections() {
      // Measure every group before changing any frame or menu layout.
      const sections = view === 'canvas' ? entries.map(({ pages }) => sectionBounds(pages)) : [];
      for (const [index, { frame, label, focusGroup }] of entries.entries()) {
        const bounds = sections[index];
        frame.hidden = !bounds;
        focusGroup.hidden = !bounds || !locateGroup;
        label.hidden = !focusGroup.hidden;
        if (!bounds) continue;
        for (const [key, value] of Object.entries(bounds)) frame.style[key] = value + 'px';
      }
    }

    function refresh(nextView, screen) {
      if (view !== nextView && !panel.hidden) setOpen(false, panel.contains(document.activeElement));
      const layoutChanged = view !== nextView || nextView === 'canvas';
      view = nextView;
      if (layoutChanged) layoutSections();
      for (const { rows } of entries) {
        for (const { screen: id, row } of rows) {
          if (view === 'play' && id === screen) row.setAttribute('aria-current', 'page');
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
    layoutSections();
    return { refresh };
  }

  return { mount };
})();
