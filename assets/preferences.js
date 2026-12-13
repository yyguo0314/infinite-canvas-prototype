// Inline once in the head, before the other components.
window.PrototypePreferences = (() => {
  const root = document.documentElement;
  const prefix = 'prototype-preferences/v1/' + encodeURIComponent(root.dataset.prototypeId || location.pathname) + '/';
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const choices = {
    theme: ['system', 'light', 'dark'],
    language: ['system', 'zh-CN', 'en']
  };
  const preferences = { theme: 'system', language: 'system' };
  function restore() {
    for (const [key, options] of Object.entries(choices)) {
      let saved;
      try { saved = localStorage.getItem(prefix + key); } catch { /* Session only. */ }
      preferences[key] = options.includes(saved) ? saved : 'system';
    }
  }

  function systemLanguage() {
    for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language]) {
      if (/^zh(-|$)/i.test(tag)) return 'zh-CN';
      if (/^en(-|$)/i.test(tag)) return 'en';
    }
    return 'en';
  }

  let language;
  const t = (zh, en) => language === 'en' ? en : zh;
  const bindings = new WeakMap();

  // Bind only tool labels. Product copy and user input remain untouched.
  function bind(node, zh, en, attribute = null) {
    const update = () => {
      if (attribute) node.setAttribute(attribute, t(zh, en));
      else node.textContent = t(zh, en);
    };
    if (!bindings.has(node)) {
      node.setAttribute('data-ic-label', '');
      bindings.set(node, new Map());
    }
    bindings.get(node).set(attribute, update);
    update();
  }

  function apply() {
    root.dataset.icTheme = preferences.theme === 'system' ? (dark.matches ? 'dark' : 'light') : preferences.theme;
    const next = preferences.language === 'system' ? systemLanguage() : preferences.language;
    if (language === next) return;
    language = next;
    root.lang = language;
    for (const node of document.querySelectorAll('[data-ic-label]')) {
      bindings.get(node)?.forEach(update => update());
    }
    document.dispatchEvent(new Event('prototype:languagechange'));
  }

  // On local navigation or reload after many Blob URLs, opening storage
  // in the head can leave Chrome with an empty journal for the entire page.
  // Use system defaults until mount, before review reads the same store.
  const deferStorage = location.protocol === 'file:' && window === window.top;
  if (!deferStorage) restore();
  apply();
  dark.addEventListener('change', apply);
  window.addEventListener('languagechange', apply);

  function mount({ container = document.querySelector('[data-preferences]') } = {}) {
    if (!container) throw Error('Preferences require a toolbar slot');
    if (deferStorage) {
      restore();
      apply();
    }
    container.setAttribute('data-preferences', '');
    const labelsToBind = [['data-ui-en', null], ['data-ui-aria-en', 'aria-label'], ['data-ui-title-en', 'title']];
    for (const node of document.querySelectorAll('[data-ui-en], [data-ui-aria-en], [data-ui-title-en]')) {
      if (node.closest('[data-screen-id], [data-style-overview]')) continue;
      for (const [attr, target] of labelsToBind) {
        if (node.hasAttribute(attr)) bind(node, target ? node.getAttribute(target) : node.textContent, node.getAttribute(attr), target);
      }
    }

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ic-pref-trigger';
    trigger.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
      <path d="M9.6 3.5 10 2h4l.4 1.5a2.7 2.7 0 0 0 3.3 1.9l1.5-.4 2 3.5-1.1 1.1a3.4 3.4 0 0 0 0 4.8l1.1 1.1-2 3.5-1.5-.4a2.7 2.7 0 0 0-3.3 1.9L14 22h-4l-.4-1.5a2.7 2.7 0 0 0-3.3-1.9l-1.5.4-2-3.5 1.1-1.1a3.4 3.4 0 0 0 0-4.8L2.8 8.5l2-3.5 1.5.4a2.7 2.7 0 0 0 3.3-1.9Z"/>
      <circle cx="12" cy="12" r="3.4"/>
    </svg>`;
    bind(trigger, '设置', 'Settings', 'aria-label');
    bind(trigger, '设置', 'Settings', 'title');
    const panel = document.createElement('div');
    panel.id = 'ic-pref-panel';
    panel.setAttribute('role', 'group');
    bind(panel, '设置', 'Settings', 'aria-label');
    panel.hidden = true;

    const labels = {
      theme: ['主题', 'Theme'], language: ['语言', 'Language'],
      system: ['跟随系统', 'System'], light: ['明亮', 'Light'], dark: ['暗黑', 'Dark'],
      'zh-CN': ['简体中文', '简体中文'], en: ['English', 'English']
    };
    for (const [key, options] of Object.entries(choices)) {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      bind(legend, ...labels[key]);
      group.append(legend);
      for (const option of options) {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'ic-pref-' + key;
        radio.value = option;
        radio.checked = preferences[key] === option;
        radio.addEventListener('change', () => {
          preferences[key] = option;
          try { localStorage.setItem(prefix + key, option); } catch { /* Session only. */ }
          apply();
        });
        const text = document.createElement('span');
        if (key === 'language' && option !== 'system') text.lang = option;
        bind(text, ...labels[option]);
        label.append(radio, text);
        group.append(label);
      }
      panel.append(group);
    }
    container.append(trigger, panel);

    // Keep secondary tools outside the scrolling strip. Older toolbars have no slot.
    const more = container.querySelector('[data-more-tools]');
    let current;
    function dismissPanel(restoreFocus = false) {
      if (!current) return;
      const { button, content } = current;
      current = null;
      content.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (restoreFocus) button.focus({ preventScroll: true });
    }
    function wire(button, content, initial) {
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', content.id);
      button.addEventListener('click', () => {
        const open = content.hidden;
        dismissPanel();
        if (!open) return;
        current = { button, content };
        content.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        content.querySelector(initial)?.focus({ preventScroll: true });
      });
    }
    wire(trigger, panel, 'input:checked');
    if (more) {
      more.id ||= 'ic-more-panel';
      more.hidden = true;
      more.setAttribute('role', 'group');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ic-more-trigger';
      button.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/>
      </svg>`;
      bind(button, '更多工具', 'More tools', 'aria-label');
      bind(button, '更多工具', 'More tools', 'title');
      bind(more, '更多工具', 'More tools', 'aria-label');
      more.before(button);
      wire(button, more, '[data-review-more] button');
      more.addEventListener('click', event => {
        if (event.target.closest('button')) dismissPanel(more.contains(document.activeElement));
      });
      document.addEventListener('prototype:review-activate', () => {
        if (current?.content === more) dismissPanel(more.contains(document.activeElement));
      });
    }
    const dismiss = event => {
      if (current && !container.contains(event.target)) dismissPanel();
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss, true);
    window.addEventListener('keydown', event => {
      if (!current || event.key !== 'Escape' || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopPropagation();
      dismissPanel(true);
    }, true);
  }

  return { mount, bind, t, get language() { return language; } };
})();
