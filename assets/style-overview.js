// Inline this file after the canvas markup.
window.PrototypeStyleOverview = (() => {
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function section(title, body) {
    const group = element('div', '', 'ico-section');
    group.append(element('h3', title), body);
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
    card.append(element('summary', '视觉概览'), section('色板', palette),
      section('字体层级', typography), section('控件样张', controls));
    container.append(card);
    return card;
  }

  return { mount };
})();
