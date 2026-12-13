// Inline this file after the prototype's markup.
window.PrototypePreviewHints = (() => {
  let highlighted = [];
  let timeout;

  function isVisible(control, bounds, clips) {
    if (control.closest('[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"]') ||
        control.matches(':disabled') || !control.getClientRects().length ||
        getComputedStyle(control).visibility !== 'visible') return false;
    const box = control.getBoundingClientRect();
    let left = Math.max(bounds.left, box.left, 0);
    let top = Math.max(bounds.top, box.top, 0);
    let right = Math.min(bounds.right, box.right, innerWidth);
    let bottom = Math.min(bounds.bottom, box.bottom, innerHeight);
    for (let node = control.parentElement; node && right > left && bottom > top; node = node.parentElement) {
      // A fixed viewport may be the only body child. Its zero-height body
      // propagates overflow to the viewport, already intersected above.
      if (node === document.documentElement) break;
      let clip = clips.get(node);
      if (clip === undefined) {
        const { overflowX, overflowY, position } = getComputedStyle(node);
        const x = overflowX !== 'visible', y = overflowY !== 'visible';
        clip = { x, y, fixed: position === 'fixed', rect: x || y ? node.getBoundingClientRect() : null };
        clips.set(node, clip);
      }
      const { rect } = clip;
      if (clip.x) {
        left = Math.max(left, rect.left);
        right = Math.min(right, rect.right);
      }
      if (clip.y) {
        top = Math.max(top, rect.top);
        bottom = Math.min(bottom, rect.bottom);
      }
      if (clip.fixed) break;
    }
    return right - left >= 4 && bottom - top >= 4;
  }

  function clear() {
    clearTimeout(timeout);
    for (const control of highlighted) control.removeAttribute('data-icp-hint');
    highlighted = [];
  }

  function show(scope, selector, accepts) {
    // Extend the current hint on repeated clicks without flashing the content.
    clearTimeout(timeout);
    const bounds = scope.getBoundingClientRect();
    const clips = new Map();
    const visible = [...scope.querySelectorAll(selector)].filter(control =>
      isVisible(control, bounds, clips) && (!accepts || accepts(control)));
    for (const control of highlighted) {
      if (!visible.includes(control)) control.removeAttribute('data-icp-hint');
    }
    for (const control of visible) control.setAttribute('data-icp-hint', '');
    highlighted = visible;
    timeout = setTimeout(clear, 950);
  }

  return { show, clear };
})();
