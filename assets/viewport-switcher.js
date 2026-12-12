// Inline this file after the prototype's markup.
window.PrototypeViewportSwitcher = (() => {
  function mount({ container, presets, initial, onChange }) {
    if (!container || !presets?.length || new Set(presets.map(preset => preset.id)).size !== presets.length ||
        presets.some(({ id, width, height }) => !id || !Number.isFinite(width) || width <= 0 ||
          !Number.isFinite(height) || height <= 0)) {
      throw new Error('Viewport switcher requires a container and presets with unique IDs and positive dimensions.');
    }

    let current = presets.find(preset => preset.id === initial) || presets[0];
    container.hidden = true;
    container.classList.add('icv-switcher');
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', '预览尺寸');
    const buttons = presets.map(preset => {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = `${preset.width} × ${preset.height}`;
      const label = document.createElement('span');
      label.className = 'icv-label';
      label.textContent = preset.label + ' ';
      button.append(label, String(preset.width));
      button.setAttribute('aria-label', button.textContent);
      button.setAttribute('aria-pressed', String(preset === current));
      button.addEventListener('click', () => select(preset.id));
      return button;
    });
    container.append(...buttons);

    function select(id) {
      const next = presets.find(preset => preset.id === id);
      if (!next || next === current) return;
      current = next;
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(presets[index] === current)));
      onChange?.(current);
    }

    function setView(view) {
      container.hidden = view !== 'play';
    }

    return { setView, getPreset: () => current, select };
  }

  return { mount };
})();
