// One camera per prototype. The host keeps the product state and lays out the screens.
window.PrototypeCamera = (() => {
  function mount({ viewport, stage, surface, zoomLabel, onGesture }) {
    const grid = document.createElement('div');
    grid.className = 'ic-grid';
    surface.append(grid);
    viewport.classList.add('ic-camera');
    surface.classList.add('ic-pan');
    stage.classList.add('ic-stage');

    let x = 0, y = 0, scale = 1;
    let play = false, frame = 0, idle, drag, box, transition;
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    function paint() {
      stage.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
      if (play) return;
      const pitch = Math.max(12, 22 * scale);
      grid.style.transform = `translate3d(${x % pitch}px,${y % pitch}px,0) scale(${pitch / 12})`;
      const percent = scale * 100;
      const label = (percent < 10 ? Number(percent.toPrecision(2)) : Math.round(percent)) + '%';
      if (zoomLabel && zoomLabel.textContent !== label) zoomLabel.textContent = label;
    }

    const displayedPose = () => new DOMMatrixReadOnly(getComputedStyle(stage).transform);
    const currentScale = () => transition ? displayedPose().a : scale;
    function interrupt() {
      if (!transition) return;
      // The destination is already in the inline style. Start at the *visible* pose.
      const matrix = displayedPose();
      x = matrix.e;
      y = matrix.f;
      scale = matrix.a;
      transition.cancel();
      transition = null;
      paint();
    }

    function settle() {
      stage.style.willChange = '';
      grid.style.willChange = '';
      box = null;
    }
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        stage.style.willChange = grid.style.willChange = 'transform';
        paint();
        onGesture?.({ x, y, scale });
        clearTimeout(idle);
        idle = setTimeout(settle, 160);
      });
    }
    function cancelInput() {
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(idle);
      settle();
      if (drag && surface.hasPointerCapture(drag.id)) surface.releasePointerCapture(drag.id);
      drag = null;
      interrupt();
    }

    // Older hosts still call this during layout. Fit no longer limits manual zoom.
    function setFitScale() {}

    function moveTo(pose, smooth = false) {
      cancelInput();
      const from = stage.style.transform;
      ({ x, y, scale } = pose);
      paint();
      if (!smooth || play || reduceMotion.matches || from === stage.style.transform) return;
      const animation = transition = stage.animate(
        [{ transform: from }, { transform: stage.style.transform }],
        { duration: 240, easing: 'cubic-bezier(.24,.76,.24,1)' }
      );
      return animation.finished.catch(() => {}).finally(() => {
        if (transition === animation) transition = null;
      });
    }

    function zoomTo(next, px = viewport.clientWidth / 2, py = viewport.clientHeight / 2) {
      if (play || !Number.isFinite(next) || next <= 0) return;
      interrupt();
      const value = Math.min(1.5, next);
      if (value === scale) return;
      const ratio = value / scale;
      x = px - (px - x) * ratio;
      y = py - (py - y) * ratio;
      scale = value;
      schedule();
    }
    function wheel(event) {
      if (event.defaultPrevented || !event.deltaY) return;
      // At thumbnail size the page under the cursor should not consume the wheel.
      if (event.target !== surface) {
        if (!stage.contains(event.target)) return;
        if (!event.ctrlKey && !event.metaKey && currentScale() >= .29) return;
      }
      event.preventDefault();
      interrupt();
      box ||= viewport.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1;
      zoomTo(scale * Math.exp(-event.deltaY * unit * .0017), event.clientX - box.left, event.clientY - box.top);
    }
    const clearBox = () => { box = null; };
    new ResizeObserver(clearBox).observe(viewport);
    window.addEventListener('scroll', clearBox, { passive: true, capture: true });
    const wheelOptions = { passive: false, capture: true };
    viewport.addEventListener('wheel', wheel, wheelOptions);
    surface.addEventListener('pointerdown', event => {
      if (play || drag || event.button !== 0 || !event.isPrimary) return;
      interrupt();
      surface.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    surface.addEventListener('pointermove', event => {
      if (event.pointerId !== drag?.id) return;
      x += event.clientX - drag.x;
      y += event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      schedule();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(type, event => {
        if (drag?.id === event.pointerId) drag = null;
      });
    }

    // Call once before the first setView. Read the live screen and pose at pagehide,
    // including any wheel input that has not reached the next animation frame.
    function rememberView(getScreen) {
      const project = document.documentElement.dataset.prototypeId;
      const key = 'prototype-view/v1/' + JSON.stringify([project, location.pathname]);
      const params = new URLSearchParams(location.hash.slice(1));
      const link = JSON.stringify([params.get('view'), params.get('page')]);
      window.addEventListener('pagehide', () => {
        const entry = { link, view: play ? 'play' : 'canvas', screen: getScreen() };
        if (!play) entry.pose = { x, y, scale };
        try { sessionStorage.setItem(key, JSON.stringify(entry)); } catch { /* Storage may be blocked. */ }
      });

      // A freshly opened link should work even if its opener copied sessionStorage.
      if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return null;
      let saved;
      try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
      if (saved?.link !== link || !['play', 'canvas'].includes(saved.view) ||
          typeof saved.screen !== 'string' || !saved.screen) return null;
      const { view, screen, pose } = saved;
      const valid = view === 'canvas' && pose && [pose.x, pose.y, pose.scale].every(Number.isFinite) &&
        pose.scale > 0 && pose.scale <= 1.5;
      return { view, screen, pose: valid ? { x: pose.x, y: pose.y, scale: pose.scale } : null };
    }

    // Remember the intended offset if a taller layout temporarily clamps scrollTop.
    const scroll = new WeakMap();
    function setView(view, layout, { initial = false } = {}) {
      cancelInput();
      // A new host with no displayed screens has no scroll state to capture.
      // Measuring hidden pages here would force layout before the first selection.
      const ports = initial ? [] : stage.querySelectorAll('[data-screen-id], [data-scroll-key]');
      for (const node of ports) {
        if (!node.getClientRects().length) continue;
        const last = scroll.get(node);
        const { scrollLeft: left, scrollTop: top } = node;
        scroll.set(node, {
          x: last?.left === left ? last.x : left,
          y: last?.top === top ? last.y : top
        });
      }
      play = view === 'play';
      surface.hidden = play;
      if (play) viewport.removeEventListener('wheel', wheel, wheelOptions);
      else viewport.addEventListener('wheel', wheel, wheelOptions);
      layout();
      for (const node of ports) {
        const saved = scroll.get(node);
        if (!saved || !node.getClientRects().length) continue;
        let left = node.scrollLeft, top = node.scrollTop;
        if (left !== saved.x || top !== saved.y) {
          node.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
          left = node.scrollLeft;
          top = node.scrollTop;
        }
        saved.left = left;
        saved.top = top;
      }
    }
    paint();
    return { moveTo, zoomTo, setFitScale, setView, rememberView, get scale() { return currentScale(); } };
  }
  return { mount };
})();
