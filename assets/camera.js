// One camera per prototype. The host keeps the product state and lays out the screens.
window.PrototypeCamera = (() => {
  function mount({ viewport, stage, surface, zoomLabel, onGesture }) {
    const grid = document.createElement('div');
    grid.className = 'ic-grid';
    surface.append(grid);
    viewport.classList.add('ic-camera');
    surface.classList.add('ic-pan');
    stage.classList.add('ic-stage');

    let x = 0, y = 0, scale = 1, minimum = .35, fitMinimum = .35;
    let play = false, frame = 0, idle, drag, box, transition;
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    function paint() {
      stage.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
      if (play) return;
      const pitch = Math.max(12, 22 * scale);
      grid.style.transform = `translate3d(${x % pitch}px,${y % pitch}px,0) scale(${pitch / 12})`;
      const label = Math.round(scale * 100) + '%';
      if (zoomLabel && zoomLabel.textContent !== label) zoomLabel.textContent = label;
    }

    const displayedPose = () => new DOMMatrixReadOnly(getComputedStyle(stage).transform);
    function interrupt() {
      if (!transition) return;
      // The destination is already in the inline style. Start at the *visible* pose.
      const matrix = displayedPose();
      x = matrix.e;
      y = matrix.f;
      scale = matrix.a;
      minimum = Math.min(minimum, scale);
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

    // The host knows the bounds, padding and space reserved for its tools.
    // Keep this separate from the temporary scale of a page or connector.
    function setFitScale(value) {
      if (!Number.isFinite(value) || value <= 0) return;
      fitMinimum = Math.min(.35, value);
      minimum = Math.min(fitMinimum, scale);
    }

    function moveTo(pose, smooth = false) {
      cancelInput();
      const from = stage.style.transform;
      ({ x, y, scale } = pose);
      minimum = Math.min(fitMinimum, scale);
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
      if (play) return;
      interrupt();
      const value = Math.max(minimum, Math.min(1.5, next));
      if (value === scale) return;
      const ratio = value / scale;
      x = px - (px - x) * ratio;
      y = py - (py - y) * ratio;
      scale = value;
      schedule();
    }
    function wheel(event) {
      if (event.defaultPrevented || !event.deltaY) return;
      const overScreen = event.target.closest('[data-screen-id]');
      if (event.target !== surface && !(overScreen && (event.ctrlKey || event.metaKey))) return;
      event.preventDefault();
      interrupt();
      box ||= viewport.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1;
      zoomTo(scale * Math.exp(-event.deltaY * unit * .0017), event.clientX - box.left, event.clientY - box.top);
    }
    const clearBox = () => { box = null; };
    new ResizeObserver(clearBox).observe(viewport);
    window.addEventListener('scroll', clearBox, { passive: true, capture: true });
    viewport.addEventListener('wheel', wheel, { passive: false });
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

    // Remember the intended offset if a taller layout temporarily clamps scrollTop.
    const scroll = new WeakMap();
    function setView(view, layout) {
      cancelInput();
      const ports = stage.querySelectorAll('[data-screen-id], [data-scroll-key]');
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
      if (play) viewport.removeEventListener('wheel', wheel);
      else viewport.addEventListener('wheel', wheel, { passive: false });
      layout();
      for (const node of ports) {
        const saved = scroll.get(node);
        if (!saved || !node.getClientRects().length) continue;
        node.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
        saved.left = node.scrollLeft;
        saved.top = node.scrollTop;
      }
    }
    paint();
    return { moveTo, zoomTo, setFitScale, setView, get scale() { return transition ? displayedPose().a : scale; } };
  }
  return { mount };
})();
