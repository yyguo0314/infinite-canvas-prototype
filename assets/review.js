// Inline this file once, after the prototype's markup.
window.PrototypeReview = (() => {
  const activationEvent = 'prototype:review-activate';
  const t = window.PrototypePreferences?.t ?? (zh => zh);
  const bind = window.PrototypePreferences?.bind ?? ((node, zh, en, attribute) => {
    if (attribute) node.setAttribute(attribute, zh);
    else node.textContent = zh;
  });
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (Array.isArray(text)) bind(node, ...text);
    else if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };

  function button(label, action, cls = '') {
    const node = el('button', label, 'icr-button ' + cls);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function mount({ locate } = {}) {
    const tools = document.querySelector('[data-review-tools]');
    const moreTools = document.querySelector('[data-review-more]');
    const project = document.documentElement.dataset.prototypeId;
    if (!project || !tools) throw new Error('Review requires data-prototype-id and data-review-tools');
    const prefix = 'prototype-review/v1/' + encodeURIComponent(project) + '/';
    const events = new Map();
    const pins = new Map();
    const notesByScreen = new Map();
    const pinCache = new WeakMap();
    const dirtyScreens = new Set();
    const labels = {
      create: ['新增', 'Added'], revise: ['修改描述', 'Revised'], resolve: ['解决', 'Resolved'],
      reopen: ['重开', 'Reopened'], remove: ['删除', 'Deleted'], edit: ['直接编辑', 'Direct edit'],
      change: ['关联改动', 'Linked changes'], pass: ['复验通过', 'Verified'], fail: ['复验未通过', 'Needs work']
    };
    const statuses = { open: ['待处理', 'Open'], pending: ['待复验', 'To verify'], resolved: ['已解决', 'Resolved'] };
    let notes, edits, timeline, journalChanged = true;
    let mode = '', view = 'notes', active = null, hovered = null, frame = 0;
    let storageIssue, noticeTimer, composingTarget, pinFrame;
    let currentVersion, navigation = 0;

    function surface(tag, cls) {
      const node = el(tag, undefined, 'icr-ui ' + cls);
      node.hidden = true;
      document.body.append(node);
      return node;
    }
    const panel = surface('aside', 'icr-panel');
    panel.id = 'icr-panel';
    bind(panel, '批注面板', 'Notes panel', 'aria-label');
    const pop = surface('section', 'icr-pop');
    const tip = surface('div', 'icr-tip');
    const notice = surface('div', 'icr-notice');
    notice.setAttribute('role', 'status');

    function message(text = storageIssue) {
      clearTimeout(noticeTimer);
      notice.hidden = !text;
      if (text) bind(notice, ...text);
      if (text !== storageIssue) noticeTimer = setTimeout(() => message(), 2800);
    }

    function validChange(item) {
      return item && ['added', 'changed', 'removed'].includes(item.kind) &&
        typeof item.title === 'string' && item.title.trim() && typeof item.summary === 'string' &&
        (item.reason == null || typeof item.reason === 'string') &&
        (item.kind === 'removed' || (typeof item.screen === 'string' && typeof item.target === 'string'));
    }

    function readEvent(key, raw) {
      try {
        const event = JSON.parse(raw);
        const hasStrings = (...fields) => fields.every(field => typeof event[field] === 'string');
        if (key !== prefix + event.id || !Object.hasOwn(labels, event.kind) ||
            typeof event.time !== 'number' || !Number.isFinite(new Date(event.time).getTime())) throw Error();
        if (event.kind === 'create') {
          if (!hasStrings('screen', 'target', 'selector', 'text') || ![event.x, event.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw Error();
        } else if (event.kind === 'edit') {
          if (!hasStrings('screen', 'target') || !Array.isArray(event.changes) || !event.changes.every(c =>
            c && ['text', 'color'].includes(c.type) && typeof c.before === 'string' && typeof c.after === 'string')) throw Error();
        } else if (event.kind === 'change') {
          if (!hasStrings('note', 'version') || !Array.isArray(event.changes) ||
              !event.changes.length || !event.changes.every(validChange)) throw Error();
        } else if (event.kind === 'pass' || event.kind === 'fail') {
          if (!hasStrings('note', 'changeId')) throw Error();
        } else if (!hasStrings('note') || (event.kind === 'revise' && !hasStrings('text'))) {
          throw Error();
        }
        events.set(event.id, event);
        journalChanged = true;
      } catch {
        storageIssue = ['部分历史记录无法读取，已保留原始数据。', 'Some history could not be read. The original data is intact.'];
        message();
      }
    }

    // One immutable key per action lets independent tabs append without replacing each other's history.
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix)) readEvent(key, localStorage.getItem(key));
      }
    } catch {
      storageIssue = ['本机存储不可用，关闭前请复制历史。', 'Local storage is unavailable. Copy your history before closing.'];
      message();
    }

    function record(id, kind, data) {
      const time = Math.max(Date.now(), (timeline.at(-1)?.time || 0) + 1);
      const event = { ...data, kind, time, id };
      events.set(id, event);
      journalChanged = true;
      try {
        localStorage.setItem(prefix + id, JSON.stringify(event));
      } catch {
        storageIssue = ['部分记录仅保留在本页，关闭前请复制历史。', 'Some entries are only on this page. Copy your history before closing.'];
        message();
      }
    }

    function append(kind, data) {
      const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
      record(id, kind, data);
      refresh();
    }

    // Keep a single snapshot per note and prototype version, even after a reload or a failed check.
    function linkChanges({ version, items }) {
      if (typeof version !== 'string' || !version.trim() || !Array.isArray(items)) return;
      const versionChanged = currentVersion !== version;
      currentVersion = version;
      const linked = new Map();
      for (const item of items) {
        if (!Array.isArray(item?.noteIds) || !validChange(item)) continue;
        const { kind, title, summary, reason, screen, target } = item;
        for (const noteId of new Set(item.noteIds)) {
          const note = notes.get(noteId);
          if (!note || note.status === 'deleted') continue;
          const id = 'change/' + noteId + '/' + version;
          if (events.has(id)) continue;
          if (!linked.has(id)) linked.set(id, { note: noteId, version, changes: [] });
          linked.get(id).changes.push({ kind, title, summary, reason, screen, target });
        }
      }
      for (const [id, data] of linked) record(id, 'change', data);
      if (linked.size) refresh();
      else if (versionChanged && !panel.hidden) renderPanel();
    }

    function projectEvents() {
      timeline = [...events.values()].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
      notes = new Map();
      edits = new Map();
      for (const event of timeline) {
        if (event.kind === 'edit') {
          for (const change of event.changes) {
            if (change.type !== 'text') continue;
            if (!edits.has(event.screen)) edits.set(event.screen, new Map());
            const screenEdits = edits.get(event.screen);
            const patch = screenEdits.get(event.target) || { values: new Set() };
            patch.values.add(change.before);
            patch.values.add(change.after);
            patch.after = change.after;
            screenEdits.set(event.target, patch);
          }
        } else if (event.kind === 'create') {
          notes.set(event.id, { ...event, number: notes.size + 1, status: 'open', change: null });
        } else {
          const note = notes.get(event.note);
          if (!note || note.status === 'deleted') continue;
          if (event.kind === 'change') {
            note.change = event;
            if (note.status === 'open') note.status = 'pending';
          } else if (event.kind === 'pass' || event.kind === 'fail') {
            if (note.status !== 'pending' || note.change.id !== event.changeId) continue;
            note.status = event.kind === 'pass' ? 'resolved' : 'open';
          } else if (event.kind === 'revise') {
            note.text = event.text;
            if (note.status === 'pending') note.status = 'open';
          }
          if (event.kind === 'resolve') note.status = 'resolved';
          if (event.kind === 'reopen') note.status = 'open';
          if (event.kind === 'remove') note.status = 'deleted';
        }
      }
      notesByScreen.clear();
      for (const note of notes.values()) {
        if (!unresolved(note)) continue;
        if (!notesByScreen.has(note.screen)) notesByScreen.set(note.screen, []);
        notesByScreen.get(note.screen).push(note);
      }
    }

    function unresolved(note) {
      return note.status === 'open' || note.status === 'pending';
    }

    const screenOf = node => node?.closest('[data-screen-id]');
    function targets(screen, attribute, value) {
      const screenSelector = '[data-screen-id="' + CSS.escape(screen) + '"]';
      return document.querySelectorAll(screenSelector + ' [' + attribute + '="' + CSS.escape(value) + '"]');
    }

    function clampPin(value, start, end, size) {
      const inset = Math.min(size, end - start) / 2;
      return Math.max(start + inset, Math.min(end - inset, value));
    }

    function isVisible(target) {
      return target.isConnected && !target.closest('[hidden], [inert], [aria-hidden="true"]') &&
        getComputedStyle(target).visibility === 'visible' && target.checkVisibility?.({ checkOpacity: true }) !== false;
    }

    function measurePin({ screen, target, note, pin }, bounds) {
      if (!isVisible(target)) return;
      const rect = target.getBoundingClientRect();
      let { left, right, top, bottom } = bounds;
      for (let parent = target.parentElement; parent && parent !== screen; parent = parent.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(parent);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        const clip = parent.getBoundingClientRect();
        if (overflowX !== 'visible') {
          left = Math.max(left, clip.left);
          right = Math.min(right, clip.right);
        }
        if (overflowY !== 'visible') {
          top = Math.max(top, clip.top);
          bottom = Math.min(bottom, clip.bottom);
        }
      }
      if (Math.min(right, rect.right) <= Math.max(left, rect.left) ||
          Math.min(bottom, rect.bottom) <= Math.max(top, rect.top)) return;
      return { screen, pin, bounds, left, top, right, bottom,
        x: rect.left + rect.width * note.x, y: rect.top + rect.height * note.y };
    }

    // Read all target geometry before touching the DOM. Measure the attached
    // badges together too: two- and three-digit numbers can have different widths.
    function positionPins(screens, removed = []) {
      const placements = [];
      for (const screen of screens) {
        const items = pins.get(screen);
        if (!items) continue;
        const bounds = screen.getBoundingClientRect();
        for (const item of items) {
          const point = measurePin(item, bounds);
          if (point) placements.push(point);
          else removed.push(item.pin);
        }
      }
      for (const pin of removed) pin.remove();
      for (const { screen, pin } of placements) {
        if (pin.parentElement === screen) continue;
        bind(pin, '编辑批注 ' + pin.textContent, 'Edit note ' + pin.textContent, 'aria-label');
        screen.append(pin);
      }
      for (const point of placements) {
        const { screen, pin, bounds, left, top, right, bottom } = point;
        const scaleX = bounds.width / screen.offsetWidth, scaleY = bounds.height / screen.offsetHeight;
        const x = clampPin(point.x, left, right, pin.offsetWidth * scaleX);
        const y = clampPin(point.y, top, bottom, pin.offsetHeight * scaleY);
        point.x = (x - bounds.left) / scaleX - screen.clientLeft + screen.scrollLeft;
        point.y = (y - bounds.top) / scaleY - screen.clientTop + screen.scrollTop;
      }
      for (const { pin, x, y } of placements) {
        pin.style.left = x + 'px';
        pin.style.top = y + 'px';
      }
    }

    function schedulePins(event) {
      if (!pins.size || (event.type === 'scroll' && panel.contains(event.target))) return;
      const screen = event.type === 'scroll' && event.target.closest?.('[data-screen-id]');
      dirtyScreens.add(screen || null);
      if (pinFrame) return;
      pinFrame = requestAnimationFrame(() => {
        pinFrame = 0;
        positionPins(dirtyScreens.has(null) ? pins.keys() : dirtyScreens);
        dirtyScreens.clear();
      });
    }

    function renderScreens(playScreen) {
      if (!edits.size) return renderPins(playScreen);
      const screens = playScreen ? [playScreen] : document.querySelectorAll('[data-screen-id]');
      for (const screen of screens) {
        const patches = edits.get(screen.dataset.screenId);
        if (!patches) continue;
        for (const node of screen.querySelectorAll('[data-editable]')) {
          if (node === active?.node || screenOf(node) !== screen) continue;
          const patch = patches.get(node.dataset.editable);
          // An unrelated source revision can change the same label between prototype versions.
          if (patch?.values.has(node.textContent) && node.textContent !== patch.after) {
            node.textContent = patch.after;
          }
        }
      }
      renderPins(playScreen);
    }

    // Revisions replace the note object, and scenarios can replace the target.
    // A button's click handler is reusable only while both identities match.
    function pinFor(note, target) {
      if (!pinCache.has(note)) pinCache.set(note, new WeakMap());
      const cache = pinCache.get(note);
      if (!cache.has(target)) {
        const pin = button(String(note.number), e => {
          e.stopPropagation();
          compose(target, note);
        });
        pin.addEventListener('pointerdown', e => e.stopPropagation());
        pin.addEventListener('mousedown', e => e.stopPropagation());
        pin.className = 'icr-pin';
        pin.dataset.note = note.id;
        cache.set(target, pin);
      }
      return cache.get(target);
    }

    function renderPins(playScreen) {
      const show = notesByScreen.size && (mode === 'note' || !panel.hidden);
      if (!show && !pins.size) return;
      if (pinFrame) cancelAnimationFrame(pinFrame);
      pinFrame = 0;
      dirtyScreens.clear();
      const previous = new Set();
      for (const items of pins.values()) for (const { pin } of items) previous.add(pin);
      pins.clear();
      if (show) {
        const screens = playScreen ? [playScreen] : document.querySelectorAll('[data-screen-id]');
        for (const screen of screens) {
          const group = notesByScreen.get(screen.dataset.screenId);
          if (!group || !screen.getClientRects().length) continue;
          const items = [];
          for (const note of group) {
            for (const target of screen.querySelectorAll('[data-proto-el="' + CSS.escape(note.target) + '"]')) {
              if (screenOf(target) !== screen) continue;
              const pin = pinFor(note, target);
              previous.delete(pin);
              items.push({ screen, target, note, pin });
            }
          }
          if (items.length) pins.set(screen, items);
        }
      }
      positionPins(pins.keys(), [...previous]);
    }

    function historyLine(event, translate = t) {
      const note = notes.get(event.note || event.id);
      const title = note ? '#' + note.number + ' · ' + note.selector : event.target;
      if (event.kind === 'change') {
        const changes = event.changes.map(item => [
          item.kind === 'removed' && translate('已移除', 'Removed'), item.title, item.summary, item.reason
        ].filter(Boolean).join(' · '));
        return [translate(...labels.change), event.version, title].join(' · ') + '\n' + changes.join('\n');
      }
      if (event.kind === 'pass' || event.kind === 'fail') {
        return [translate(...labels[event.kind]), events.get(event.changeId)?.version, title].filter(Boolean).join(' · ');
      }
      const detail = event.kind === 'edit'
        ? event.changes.map(c => (c.type === 'text' ? translate('文案：', 'Text: ') : translate('颜色：', 'Color: ')) +
          (c.before || translate('默认', 'Default')) + ' → ' + c.after).join('\n')
        : event.text;
      return translate(...labels[event.kind]) + ' · ' + title + (detail ? '\n' + detail : '');
    }

    function exportText(history) {
      if (history) return [t('## 批注与编辑历史', '## Note and edit history'), ...timeline.map(e => new Date(e.time).toISOString() + ' ' + historyLine(e))].join('\n\n');
      const lines = ['## UI Prototype Annotations (For AI Coding Agent)', 'File: ' + location.pathname.split('/').at(-1)];
      for (const n of notes.values()) {
        if (n.status !== 'open') continue;
        lines.push('### #' + n.number + ' · ' + n.screen, [
          '- Note ID: ' + n.id,
          '- Selector: ' + n.selector,
          '- Element: ' + n.target,
          '- Feedback: ' + n.text
        ].join('\n'));
      }
      const direct = [];
      for (const event of timeline) {
        if (event.kind !== 'edit') continue;
        const changes = event.changes.filter(c => c.type === 'text');
        // Keep the AI export format stable across interface languages.
        if (changes.length) direct.push(event.screen + ' · ' + historyLine({ ...event, changes }, zh => zh));
      }
      if (direct.length) lines.push('### Direct Edit Log (Sync to Source)', ...direct);
      return lines.join('\n\n');
    }

    function changeDetails(note, item) {
      const change = el('div', undefined, 'icr-change');
      const title = el('div', undefined, 'icr-change-heading');
      title.append(el('strong', note.change.version + ' · ' + item.title));
      if (item.kind === 'removed') {
        title.append(el('small', t('已移除', 'Removed')));
      } else if (note.change.version === currentVersion) {
        title.append(button(t('定位改动', 'Show change'), () => locateNote(note, item), 'icr-show-change'));
      }
      change.append(title, el('span', item.summary));
      if (item.reason) change.append(el('small', t('原因 · ', 'Reason · ') + item.reason));
      return change;
    }

    let expanded = new Set();
    function noteRow(note) {
      const row = el('article');
      row.dataset.status = note.status;
      const details = el('details', undefined, 'icr-note');
      details.dataset.noteId = note.id;
      details.open = expanded.has(note.id);
      const heading = el('summary', undefined, 'icr-note-heading');
      heading.append(el('strong', note.number, 'icr-number'), el('span', note.text, 'icr-note-text'),
        el('small', t(...statuses[note.status]), 'icr-status icr-' + note.status));
      details.append(heading, el('small', note.selector));

      const changes = note.change?.changes || [];
      for (const item of changes) details.append(changeDetails(note, item));

      const actions = el('div', undefined, 'icr-actions');
      if (note.status === 'pending' && note.change.version !== currentVersion) {
        const version = note.change.version;
        details.append(el('p', t('请打开 ' + version + ' 复验。', 'Open ' + version + ' to verify this change.')));
        actions.append(button(t('退回修改', 'Send back'), () => append('reopen', { note: note.id })));
      } else if (note.status === 'pending') {
        const result = { note: note.id, changeId: note.change.id };
        actions.append(button(t('通过', 'Pass'), () => append('pass', result), 'icr-primary'),
          button(t('未通过', 'Needs work'), () => append('fail', result)));
      } else {
        const open = note.status === 'open';
        const linkedTarget = changes.some(item => item.screen === note.screen && item.target === note.target);
        if (!linkedTarget || note.change?.version !== currentVersion) {
          actions.append(button(t('定位', 'Locate'), () => locateNote(note)));
        }
        actions.append(button(open ? t('解决', 'Resolve') : t('重开', 'Reopen'),
          () => append(open ? 'resolve' : 'reopen', { note: note.id })));
      }
      const more = el('details', undefined, 'icr-more');
      const modify = button(t('修改', 'Edit'), () => compose(modify, note));
      if (active?.note?.id === note.id && panel.contains(active.anchor)) {
        active.anchor = modify;
        more.open = true;
      }
      more.append(el('summary', t('更多', 'More')), modify,
        button(t('删除', 'Delete'), () => append('remove', { note: note.id })));
      actions.append(more);
      details.append(actions);
      row.append(details);
      return row;
    }

    let preview = false;
    const listScroll = { notes: 0, history: 0 };
    function renderPanel() {
      drawerButton.textContent = t('批注记录 ', 'Notes ') + [...notes.values()].filter(unresolved).length;
      drawerButton.setAttribute('aria-expanded', String(!panel.hidden));
      if (panel.hidden) return;
      const history = view === 'history';
      const header = el('header');
      const focusedNote = document.activeElement?.closest('.icr-note')?.dataset.noteId;
      const previousList = panel.querySelector('.icr-panel-list');
      if (previousList) {
        listScroll[previousList.dataset.view] = previousList.scrollTop;
        if (previousList.dataset.view === 'notes') {
          expanded = new Set([...previousList.querySelectorAll('.icr-note[open]')].map(row => row.dataset.noteId));
        }
      }
      const tabs = el('div', undefined, 'icr-actions icr-panel-tabs');
      for (const [name, label] of [['notes', t('批注', 'Notes')], ['history', t('历史', 'History')]]) {
        const tab = button(label, () => {
          view = name;
          preview = false;
          renderPanel();
          panel.querySelector('.icr-panel-tabs [aria-pressed="true"]').focus({ preventScroll: true });
        });
        tab.setAttribute('aria-pressed', String(view === name));
        tabs.append(tab);
      }
      header.append(tabs, button(t('关闭', 'Close'), toggleDrawer, 'icr-close'));
      const list = el('section', undefined, 'icr-panel-list');
      list.dataset.view = view;
      if (history) {
        for (const event of [...timeline].reverse()) {
          const row = el('article');
          row.append(el('small', new Date(event.time).toLocaleString(window.PrototypePreferences?.language)), el('p', historyLine(event)));
          list.append(row);
        }
      } else {
        for (const note of notes.values()) {
          if (note.status !== 'deleted') list.append(noteRow(note));
        }
      }
      if (!list.childElementCount) list.append(el('p', history ? t('暂无历史', 'No history yet') : t('暂无批注', 'No notes yet')));
      const output = el('textarea', undefined, 'icr-export-text');
      output.readOnly = true;
      output.setAttribute('aria-label', t('导出文本', 'Export text'));
      if (preview) output.value = exportText(history);
      const footer = el('footer', undefined, 'icr-panel-footer');
      const previewButton = button(preview ? t('返回列表', 'Back to list') : t('预览导出', 'Preview export'), () => {
        preview = !preview;
        renderPanel();
        if (preview) panel.querySelector('.icr-export-text').focus();
        else panel.querySelector('.icr-export-toggle').focus();
      }, 'icr-export-toggle');
      footer.append(previewButton, button(history ? t('复制历史', 'Copy history') : t('复制给 AI', 'Copy for AI'), async () => {
        const text = exportText(history);
        try { await navigator.clipboard.writeText(text); message(['已复制', 'Copied']); }
        catch {
          if (panel.hidden || view !== list.dataset.view) return;
          preview = true;
          renderPanel();
          const field = panel.querySelector('.icr-export-text');
          field.focus();
          field.select();
          message(['已选中文本，可手动复制', 'Text selected. Copy it manually.']);
        }
      }, 'icr-primary'));
      const outputScroll = panel.querySelector('.icr-export-text')?.scrollTop || 0;
      panel.replaceChildren(header, preview ? output : list, footer);
      if (preview) output.scrollTop = outputScroll;
      else {
        list.scrollTop = listScroll[view];
        if (focusedNote) {
          const heading = list.querySelector('[data-note-id="' + CSS.escape(focusedNote) + '"] > summary');
          (heading || tabs.querySelector('[aria-pressed="true"]')).focus({ preventScroll: true });
        }
      }
    }

    async function locateNote(note, change) {
      const { screen, target: targetId } = change || note;
      const request = ++navigation;
      try {
        if (locate) await locate(screen, targetId);
      } catch {
        if (request === navigation) message(['暂时无法定位，请重试。', 'Could not locate the element. Try again.']);
        return;
      }
      if (request !== navigation || panel.hidden) return;
      const target = [...targets(screen, 'data-proto-el', targetId)].find(n => isVisible(n) && n.getBoundingClientRect().width);
      if (!target) return message(['当前场景找不到该元素，记录已保留', 'Element unavailable in this scenario. Your note is saved.']);
      if (change || matchMedia('(max-width: 670px)').matches) {
        setMode('');
        target.focus({ preventScroll: true });
      } else renderScreens();
      if (!locate) target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
      const pin = !change && screenOf(target).querySelector('[data-note="' + CSS.escape(note.id) + '"]');
      (pin || target).animate([{ outline: '4px solid #4f46e5' }, { outline: '0 solid transparent' }], 900);
    }

    function refresh(options) {
      if (active?.kind === 'edit' && !active.node.isConnected) finish(true);
      // Page selection can replay just the visible screen. New events and
      // unscoped refreshes must still update every copy, including hidden ones.
      let playScreen = options?.playScreen;
      if (journalChanged) {
        playScreen = null;
        journalChanged = false;
        projectEvents();
        renderPanel();
      }
      renderScreens(playScreen);
    }

    function toggleDrawer() {
      setMode('', panel.hidden);
      const trigger = moreTools ? document.querySelector('.ic-more-trigger') : drawerButton;
      (panel.hidden ? trigger : panel.querySelector('.icr-close'))?.focus({ preventScroll: true });
    }

    function position() {
      if (!active) return;
      const anchor = active.anchor.isConnected ? active.anchor : panel;
      const rect = anchor.getBoundingClientRect();
      // A mobile keyboard can shrink or pan the visible area without resizing the layout viewport.
      const viewport = window.visualViewport;
      const x = viewport?.offsetLeft || 0, y = viewport?.offsetTop || 0;
      const width = viewport?.width ?? innerWidth, height = viewport?.height ?? innerHeight;
      pop.style.maxHeight = Math.max(0, height - 16) + 'px';
      pop.style.maxWidth = Math.max(0, width - 16) + 'px';
      const left = Math.max(x + 8, Math.min(rect.left, x + width - pop.offsetWidth - 8));
      const below = rect.bottom + 6;
      const preferred = below + pop.offsetHeight <= y + height - 8 ? below : rect.top - pop.offsetHeight - 6;
      const top = Math.max(y + 8, Math.min(preferred, y + height - pop.offsetHeight - 8));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      frame = requestAnimationFrame(position);
    }

    function show(session, ...children) {
      clearHover();
      active = session;
      pop.replaceChildren(...children);
      pop.hidden = false;
      position();
    }

    // Finish the current edit before switching targets. Escape always discards the draft.
    function finish(save) {
      if (!active) return;
      const draft = active;
      active = null;
      cancelAnimationFrame(frame);
      pop.hidden = true;
      if (draft.kind === 'note') {
        const text = draft.input.value.trim();
        if (!save || !text || text === draft.note?.text) return;
        if (draft.note) append('revise', { note: draft.note.id, text });
        else append('create', { ...draft.location, text });
        return;
      }
      const { node, before, screen, target } = draft;
      const text = (node.children.length ? node.innerText : node.textContent).replace(/[\r\n]+/g, ' ');
      node.removeAttribute('contenteditable');
      node.blur();
      if (!save) {
        node.textContent = before;
        return;
      }
      if (node.children.length || node.textContent !== text) node.textContent = text;
      if (text !== before) append('edit', { screen, target, changes: [{ type: 'text', before, after: text }] });
    }

    function compose(anchor, note, point) {
      finish(true);
      if (!mode && panel.hidden) document.dispatchEvent(new CustomEvent(activationEvent, { detail: 'note' }));
      const input = el('textarea');
      bind(input, '批注描述', 'Note description', 'aria-label');
      bind(input, '描述需要修改的地方', 'Describe what needs to change', 'placeholder');
      input.value = note?.text || '';
      const save = button(['保存', 'Save'], () => finish(true), 'icr-primary');
      const actions = el('div', undefined, 'icr-actions');
      save.disabled = !input.value.trim();
      input.oninput = () => { save.disabled = !input.value.trim(); };
      actions.append(save, button(['取消', 'Cancel'], () => finish(false)));
      const location = note ? null : { screen: screenOf(anchor).dataset.screenId, target: anchor.dataset.protoEl, selector: anchor.dataset.selector, ...point };
      const heading = note ? ['修改批注 #' + note.number, 'Edit note #' + note.number] : ['添加批注', 'Add note'];
      show({ kind: 'note', input, note, location, anchor }, el('strong', heading), input, actions);
      input.focus({ preventScroll: true });
    }

    function startEdit(node) {
      if (active?.node === node) return;
      finish(true);
      const before = node.textContent;
      const actions = el('div', undefined, 'icr-actions');
      actions.append(button(['保存', 'Save'], () => finish(true), 'icr-primary'), button(['取消', 'Cancel'], () => finish(false)));
      node.setAttribute('contenteditable', 'plaintext-only');
      show({ kind: 'edit', node, anchor: node, before, screen: screenOf(node).dataset.screenId, target: node.dataset.editable }, actions);
      node.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }

    function clearHover() {
      hovered?.removeAttribute('data-icr-hover');
      hovered = null;
      tip.hidden = true;
    }

    function setMode(next, openDrawer = false) {
      ++navigation;
      finish(true);
      clearHover();
      mode = mode === next ? '' : next;
      if (panel.hidden === openDrawer) {
        panel.hidden = !openDrawer;
        document.documentElement.toggleAttribute('data-icr-drawer', openDrawer);
        renderPanel();
      }
      document.documentElement.dataset.icrMode = mode;
      editButton.setAttribute('aria-pressed', String(mode === 'edit'));
      noteButton.setAttribute('aria-pressed', String(mode === 'note'));
      if (mode || openDrawer) document.dispatchEvent(new CustomEvent(activationEvent, { detail: mode || 'notes' }));
      renderPins();
    }
    const editButton = button('', () => setMode('edit'));
    const noteButton = button('', () => setMode('note'));
    const drawerButton = button('', toggleDrawer);
    drawerButton.dataset.reviewDrawer = '';
    drawerButton.setAttribute('aria-controls', panel.id);
    bind(editButton, '直接编辑 (E)', 'Edit text (E)', 'title');
    bind(noteButton, '添加批注 (A)', 'Add note (A)', 'title');
    for (const [toggle, key, label] of [[editButton, 'E', ['编辑', 'Edit']], [noteButton, 'A', ['批注', 'Annotate']]]) {
      toggle.setAttribute('aria-pressed', 'false');
      toggle.setAttribute('aria-keyshortcuts', key);
      const hint = el('kbd', key);
      hint.setAttribute('aria-hidden', 'true');
      toggle.append(el('span', label), ' ', hint);
    }
    tools.append(editButton, noteButton);
    (moreTools || tools).append(drawerButton);
    document.addEventListener('prototype:languagechange', renderPanel);
    document.addEventListener('prototype:changelog', event => linkChanges(event.detail));
    document.addEventListener(activationEvent, event => {
      if (['edit', 'note', 'notes'].includes(event.detail)) return;
      setMode('');
    });

    const chrome = '[data-review-tools], [data-more-tools], [data-preferences], .icr-ui, .icr-pin';
    function pick(node) {
      if (!mode || node.closest(chrome) || !screenOf(node)) return null;
      if (mode === 'note') return node.closest('[data-proto-el][data-selector]');
      const editable = node.closest('[data-editable]');
      if (editable) return editable;
      const labels = node.closest('button, a, [role="button"]')?.querySelectorAll('[data-editable]');
      return labels?.length === 1 ? labels[0] : null;
    }
    document.addEventListener('pointermove', e => {
      if (mode !== 'note' || active) return;
      const target = pick(e.target);
      if (target !== hovered) {
        clearHover();
        if (target) {
          hovered = target;
          target.setAttribute('data-icr-hover', '');
          tip.textContent = target.dataset.selector;
          tip.hidden = false;
        }
      }
      if (target) {
        tip.style.left = Math.max(0, Math.min(e.clientX + 12, innerWidth - tip.offsetWidth)) + 'px';
        tip.style.top = Math.max(0, Math.min(e.clientY + 14, innerHeight - tip.offsetHeight)) + 'px';
      }
    });

    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) {
      document.addEventListener(type, e => {
        if ((!mode && !active) || e.target.closest(chrome)) return;
        const target = pick(e.target);
        if (type === 'pointerdown' && active && active.node !== target) finish(true);
        if (!target && !(mode && screenOf(e.target))) return;
        e.stopImmediatePropagation();
        if (type !== 'click' && type !== 'dblclick') return;
        if (type === 'dblclick' && target && target === active?.node) return;
        e.preventDefault();
        if (!target || type !== 'click') return;
        if (mode === 'edit') startEdit(target);
        else {
          const rect = target.getBoundingClientRect();
          const fraction = (p, origin, size) => e.detail ? Math.max(0, Math.min(1, (p - origin) / size)) : 0.5;
          compose(target, null, { x: fraction(e.clientX, rect.left, rect.width), y: fraction(e.clientY, rect.top, rect.height) });
        }
      }, true);
    }

    document.addEventListener('compositionstart', e => { composingTarget = e.target; }, true);
    document.addEventListener('compositionend', () => { composingTarget = null; }, true);
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.target === composingTarget) return;
      if (active) {
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey || e.target === active.node))) {
          e.preventDefault();
          e.stopImmediatePropagation();
          finish(e.key !== 'Escape');
        } else if (e.target === active.node) {
          // Keep typing, cursor navigation and native undo inside the edited label.
          e.stopImmediatePropagation();
        }
        return;
      }
      if (e.key === 'Escape' && (!panel.hidden || mode)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (!panel.hidden) {
          toggleDrawer();
        } else {
          const trigger = mode === 'edit' ? editButton : noteButton;
          setMode('');
          trigger.focus({ preventScroll: true });
        }
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.closest('input, textarea, select, [contenteditable], [role="textbox"]')) return;
      const key = e.key.toLowerCase();
      if (key === 'a' || key === 'e') {
        e.preventDefault();
        setMode(key === 'a' ? 'note' : 'edit');
      }
    }, true);

    document.addEventListener('focusout', e => {
      if (e.target === active?.node && e.relatedTarget && !e.relatedTarget.closest(chrome)) finish(true);
    });

    document.addEventListener('input', e => {
      if (e.target === active?.node) e.stopImmediatePropagation();
    }, true);

    window.addEventListener('storage', e => {
      if (e.key?.startsWith(prefix) && e.newValue) {
        readEvent(e.key, e.newValue);
        refresh();
      }
    });
    document.addEventListener('scroll', schedulePins, { capture: true, passive: true });
    window.addEventListener('resize', schedulePins);
    window.addEventListener('pagehide', () => finish(true));
    refresh();
    return { refresh };
  }

  return { mount };
})();
