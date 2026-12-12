// Inline this file after the prototype's markup.
window.PrototypeWalkthrough = (() => {
  const typing = 'input, textarea, select, [contenteditable], [role="textbox"], [role="searchbox"], [role="combobox"]';

  function element(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }

  function button(label, action, className = 'icw-button') {
    const node = element('button', className);
    node.type = 'button';
    node.textContent = label;
    node.addEventListener('click', action);
    return node;
  }

  function mount({ tools, scope, steps, prepare, onLayout }) {
    const panel = element('aside', 'icw-panel');
    panel.id = 'icw-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', '流程导览');
    let index = -1, pending, highlighted, composingTarget;

    const toggle = button('流程导览', () => {
      if (index >= 0) stop(true);
      else {
        document.dispatchEvent(new CustomEvent('prototype:review-activate', { detail: 'walkthrough' }));
        select(0);
        (next.disabled ? exit : next).focus({ preventScroll: true });
      }
    }, 'icw-button icw-toggle');
    toggle.hidden = true;
    toggle.setAttribute('aria-controls', panel.id);
    toggle.setAttribute('aria-expanded', 'false');
    tools.append(toggle);

    const copy = element('div', 'icw-copy');
    copy.setAttribute('role', 'status');
    copy.setAttribute('aria-atomic', 'true');
    const heading = element('div', 'icw-heading');
    const progress = element('span', 'icw-progress');
    const title = document.createElement('strong');
    const point = document.createElement('p');
    heading.append(progress, title);
    copy.append(heading, point);

    const actions = element('div', 'icw-actions');
    const previous = button('上一步', () => select(index - 1));
    const next = button('下一步', () => select(index + 1));
    const exit = button('退出', () => stop(true));
    actions.append(previous, next, exit);
    panel.append(copy, actions);
    scope.append(panel);

    function highlight(node) {
      if (node === highlighted) return;
      highlighted?.removeAttribute('data-icw-target');
      highlighted = node;
      highlighted?.setAttribute('data-icw-target', '');
    }

    function refresh() {
      if (index < 0 || pending) return;
      const step = steps[index];
      const selector = `[data-screen-id="${CSS.escape(step.screen)}"] [data-proto-el="${CSS.escape(step.target)}"]`;
      const target = [...scope.querySelectorAll(selector)].find(node =>
        !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
        node.getClientRects().length && getComputedStyle(node).visibility === 'visible');
      highlight(target);
    }

    async function select(stepIndex) {
      if (toggle.hidden || stepIndex < 0 || stepIndex >= steps.length) return;
      pending?.abort();
      const request = pending = new AbortController();
      index = stepIndex;
      const step = steps[index];
      highlight(null);
      progress.textContent = `${index + 1} / ${steps.length}`;
      title.textContent = step.title;
      point.textContent = step.point;
      previous.disabled = index === 0;
      next.disabled = index === steps.length - 1;
      toggle.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      onLayout?.();
      try {
        await prepare(step, { signal: request.signal });
        if (request.signal.aborted) return;
        pending = null;
        refresh();
      } catch {
        if (request.signal.aborted) return;
        pending = null;
        point.textContent = '暂时无法打开这一步。';
        onLayout?.();
      }
    }

    function stop(restoreFocus = false) {
      if (index < 0) return;
      index = -1;
      pending?.abort();
      pending = null;
      highlight(null);
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      onLayout?.();
      if (restoreFocus) toggle.focus({ preventScroll: true });
    }

    function setView(view) {
      toggle.hidden = view !== 'play' || !steps.length;
      if (toggle.hidden) stop();
    }

    document.addEventListener('prototype:review-activate', event => {
      if (event.detail !== 'walkthrough') stop();
    });
    document.addEventListener('compositionstart', event => { composingTarget = event.target; }, true);
    document.addEventListener('compositionend', () => { composingTarget = null; }, true);
    document.addEventListener('keydown', event => {
      if (index < 0 || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
          event.target === composingTarget || event.target.closest?.(typing) ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
      if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape') stop(true);
      else select(index + (event.key === 'ArrowRight' ? 1 : -1));
    }, true);

    return { setView, refresh };
  }

  return { mount };
})();
