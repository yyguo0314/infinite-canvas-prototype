// Inline this file after the canvas markup.
window.PrototypeStyleOverview = (() => {
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function heading(tag, zh, en) {
    const node = element(tag, zh);
    window.PrototypePreferences?.bind(node, zh, en);
    return node;
  }

  function section(zh, en, body) {
    const group = element('div', '', 'ico-section');
    group.append(heading('h3', zh, en), body);
    return group;
  }

  function mount({ container, colors, typography, controls, open = true }) {
    const card = element('details', '', 'ico-card');
    card.open = open;
    const palette = element('ul', '', 'ico-palette');
    for (const [label, color] of colors) {
      const item = element('li');
      const swatch = element('span', '', 'ico-swatch');
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');
      item.append(swatch, label);
      palette.append(item);
    }
    card.append(heading('summary', '视觉概览', 'Style overview'), section('色板', 'Palette', palette),
      section('字体层级', 'Typography', typography), section('控件样张', 'Controls', controls));
    container.append(card);
    return card;
  }

  return { mount };
})();
