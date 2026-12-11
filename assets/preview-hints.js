// Inline this file after the prototype's markup.
window.PrototypePreviewHints = (() => {
  let highlighted = [];
  let timeout;

  function isVisible(control, bounds) {
    if (control.closest('[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"]') ||
        control.matches(':disabled') || !control.getClientRects().length ||
        getComputedStyle(control).visibility !== 'visible') return false;
    const box = control.getBoundingClientRect();
    let left = Math.max(bounds.left, box.left, 0);
    let top = Math.max(bounds.top, box.top, 0);
    let right = Math.min(bounds.right, box.right, innerWidth);
    let bottom = Math.min(bounds.bottom, box.bottom, innerHeight);
    for (let node = control.parentElement; node && right > left && bottom > top; node = node.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(node);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const clip = node.getBoundingClientRect();
      if (overflowX !== 'visible') {
        left = Math.max(left, clip.left);
        right = Math.min(right, clip.right);
      }
      if (overflowY !== 'visible') {
        top = Math.max(top, clip.top);
        bottom = Math.min(bottom, clip.bottom);
      }
    }
    return right - left >= 4 && bottom - top >= 4;
  }

  function clear() {
    clearTimeout(timeout);
    for (const control of highlighted) control.removeAttribute('data-icp-hint');
    highlighted = [];
  }

  function show(scope, selector) {
    // Extend the current hint on repeated clicks without flashing the content.
    clearTimeout(timeout);
    const bounds = scope.getBoundingClientRect();
    const visible = [...scope.querySelectorAll(selector)].filter(control => isVisible(control, bounds));
    for (const control of highlighted) {
      if (!visible.includes(control)) control.removeAttribute('data-icp-hint');
    }
    for (const control of visible) control.setAttribute('data-icp-hint', '');
    highlighted = visible;
    timeout = setTimeout(clear, 950);
  }

  return { show, clear };
})();
