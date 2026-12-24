// Chat Annotator Browser Runtime v1.7.0
// Calm Background Default + Refined Soft Watercolor / Underline / Wavy Brushes
// + Hover Emphasis + Tiny Top-Right Quick-Delete (×) + D/Backspace Instant Delete
// + Zero-Jitter Persistent Drawer & Wide Hub + Pure Native Quote Pill Reuse & Jump Fix.
(function (root) {
  'use strict';
  const G = root || (typeof window !== 'undefined' ? window : globalThis);
  const doc = G.document;
  const win = G.window || G;
  if (!doc || !doc.body) return;

  const Anchor = G.__agChatAnnotatorAnchor;
  if (!Anchor) return;

  const BOOT = G.__agChatAnnotatorBoot || {};
  const STYLE_ID = 'ag-chat-annotator-css';
  const PORTAL_ID = 'ag-chat-annotator-portal';
  const PAINT_LAYER_ID = 'ag-chat-annotator-paint-layer';
  const BINDING_NAME = BOOT.bindingName || '__agChatAnnotatorRpc';

  const COLORS = [
    { id: 'amber', label: '重点', key: '1' },
    { id: 'sage', label: '确认', key: '2' },
    { id: 'cobalt', label: '待查', key: '3' },
    { id: 'coral', label: '问题', key: '4' },
  ];
  const COLOR_LABEL = { amber: '重点', sage: '确认', cobalt: '待查', coral: '问题' };

  const BRUSH_STYLES = [
    { id: 'marker', label: '背景色', sample: '柔和均匀荧光底色（默认）' },
    { id: 'watercolor', label: '水彩笔', sample: '轻透低对比水彩淡洗' },
    { id: 'underline', label: '下划线', sample: '干脆彩色钢笔划线' },
    { id: 'wavy', label: '波浪线', sample: '文档审阅波浪批注' },
  ];
  const BRUSH_LABEL = { marker: '背景色', watercolor: '水彩笔', underline: '下划线', wavy: '波浪线' };

  // Soft, reading-friendly pastel watercolor ink (low edge-to-center contrast, zero harsh blobs!)
  const WATERCOLOR_INK = {
    light: {
      amber: { edge: 'rgba(252, 206, 76, 0.32)', mid: 'rgba(253, 222, 118, 0.24)', core: 'rgba(254, 228, 134, 0.21)' },
      sage: { edge: 'rgba(92, 212, 162, 0.28)', mid: 'rgba(124, 226, 184, 0.21)', core: 'rgba(138, 232, 192, 0.18)' },
      cobalt: { edge: 'rgba(114, 174, 252, 0.27)', mid: 'rgba(144, 194, 255, 0.20)', core: 'rgba(156, 202, 255, 0.17)' },
      coral: { edge: 'rgba(248, 132, 156, 0.27)', mid: 'rgba(252, 158, 178, 0.20)', core: 'rgba(253, 170, 188, 0.17)' },
    },
    dark: {
      amber: { edge: 'rgba(246, 194, 72, 0.26)', mid: 'rgba(246, 202, 92, 0.20)', core: 'rgba(248, 208, 106, 0.18)' },
      sage: { edge: 'rgba(66, 208, 152, 0.25)', mid: 'rgba(84, 218, 166, 0.19)', core: 'rgba(96, 224, 174, 0.17)' },
      cobalt: { edge: 'rgba(104, 168, 255, 0.26)', mid: 'rgba(122, 182, 255, 0.20)', core: 'rgba(134, 190, 255, 0.18)' },
      coral: { edge: 'rgba(248, 118, 144, 0.26)', mid: 'rgba(252, 136, 160, 0.20)', core: 'rgba(253, 148, 170, 0.18)' },
    },
  };

  const HL_PREFIX = 'ag-ann-hl-';
  const SETTINGS_STORAGE_KEY = 'ag_chat_annotator_settings_v1';
  const STYLE_CACHE_STORAGE_KEY = 'ag_chat_annotator_style_cache_v1';
  const LEGACY_QUOTE_SYNC_KEY = 'ag_chat_annotator_quote_sync_v1';

  const EDITABLE_SEL = '[contenteditable="true"], textarea, input, [data-testid="agent-input-box"], [data-testid="composer-editor"]';
  const SIDE_PANEL_SEL = '[data-side-panel-focus-scope="true"], [data-testid="side-question-panel"]';
  const QUOTE_PILL_SEL = '[data-testid="quote-scope-pill"], [data-testid="side-question-quote-pill"]';
  const INTERACTIVE_SKIP_SEL = `a, button, input, textarea, select, [contenteditable="true"], summary, [role="button"], [data-lexical-decorator="true"], ${QUOTE_PILL_SEL}`;
  const COMPOSER_TARGETS = [
    '[data-testid="agent-input-box"] [data-lexical-editor="true"]',
    '[data-testid="composer-editor"] [data-lexical-editor="true"]',
    '[data-testid="agent-input-box"] [contenteditable="true"]',
    '[data-testid="composer-editor"] [contenteditable="true"]',
    '[data-testid="agent-input-box"] textarea',
    '[data-testid="composer-editor"] textarea',
    '.agy-composer [contenteditable="true"]',
    '.ProseMirror[contenteditable="true"]',
  ];
  const NATIVE_QUOTE_BTN_SEL =
    '[data-testid="selection-quote-button"], .selection-quote-popup button[data-testid*="quote"], .agy-selection-pill button[data-testid*="quote"]';
  const NATIVE_SIDE_BTN_SEL =
    '[data-testid="selection-btw-button"], [data-testid="selection-side-question-button"], .selection-quote-popup button[data-testid*="btw"], .selection-quote-popup button[data-testid*="side"], .agy-selection-pill button[data-testid*="btw"], .agy-selection-pill button[data-testid*="side"]';

  function normalizeActionText(raw) {
    return String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[\s+·•]+/g, '')
      .toLowerCase();
  }

  function detectNativeSelectionAction(evOrTarget) {
    const pathNodes =
      typeof evOrTarget?.composedPath === 'function'
        ? evOrTarget.composedPath()
        : [evOrTarget?.target || evOrTarget].filter(Boolean);

    for (const rawNode of pathNodes) {
      if (!rawNode || rawNode === win || rawNode === doc) continue;
      const node = rawNode.nodeType === 1 ? rawNode : rawNode.parentElement;
      if (!node || typeof node.closest !== 'function') continue;
      if (node.id === PORTAL_ID || node.closest(`#${PORTAL_ID}`)) return '';

      if (node.matches?.(NATIVE_QUOTE_BTN_SEL) || node.closest(NATIVE_QUOTE_BTN_SEL)) return 'quote';
      if (node.matches?.(NATIVE_SIDE_BTN_SEL) || node.closest(NATIVE_SIDE_BTN_SEL)) return 'side';

      const tid = String(node.getAttribute?.('data-testid') || '').toLowerCase();
      if (tid) {
        if ((tid.includes('quote') && !tid.includes('pill')) || tid === 'selection-quote-button') return 'quote';
        if (tid.includes('btw') || (tid.includes('side-question') && tid.includes('button'))) return 'side';
      }

      // Skip large containers or composer inputs
      if (node.closest?.('[data-testid="agent-input-box"], [data-testid="composer-editor"]')) continue;
      const aria = normalizeActionText(node.getAttribute?.('aria-label') || node.getAttribute?.('title') || '');
      if (aria && aria.length <= 40) {
        if (/^(?:quote|引用)(?:[⌘⌃ctrl]*l)?$/.test(aria)) return 'quote';
        if (/^(?:sidequestion|侧边追问|btw|askbtw)(?:[⌘⌃ctrl]*e)?$/.test(aria)) return 'side';
      }

      const compact = normalizeActionText(node.textContent || '');
      if (compact.length >= 2 && compact.length <= 28) {
        if (/^(?:quote|引用)(?:[⌘⌃altshiftctrl]*l)?$/.test(compact)) return 'quote';
        if (/^(?:sidequestion|侧边追问)(?:[⌘⌃altshiftctrl]*e)?$/.test(compact)) return 'side';
      }
    }
    return '';
  }

  const ICONS = {
    comment:
      'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
    bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
    check: 'M20 6L9 17l-5-5',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
    trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
    close: 'M18 6L6 18M6 6l12 12',
    jump: 'M12 19V5m0 0l-6 6m6-6l6 6',
    copy: 'M9 9h11v11H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
    folder: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
    external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3',
    settings:
      'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    caretDown: 'M6 9l6 6 6-6',
    back: 'M15 18l-6-6 6-6',
    highlighter: 'M15.2 4.8l4 4L9.4 18.6 4.5 20l1.4-4.9L15.2 4.8z M12.8 7.2l4 4',
  };

  function el(tag, attrs, text) {
    const node = doc.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svgIcon(name, size = 14) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[name] || ICONS.bookmark);
    svg.appendChild(path);
    return svg;
  }

  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function hashSeed(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function loadSettings() {
    const defaults = {
      autoHighlight: false,
      autoModeUserPicked: false,
      defaultColor: 'amber',
      defaultStyle: 'marker',
      styleUserPicked: false,
      syncNativeQuote: false,
      quoteSyncUserPicked: false,
      updateMode: 'notify',
    };
    try {
      const raw = win.localStorage?.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          // Migrate unpicked v1.6–v1.8 autoHighlight=true default cleanly to non-intrusive Quick-Mark mode (false);
          // preserve explicit user mode toggles (autoModeUserPicked=true)!
          if (parsed.autoModeUserPicked === true && typeof parsed.autoHighlight === 'boolean') {
            defaults.autoHighlight = parsed.autoHighlight;
            defaults.autoModeUserPicked = true;
          } else if (parsed.autoHighlight === false) {
            defaults.autoHighlight = false;
          }
          if (COLOR_LABEL[parsed.defaultColor]) defaults.defaultColor = parsed.defaultColor;
          // Migrate unpicked v1.6.0 watercolor default smoothly to calm 'marker'; preserve explicit user picks!
          if (parsed.styleUserPicked === true && BRUSH_LABEL[parsed.defaultStyle]) {
            defaults.defaultStyle = parsed.defaultStyle;
            defaults.styleUserPicked = true;
          } else if (parsed.defaultStyle && parsed.defaultStyle !== 'watercolor' && BRUSH_LABEL[parsed.defaultStyle]) {
            defaults.defaultStyle = parsed.defaultStyle;
            defaults.styleUserPicked = true;
          }
          // Default syncNativeQuote is now OFF so native Quote/Side Question won't leave unwanted highlights; preserve explicit opt-in!
          if (parsed.quoteSyncUserPicked === true && typeof parsed.syncNativeQuote === 'boolean') {
            defaults.syncNativeQuote = parsed.syncNativeQuote;
            defaults.quoteSyncUserPicked = true;
          }
          if (parsed.updateMode === 'off' || parsed.updateMode === 'notify' || parsed.updateMode === 'auto') {
            defaults.updateMode = parsed.updateMode;
          }
        }
      }
    } catch {}
    return defaults;
  }

  function saveSettings(settings) {
    try {
      win.localStorage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      win.localStorage?.setItem(LEGACY_QUOTE_SYNC_KEY, settings.syncNativeQuote ? '1' : '0');
    } catch {}
  }

  function loadStyleCache() {
    try {
      const parsed = JSON.parse(win.localStorage?.getItem(STYLE_CACHE_STORAGE_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveStyleCache(map) {
    try {
      const entries = Object.entries(map || {});
      const trimmed = entries.length > 1500 ? Object.fromEntries(entries.slice(-1200)) : map;
      win.localStorage?.setItem(STYLE_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {}
  }

  function isEditableTarget(node) {
    if (!node) return false;
    const elem = node.nodeType === 1 ? node : node.parentElement;
    if (!elem) return false;
    if (/^(INPUT|TEXTAREA|SELECT)$/i.test(elem.tagName) || elem.isContentEditable) return true;
    return Boolean(elem.closest?.(EDITABLE_SEL));
  }

  function detectDarkTheme() {
    try {
      const html = doc.documentElement;
      const body = doc.body;
      const explicitAttrs = [
        html?.getAttribute('data-theme'),
        body?.getAttribute('data-theme'),
        html?.getAttribute('data-color-scheme'),
        html?.getAttribute('data-ag-cs-mode'),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (/\bdark\b/.test(explicitAttrs)) return true;
      if (/\blight\b/.test(explicitAttrs)) return false;

      const cls = `${html?.className || ''} ${body?.className || ''}`.toLowerCase();
      if (/\bdark\b|theme-dark|obsidian-dark/.test(cls)) return true;
      if (/\blight\b|theme-light|daylight/.test(cls)) return false;

      const targets = [
        doc.querySelector('[data-testid="conversation-view"]'),
        doc.querySelector('.agy-shell'),
        body,
        html,
      ].filter(Boolean);
      for (const node of targets) {
        const bg = win.getComputedStyle?.(node)?.backgroundColor || '';
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
        if (!m) continue;
        const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
        if (alpha < 0.05) continue;
        const lum = 0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3];
        return lum < 128;
      }
      return Boolean(win.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
    } catch {
      return false;
    }
  }

  function getVisibleConversationRoots() {
    let nodes = Array.from(doc.querySelectorAll('[data-testid="conversation-view"]'));
    if (nodes.length === 0) {
      nodes = Array.from(doc.querySelectorAll('.agy-conversation'));
    }
    const connected = nodes.filter((n) => n && n.isConnected !== false);
    if (connected.length <= 1) return connected;
    const withBox = connected.map((elNode) => {
      let r = null;
      try {
        r = elNode.getBoundingClientRect();
      } catch {}
      return { el: elNode, visible: Boolean(r && r.width >= 80 && r.height >= 60) };
    });
    const visibleOnly = withBox.filter((x) => x.visible).map((x) => x.el);
    return visibleOnly.length > 0 ? visibleOnly : connected;
  }

  function getPaneContainer(convEl) {
    if (!convEl) return null;
    return convEl.closest?.('[data-tiling-pane], [data-pane-id]') || convEl.parentElement || null;
  }

  function getConversationRoot(preferredEl = null) {
    const roots = getVisibleConversationRoots();
    if (preferredEl && roots.includes(preferredEl)) return preferredEl;
    const focused = doc.querySelector('[data-tiling-pane][data-focused="true"] [data-testid="conversation-view"]');
    if (focused && roots.includes(focused)) return focused;
    const pathMatch = String(win.location?.pathname || '').match(/\/c\/([^/?#]+)/);
    if (pathMatch?.[1]) {
      let urlCid = pathMatch[1];
      try {
        urlCid = decodeURIComponent(urlCid);
      } catch {}
      const byUrl = roots.find((r) => getConversationIdForRoot(r, roots.length) === urlCid);
      if (byUrl) return byUrl;
    }
    return roots[0] || null;
  }

  function isLargeScrollContainer(node, minW = 240, minH = 200) {
    if (!node || node.nodeType !== 1) return false;
    if (/^(PRE|CODE|TEXTAREA)$/i.test(node.tagName)) return false;
    try {
      const cs = win.getComputedStyle?.(node);
      if (!cs) return false;
      const oy = cs.overflowY || '';
      if (!/(auto|scroll|overlay)/.test(oy)) return false;
      const r = node.getBoundingClientRect();
      return r.width >= minW && r.height >= minH;
    } catch {
      return false;
    }
  }

  function getScrollViewport(convEl = null) {
    const conv = convEl || getConversationRoot();
    if (!conv) return null;
    const explicit =
      conv.querySelector('[data-testid="autoscroll-viewport"]') ||
      conv.querySelector('.agy-scroll-viewport') ||
      conv.querySelector('[data-radix-scroll-area-viewport]');
    if (explicit && isLargeScrollContainer(explicit, 160, 120)) return explicit;

    const convRect = conv.getBoundingClientRect();
    const minW = Math.max(160, convRect.width * 0.55);
    const minH = Math.max(120, convRect.height * 0.45);
    if (isLargeScrollContainer(conv, minW, minH) && conv.scrollHeight > conv.clientHeight + 4) return conv;

    // Check large scrollable descendants (ignoring tiny code/tool overflow boxes!)
    const candidates = conv.querySelectorAll('div, section, main');
    let best = null;
    let bestArea = 0;
    for (let i = 0; i < candidates.length && i < 160; i++) {
      const c = candidates[i];
      if (!isLargeScrollContainer(c, minW, minH)) continue;
      const r = c.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) {
        bestArea = area;
        best = c;
      }
    }
    if (best) return best;

    // Check scrollable ancestors within this pane only (stop before split root!)
    const stopAt = conv.closest?.('[data-split-root]') || doc.body;
    for (let p = conv.parentElement; p && p !== stopAt && p !== doc.body; p = p.parentElement) {
      if (isLargeScrollContainer(p, minW, minH)) return p;
    }
    return conv;
  }

  function collectScrollSnapshot(convEl = null) {
    const snaps = [];
    const seen = new Set();
    const add = (node) => {
      if (!node || seen.has(node)) return;
      seen.add(node);
      snaps.push({ node, top: node.scrollTop ?? 0 });
    };
    const conv = convEl || getConversationRoot();
    const vp = getScrollViewport(conv);
    if (vp) add(vp);
    if (conv) {
      add(conv);
      for (let p = conv.parentElement; p && p !== doc.documentElement; p = p.parentElement) {
        if (p.scrollHeight > p.clientHeight + 8) add(p);
      }
    }
    if (doc.scrollingElement) add(doc.scrollingElement);
    return snaps;
  }

  function getConversationIdForRoot(conv, totalRoots = 1) {
    if (conv) {
      const direct =
        conv.getAttribute?.('data-cascade-id') ||
        conv.getAttribute?.('data-quotable-pane-cascade-id') ||
        conv.getAttribute?.('data-chat-drop-id');
      if (direct && direct.trim()) return direct.trim();

      // Check enclosing pane wrapper without escaping past [data-split-root]
      const splitRoot = conv.closest?.('[data-split-root]');
      for (let cur = conv.parentElement; cur && cur !== splitRoot && cur !== doc.body; cur = cur.parentElement) {
        const up =
          cur.getAttribute?.('data-cascade-id') ||
          cur.getAttribute?.('data-quotable-pane-cascade-id') ||
          cur.getAttribute?.('data-chat-drop-id');
        if (up && up.trim()) return up.trim();
        if (cur.hasAttribute?.('data-tiling-pane')) break;
      }

      const inner = conv.querySelector?.('[data-cascade-id], [data-quotable-pane-cascade-id]');
      const innerId = inner?.getAttribute?.('data-cascade-id') || inner?.getAttribute?.('data-quotable-pane-cascade-id');
      if (innerId && innerId.trim()) return innerId.trim();
    }

    if (totalRoots <= 1) {
      const pathMatch = String(win.location?.pathname || '').match(/\/c\/([^/?#]+)/);
      if (pathMatch?.[1]) {
        try {
          return decodeURIComponent(pathMatch[1]);
        } catch {
          return pathMatch[1];
        }
      }
      const selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"][data-cascade-id]');
      const rowId = selRow?.getAttribute?.('data-cascade-id');
      if (rowId && rowId.trim()) return rowId.trim();
      return conv ? '__active_view__' : '';
    }
    const paneId = conv?.closest?.('[data-pane-id]')?.getAttribute?.('data-pane-id');
    return paneId ? `__pane_${paneId}__` : '__active_view__';
  }

  function getConversationId(convEl = null) {
    const roots = getVisibleConversationRoots();
    const conv = convEl || getConversationRoot();
    return getConversationIdForRoot(conv, roots.length || 1);
  }

  function getConversationTitleForRoot(convEl = null, cid = '') {
    if (cid) {
      const escaped = String(cid).replace(/"/g, '\\"');
      const exactRow = doc.querySelector(`[data-testid="conversation-row-sidebar"][data-cascade-id="${escaped}"]`);
      const exactTitle = exactRow?.textContent?.trim();
      if (exactTitle) return exactTitle.slice(0, 120);
    }
    const pane = getPaneContainer(convEl);
    const paneHeader = pane?.querySelector?.('[data-testid*="conversation-title"], [data-testid*="pane-title"]');
    const paneTitle = paneHeader?.textContent?.trim();
    if (paneTitle) return paneTitle.slice(0, 120);
    const selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
    const rowTitle = selRow?.textContent?.trim();
    if (rowTitle && (!cid || selRow?.getAttribute?.('data-cascade-id') === cid)) return rowTitle.slice(0, 120);
    const title = String(doc.title || '').replace(/\s*[-—|]\s*Antigravity.*$/i, '').trim();
    return title.slice(0, 120);
  }

  function getConversationTitle() {
    return getConversationTitleForRoot(getConversationRoot(), getConversationId());
  }

  function getProjectMetaForRoot(convEl = null) {
    const conv = convEl || getConversationRoot();
    const pane = getPaneContainer(conv);
    const selRow = doc.querySelector('[data-testid="conversation-row-sidebar"][data-selected="true"]');
    let projectId = '';
    let projectName = '';

    const probeAttrs = ['data-project-id', 'data-workspace-id'];
    const roots = [conv, pane, selRow, doc.querySelector('[data-tiling-pane][data-focused="true"]'), doc.body];
    for (const r of roots) {
      if (!r || projectId) continue;
      for (const attr of probeAttrs) {
        const hit = r.getAttribute?.(attr) || r.closest?.(`[${attr}]`)?.getAttribute?.(attr);
        if (hit && hit.trim()) {
          projectId = hit.trim();
          const nameHolder = r.closest?.(`[${attr}]`) || r;
          const explicitName = nameHolder.getAttribute?.('data-project-name') || nameHolder.getAttribute?.('data-workspace-name');
          if (explicitName && explicitName.trim()) projectName = explicitName.trim();
          break;
        }
      }
    }
    if (!projectId) {
      for (const attr of probeAttrs) {
        const elWithAttr = doc.querySelector(`[${attr}]`);
        const val = elWithAttr?.getAttribute?.(attr);
        if (val && val.trim()) {
          projectId = val.trim();
          const explicitName = elWithAttr.getAttribute?.('data-project-name') || elWithAttr.getAttribute?.('data-workspace-name');
          if (explicitName && explicitName.trim()) projectName = explicitName.trim();
          break;
        }
      }
    }
    if (!projectId) {
      try {
        const sp = new URLSearchParams(win.location?.search || '');
        projectId = (sp.get('project') || sp.get('workspace') || sp.get('folder') || '').trim();
      } catch {}
    }
    if (!projectName && selRow) {
      const group = selRow.closest?.('[data-project-id], [data-workspace-id], [data-testid*="project-group"], section');
      const header = group?.querySelector?.('[data-testid*="project-name"], [data-testid*="project-title"], h2, h3, summary');
      const hTxt = header?.textContent?.trim();
      if (hTxt && hTxt.length <= 80) projectName = hTxt;
    }
    if (!projectName && projectId) {
      const cleaned = projectId.replace(/^file:\/\//i, '').replace(/\/+$/, '');
      projectName = cleaned.split(/[\\/]/).filter(Boolean).pop() || projectId;
    }
    return { projectId: projectId.slice(0, 160), projectName: projectName.slice(0, 120) };
  }

  function getProjectMeta() {
    return getProjectMetaForRoot(getConversationRoot());
  }

  function findMainComposerEditor(scopeConvEl = null) {
    const paneScope = getPaneContainer(scopeConvEl);
    const searchRoots = [scopeConvEl, paneScope, doc].filter(Boolean);
    const seen = new Set();
    for (const rootEl of searchRoots) {
      if (seen.has(rootEl)) continue;
      seen.add(rootEl);
      for (const sel of COMPOSER_TARGETS) {
        const nodes = rootEl.querySelectorAll(sel);
        for (const n of nodes) {
          if (!n.closest?.(SIDE_PANEL_SEL)) return n;
        }
      }
    }
    return null;
  }

  function getLexNodeClass(lex, name) {
    const entry = lex && lex._nodes && typeof lex._nodes.get === 'function' ? lex._nodes.get(name) : null;
    return typeof entry === 'function' ? entry : entry && entry.klass;
  }

  function getLexRootNode(lex) {
    const st = lex?._pendingEditorState || (typeof lex?.getEditorState === 'function' ? lex.getEditorState() : null);
    const rootNode = st && st._nodeMap && typeof st._nodeMap.get === 'function' ? st._nodeMap.get('root') : null;
    return rootNode && typeof rootNode.getWritable === 'function' ? rootNode.getWritable() : rootNode;
  }

  function countNativeQuotePills(scopeEl) {
    try {
      return (scopeEl || doc).querySelectorAll('[data-testid="quote-scope-pill"]').length;
    } catch {
      return 0;
    }
  }

  function countSideQuestionPills(scopeEl) {
    try {
      return (scopeEl || doc).querySelectorAll(
        '[data-testid="side-question-quote-pill"], [data-testid="side-question-panel"] [data-testid="quote-scope-pill"], [data-side-panel-focus-scope="true"] [data-testid="quote-scope-pill"]'
      ).length;
    } catch {
      return 0;
    }
  }

  function isSideQuestionOpen(scopeEl) {
    try {
      const root = scopeEl || doc;
      const panel = root.querySelector(
        '[data-testid="side-question-panel"], [data-testid="side-question-tab-composer"], [data-testid="side-question-tab-conversation"]'
      );
      if (!panel) return false;
      const r = panel.getBoundingClientRect?.();
      return Boolean(r && r.width > 40 && r.height > 40);
    } catch {
      return false;
    }
  }

  function extractQuotePillContentFromFiber(elNode) {
    if (!elNode) return '';
    try {
      for (let cur = elNode, depth = 0; cur && depth < 6; cur = cur.parentElement, depth++) {
        for (const k of Object.keys(cur)) {
          if (!k.startsWith('__reactFiber$') && !k.startsWith('__reactProps$')) continue;
          const v = cur[k];
          const inspect = (obj, d = 0) => {
            if (!obj || typeof obj !== 'object' || d > 4) return '';
            if (typeof obj.textBlock?.content === 'string' && obj.textBlock.content.trim()) return obj.textBlock.content.trim();
            if (typeof obj.content === 'string' && obj.content.trim() && obj.label === 'Quote') return obj.content.trim();
            if (typeof obj.data === 'string' && obj.data.includes('textBlock')) {
              try {
                const p = JSON.parse(obj.data);
                if (typeof p?.textBlock?.content === 'string') return p.textBlock.content.trim();
              } catch {}
            }
            for (const key of ['memoizedProps', 'pendingProps', 'item', 'scopeItem', 'data', 'node']) {
              if (obj[key] && typeof obj[key] === 'object') {
                const hit = inspect(obj[key], d + 1);
                if (hit) return hit;
              }
            }
            return '';
          };
          const found = inspect(v);
          if (found) return found;
        }
      }
    } catch {}
    return '';
  }

  function findClickedQuotePill(target) {
    if (!target?.closest) return null;
    if (target.closest(NATIVE_QUOTE_BTN_SEL)) return null;
    const direct = target.closest(QUOTE_PILL_SEL);
    if (direct) return direct;
    const loose = target.closest('[data-testid*="quote"], [data-testid*="scope-item"], [data-lexical-decorator="true"]');
    if (loose && !loose.closest(NATIVE_QUOTE_BTN_SEL)) return loose;
    let cur = target;
    for (let d = 0; cur && d < 4; cur = cur.parentElement, d++) {
      const txt = String(cur.textContent || '').trim();
      if (txt && txt.length <= 160 && /\bQuote\b/.test(txt) && cur.offsetWidth > 0 && cur.offsetWidth < 360) {
        if (extractQuotePillContentFromFiber(cur)) return cur;
      }
    }
    return null;
  }

  // Extract pure textBlock.content from a clicked quote pill (inspecting React Fiber props or DOM attribute/text)
  function extractQuotePillContent(pillEl) {
    if (!pillEl) return '';
    try {
      const dataAttr = pillEl.getAttribute?.('data-quote-content') || pillEl.getAttribute?.('title');
      if (dataAttr && dataAttr.trim().length >= 2) return dataAttr.trim();
      const fromFiber = extractQuotePillContentFromFiber(pillEl);
      if (fromFiber) return fromFiber;
    } catch {}
    // Fallback: strip leading "Quote" label & ellipsis from pill visible text
    const rawTxt = String(pillEl.textContent || '')
      .replace(/^[\s❝"'@\[\]]*Quote[\s·:：\]-]*/i, '')
      .replace(/[…\.]{1,3}$/, '')
      .trim();
    return rawTxt;
  }

  /**
   * Reuse Antigravity's native Lexical Quote pill (`contextScopeItemMention`).
   * CRITICAL: Keep `textBlock.content` 100% pure raw quoted text (NEVER prepend `[重点]\n`),
   * so Antigravity's native Quote jump and our fallback jump always locate the exact text!
   */
  function insertQuoteItemsIntoComposer(items, fallbackMarkdown = '', targetConvEl = null) {
    const valid = (Array.isArray(items) ? items : []).filter((it) => it && String(it.quote || '').trim());
    if (valid.length === 0) return { ok: false, mode: 'none' };
    const editor = findMainComposerEditor(targetConvEl);
    if (!editor) return { ok: false, mode: 'none' };

    try {
      editor.focus?.();
      const lex = editor.__lexicalEditor;
      const MentionCls = getLexNodeClass(lex, 'contextScopeItemMention');
      const TextCls = getLexNodeClass(lex, 'text');
      const ParaCls = getLexNodeClass(lex, 'paragraph');

      if (lex && typeof lex.update === 'function' && MentionCls && typeof MentionCls.importJSON === 'function' && TextCls && ParaCls) {
        const scope = editor.closest?.('[data-testid="agent-input-box"], .surface-composer-card') || editor;
        const beforeCount = countNativeQuotePills(scope);
        const insertedKeys = [];

        lex.update(() => {
          const rootNode = getLexRootNode(lex);
          if (!rootNode) return;
          const existing = typeof rootNode.getChildren === 'function' ? rootNode.getChildren() : [];
          const lastPara = existing.length > 0 ? existing[existing.length - 1] : null;
          const lastParaEmpty =
            lastPara &&
            typeof lastPara.append === 'function' &&
            typeof lastPara.getChildren === 'function' &&
            lastPara.getChildren().length === 0;

          let tailTextNode = null;
          valid.forEach((item, idx) => {
            // Pure raw quote inside textBlock.content so Quote jump finds exact DOM text!
            const pureQuote = String(item.rawQuote || item.quote || '').trim();
            const payload = { textBlock: { content: pureQuote, label: 'Quote' } };

            let para;
            if (idx === 0 && lastParaEmpty) {
              para = typeof lastPara.getWritable === 'function' ? lastPara.getWritable() : lastPara;
            } else {
              para = new ParaCls();
              if (typeof rootNode.append === 'function') rootNode.append(para);
            }

            const mentionNode = MentionCls.importJSON({
              trigger: '@',
              value: 'contextScopeItemMention',
              data: { data: JSON.stringify(payload) },
              type: 'contextScopeItemMention',
              version: 1,
            });

            const comment = String(item.comment || '').trim();
            const sourceNote = item.fromConvTitle ? `[${item.fromConvTitle}] ` : '';
            const afterText = comment || sourceNote ? ` ${sourceNote}${comment}` : ' ';
            const textNode = new TextCls(afterText);
            para.append(mentionNode, textNode);
            tailTextNode = textNode;
            const key = typeof mentionNode.getKey === 'function' ? mentionNode.getKey() : mentionNode.__key || '';
            if (key) insertedKeys.push(key);
          });

          if (tailTextNode && typeof tailTextNode.selectEnd === 'function') {
            tailTextNode.selectEnd();
          }
        }, { discrete: true });

        const curMap = (typeof lex.getEditorState === 'function' && lex.getEditorState()?._nodeMap) || lex._editorState?._nodeMap;
        const verifiedByMap =
          insertedKeys.length > 0 && curMap && typeof curMap.has === 'function' && insertedKeys.some((k) => curMap.has(k));
        if (verifiedByMap || countNativeQuotePills(scope) > beforeCount) {
          return { ok: true, mode: 'native-quote' };
        }
      }
    } catch {}

    const text =
      fallbackMarkdown ||
      valid
        .map((it, idx) => {
          const prefix = valid.length > 1 ? `${idx + 1}. ` : '';
          const tagPart = it.tag ? `**[${it.tag}]** ` : '';
          const quotePart = it.isCode ? `\n${it.quote}` : `「${String(it.quote).replace(/\n+/g, ' ').trim()}」`;
          const cmtPart = it.comment ? `\n   - 评论：${it.comment}` : '';
          return `${prefix}${tagPart}${it.isCode ? '代码片段：' : '原文：'}${quotePart}${cmtPart}`;
        })
        .join('\n');
    return insertPlainTextIntoComposer(editor, text) ? { ok: true, mode: 'plain-text' } : { ok: false, mode: 'none' };
  }

  function insertPlainTextIntoComposer(editor, text) {
    if (!editor || !text) return false;
    try {
      editor.focus();
      if (/^(TEXTAREA|INPUT)$/i.test(editor.tagName)) {
        const cur = String(editor.value || '');
        const prefix = cur && !cur.endsWith('\n') ? '\n\n' : '';
        const nextVal = cur + prefix + text;
        const proto = editor.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement?.prototype : win.HTMLInputElement?.prototype;
        const setter = proto && Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(editor, nextVal);
        else editor.value = nextVal;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      const sel = win.getSelection?.();
      if (sel) {
        const range = doc.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      const curText = String(editor.textContent || '').replace(/\u200B/g, '').trim();
      const payload = (curText ? '\n\n' : '') + text;
      if (typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, payload)) {
        return true;
      }
      editor.textContent = (editor.textContent || '') + payload;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  async function copyToClipboard(text) {
    if (!text) return false;
    try {
      if (win.navigator?.clipboard?.writeText) {
        await win.navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = el('textarea', { readonly: 'true' });
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:-9999px';
      doc.body.appendChild(ta);
      ta.select();
      const ok = doc.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function createRpcClient() {
    let seq = 1;
    const pending = new Map();
    const hasBinding = () => typeof G[BINDING_NAME] === 'function' || typeof win[BINDING_NAME] === 'function';

    function onResponse(resp) {
      if (!resp || !resp.id) return;
      const p = pending.get(resp.id);
      if (!p) return;
      pending.delete(resp.id);
      clearTimeout(p.timer);
      if (resp.ok) p.resolve(resp.data);
      else p.reject(new Error(resp.error || 'RPC error'));
    }

    const fallbackStore = createBrowserFallbackStore();

    function call(action, params = {}) {
      if (!hasBinding()) return Promise.resolve(fallbackStore.handle(action, params));
      const id = `r_${Date.now().toString(36)}_${seq++}`;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`RPC timeout: ${action}`));
        }, 5000);
        pending.set(id, { resolve, reject, timer });
        try {
          const fn = G[BINDING_NAME] || win[BINDING_NAME];
          fn(JSON.stringify({ id, action, params }));
        } catch (err) {
          clearTimeout(timer);
          pending.delete(id);
          reject(err);
        }
      });
    }

    return { call, onResponse };
  }

  function createBrowserFallbackStore() {
    const STORAGE_KEY = 'ag_chat_annotator_fallback_v1';
    const loadAll = () => {
      try {
        return JSON.parse(win.localStorage?.getItem(STORAGE_KEY) || '{}') || {};
      } catch {
        return {};
      }
    };
    const saveAll = (db) => {
      try {
        win.localStorage?.setItem(STORAGE_KEY, JSON.stringify(db));
      } catch {}
    };
    const ensureConv = (db, cid, title, pid, pname) => {
      if (!db[cid]) {
        db[cid] = {
          conversationId: cid,
          conversationTitle: title || '',
          projectId: pid || '',
          projectName: pname || '',
          updatedAt: null,
          annotations: [],
        };
      }
      if (title) db[cid].conversationTitle = title;
      if (pid) db[cid].projectId = pid;
      if (pname) db[cid].projectName = pname;
      return db[cid];
    };
    const uid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    function matches(a, params = {}) {
      if (params.color && a.color !== params.color) return false;
      const cmts = a.comments?.length || 0;
      const kind = params.kind || 'all';
      if (kind === 'comments' && cmts === 0) return false;
      if (kind === 'highlights' && cmts > 0) return false;
      if (params.onlyUnresolved && a.resolved) return false;
      const q = String(params.query || '').trim().toLowerCase();
      if (q) {
        const eHit = String(a.anchor?.exact || '').toLowerCase().includes(q);
        const cHit = (a.comments || []).some((x) => String(x.body || '').toLowerCase().includes(q));
        if (!eHit && !cHit) return false;
      }
      return true;
    }

    return {
      handle(action, params = {}) {
        const db = loadAll();
        const now = new Date().toISOString();
        if (action === 'getSettings') {
          return { ...loadSettings(), _persisted: false };
        }
        if (action === 'saveSettings') {
          const merged = { ...loadSettings(), ...(params || {}) };
          saveSettings(merged);
          return { ...merged, _persisted: true };
        }
        if (action === 'getUpdateStatus' || action === 'checkUpdate') {
          return { ok: true, status: 'unpublished', currentVersion: BOOT.version || '1.9.0', latestVersion: BOOT.version || '1.9.0', updateAvailable: false };
        }
        if (action === 'applyUpdate') {
          return { ok: true, updated: false, currentVersion: BOOT.version || '1.9.0', message: '本地预览模式不支持在线更新' };
        }
        if (action === 'list') {
          const c = db[params.conversationId] || {
            conversationId: params.conversationId,
            conversationTitle: '',
            projectId: '',
            projectName: '',
            annotations: [],
          };
          return { ...c, total: c.annotations.length };
        }
        if (action === 'syncMeta') {
          const c = db[params.conversationId];
          if (!c || !c.annotations?.length) return { updated: false };
          if (params.conversationTitle) c.conversationTitle = params.conversationTitle;
          if (params.projectId) c.projectId = params.projectId;
          if (params.projectName) c.projectName = params.projectName;
          saveAll(db);
          return { updated: true, state: c };
        }
        if (action === 'create') {
          const c = ensureConv(db, params.conversationId, params.conversationTitle, params.projectId, params.projectName);
          const ann = {
            id: uid('ann'),
            color: params.color || 'amber',
            ...(params.style && BRUSH_LABEL[params.style] ? { style: params.style } : {}),
            anchor: params.anchor,
            comments: params.comment
              ? [{ id: uid('cmt'), body: String(params.comment).trim(), author: 'user', createdAt: now, updatedAt: now }]
              : [],
            resolved: false,
            ...(params.source === 'quote' ? { source: 'quote' } : {}),
            createdAt: now,
            updatedAt: now,
          };
          c.annotations.push(ann);
          c.updatedAt = now;
          saveAll(db);
          return { annotation: ann, state: c };
        }
        if (action === 'restore') {
          const c = ensureConv(db, params.conversationId, params.conversationTitle, params.projectId, params.projectName);
          const ids = new Set(c.annotations.map((a) => a.id));
          const restored = [];
          for (const raw of params.annotations || []) {
            if (!raw || ids.has(raw.id)) continue;
            c.annotations.push(raw);
            ids.add(raw.id);
            restored.push(raw);
          }
          c.annotations.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
          c.updatedAt = now;
          saveAll(db);
          return { restored, state: c };
        }
        if (action === 'update') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          if (!ann) throw new Error('Annotation not found');
          if (params.color !== undefined) ann.color = params.color;
          if (params.style !== undefined) {
            if (params.style && BRUSH_LABEL[params.style]) ann.style = params.style;
            else delete ann.style;
          }
          if (params.resolved !== undefined) ann.resolved = Boolean(params.resolved);
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { annotation: ann, state: c };
        }
        if (action === 'applyStyleAll') {
          const c = ensureConv(db, params.conversationId);
          for (const ann of c.annotations) {
            ann.style = params.style;
            ann.updatedAt = now;
          }
          c.updatedAt = now;
          saveAll(db);
          return { updatedCount: c.annotations.length, style: params.style, state: c };
        }
        if (action === 'delete') {
          const c = ensureConv(db, params.conversationId);
          const deleted = c.annotations.find((a) => a.id === params.annotationId) || null;
          c.annotations = c.annotations.filter((a) => a.id !== params.annotationId);
          c.updatedAt = now;
          saveAll(db);
          return { deletedId: params.annotationId, deleted, state: c };
        }
        if (action === 'clearResolved') {
          const c = ensureConv(db, params.conversationId);
          const deleted = c.annotations.filter((a) => a.resolved);
          c.annotations = c.annotations.filter((a) => !a.resolved);
          c.updatedAt = now;
          saveAll(db);
          return { clearedCount: deleted.length, deleted, state: c };
        }
        if (action === 'addComment') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          if (!ann) throw new Error('Annotation not found');
          const cmt = { id: uid('cmt'), body: String(params.body || '').trim(), author: 'user', createdAt: now, updatedAt: now };
          ann.comments.push(cmt);
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { comment: cmt, annotation: ann, state: c };
        }
        if (action === 'updateComment') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          const cmt = ann?.comments?.find((x) => x.id === params.commentId);
          if (!cmt) throw new Error('Comment not found');
          cmt.body = String(params.body || '').trim();
          cmt.updatedAt = now;
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { comment: cmt, annotation: ann, state: c };
        }
        if (action === 'deleteComment') {
          const c = ensureConv(db, params.conversationId);
          const ann = c.annotations.find((a) => a.id === params.annotationId);
          if (!ann) throw new Error('Annotation not found');
          ann.comments = ann.comments.filter((x) => x.id !== params.commentId);
          ann.updatedAt = now;
          c.updatedAt = now;
          saveAll(db);
          return { deletedCommentId: params.commentId, annotation: ann, state: c };
        }
        if (action === 'listProjects') {
          const map = new Map();
          const totals = { annotationCount: 0, commentCount: 0, unresolvedCount: 0, conversationCount: 0 };
          for (const c of Object.values(db)) {
            if (!c.annotations?.length) continue;
            const pid = c.projectId || '__unassigned__';
            const pname = c.projectName || (c.projectId ? c.projectId : '未归属项目');
            if (!map.has(pid)) {
              map.set(pid, {
                projectId: pid,
                projectName: pname,
                annotationCount: 0,
                commentCount: 0,
                unresolvedCount: 0,
                conversationCount: 0,
                updatedAt: c.updatedAt || '',
                conversations: [],
              });
            }
            const p = map.get(pid);
            const aCnt = c.annotations.length;
            const cCnt = c.annotations.reduce((s, a) => s + (a.comments?.length || 0), 0);
            const uCnt = c.annotations.filter((a) => !a.resolved).length;
            p.annotationCount += aCnt;
            p.commentCount += cCnt;
            p.unresolvedCount += uCnt;
            p.conversationCount += 1;
            p.conversations.push({
              conversationId: c.conversationId,
              conversationTitle: c.conversationTitle || `会话 ${c.conversationId.slice(0, 8)}`,
              annotationCount: aCnt,
              commentCount: cCnt,
              unresolvedCount: uCnt,
              updatedAt: c.updatedAt || '',
            });
            totals.annotationCount += aCnt;
            totals.commentCount += cCnt;
            totals.unresolvedCount += uCnt;
            totals.conversationCount += 1;
          }
          return { projects: Array.from(map.values()), totals };
        }
        if (action === 'query' || action === 'search') {
          const hits = [];
          for (const c of Object.values(db)) {
            if (params.conversationId && c.conversationId !== params.conversationId) continue;
            const cPid = c.projectId || '__unassigned__';
            if (params.projectId && cPid !== params.projectId) continue;
            for (const a of c.annotations || []) {
              if (!matches(a, params)) continue;
              hits.push({
                conversationId: c.conversationId,
                conversationTitle: c.conversationTitle || `会话 ${c.conversationId.slice(0, 8)}`,
                projectId: cPid,
                projectName: c.projectName || (c.projectId ? c.projectId : '未归属项目'),
                ...a,
              });
            }
          }
          return { count: hits.length, hits };
        }
        if (action === 'exportMarkdown' || action === 'exportScopedMarkdown') {
          const target = this.handle('query', params).hits;
          if (!target.length) return { markdown: '' };
          return {
            markdown: target
              .map((a, i) => {
                const body =
                  a.anchor?.contextType === 'code'
                    ? `\`\`\`${a.anchor.codeLang || ''}\n${a.anchor.exact}\n\`\`\``
                    : `> ${a.anchor.exact}`;
                return `## ${i + 1}. [${COLOR_LABEL[a.color] || '重点'}] (${a.conversationTitle})\n\n${body}\n\n${(a.comments || []).map((cm) => `- ${cm.body}`).join('\n')}`;
              })
              .join('\n\n'),
          };
        }
        return {};
      },
    };
  }

  function createAnnotatorRuntime() {
    const rpc = createRpcClient();
    const settings = loadSettings();
    const styleCache = loadStyleCache();

    let destroyed = false;
    let isDarkMode = false;
    let currentConvId = '';
    let currentProjectId = '';
    let currentProjectName = '';
    let annotations = [];
    let resolvedEntries = [];

    // Multi-pane split-view state (supports horizontal, vertical, and grid tiling panes simultaneously!)
    const convAnnotationsById = new Map(); // conversationId -> Annotation[]
    let visiblePanes = []; // [{ convEl, paneEl, conversationId, title, projectId, projectName, resolvedEntries }]
    let allResolvedEntries = []; // Flattened across ALL visible panes
    let activePaneEl = null;
    let activeHoverEntry = null; // { annotation, range, conversationId, convEl }
    const paneObservers = new Map(); // convEl -> MutationObserver
    let paneResizeObserver = null;
    let splitRootObserver = null;
    let observedSplitRoot = null;
    let splitSyncTimer = null;
    let lastFocusedConvEl = null;
    let lastLayoutSig = '';
    let syncSeq = 0;

    // Drawer / Hub unified filter state (P0 default: scope = 'conv')
    let activeScope = 'conv'; // conv | project | all
    let selectedProjectId = '';
    let selectedConversationId = '';
    let activeKind = 'all'; // all | comments | highlights | unresolved
    let activeColorFilter = '';
    let searchQuery = '';
    let drawerSettingsOpen = false;
    let projectsTree = { projects: [], totals: { annotationCount: 0, commentCount: 0, unresolvedCount: 0, conversationCount: 0 } };
    let scopedHits = [];
    let scopedReqSeq = 0;
    const collapsedGroups = new Set();

    let drawerOpen = false;
    let hubOpen = false;
    let pendingSelection = null;
    let pendingJump = null;
    const pendingMirrorKeys = new Set();

    let styleEl = null;
    let portalEl = null;
    let paintLayerEl = null;
    let marginLayerEl = null;
    let fabEl = null;
    let fabSlots = null;
    let toolbarEl = null;
    let popoverEl = null;
    let hoverTipEl = null;
    let quickDelEl = null;
    let toastEl = null;

    // Persistent shells for ZERO-JITTER updates!
    let drawerEl = null;
    let drawerSlots = null;
    let hubBackdropEl = null;
    let hubSlots = null;

    let themeObserver = null;
    let autoCancelObserver = null;
    let autoCancelWatchTimer = null;
    let autoCancelCheckTimer = null;
    let convPollTimer = null;
    let reanchorTimer = null;
    let selectionTimer = null;
    let hoverTimer = null;
    let hoverMoveTimer = null;
    let hoverLeaveTimer = null;
    let quickDelAutoTimer = null;
    let hoverTargetId = '';
    let activeHoverId = '';
    let pointerOnQuickDel = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let flashTimer = null;
    let toastTimer = null;
    let rafOverlayId = null;
    let lastMutationTs = 0;
    let lastAutoHighlightTs = 0;
    let lastAutoCreated = null; // { id, conversationId, exact, ts, baseQuotePills, baseSidePills, baseSideOpen }
    let suppressNativeQuoteObserverUntil = 0;
    let lastCancelReason = '';
    let cancelInFlightAuto = false;
    let reanchorRuns = 0;

    let updateStatus = {
      currentVersion: BOOT.version || '1.9.0',
      latestVersion: BOOT.version || '1.9.0',
      status: 'idle',
      updateAvailable: false,
      message: '',
    };
    let updateBusy = false;

    const cleanups = [];

    function listen(target, event, handler, opts) {
      if (!target?.addEventListener) return;
      target.addEventListener(event, handler, opts);
      cleanups.push(() => target.removeEventListener(event, handler, opts));
    }

    function getAnnotationsForConv(cid) {
      if (!cid) return [];
      return convAnnotationsById.get(cid) || [];
    }

    function setAnnotationsForConv(cid, list) {
      if (!cid) return;
      const arr = Array.isArray(list) ? list : [];
      convAnnotationsById.set(cid, arr);
      if (cid === currentConvId) {
        annotations = arr;
      }
    }

    function isConvMounted(cid) {
      if (!cid) return false;
      return visiblePanes.some((p) => p.conversationId === cid);
    }

    function getActivePane() {
      if (activePaneEl) {
        const hit = visiblePanes.find((p) => p.convEl === activePaneEl);
        if (hit) return hit;
      }
      return visiblePanes[0] || null;
    }

    function findPaneForNode(node) {
      if (!node || visiblePanes.length === 0) return null;
      const elem = node.nodeType === 1 ? node : node.parentElement;
      if (!elem) return null;
      for (const p of visiblePanes) {
        if (p.convEl && p.convEl.contains(elem)) return p;
      }
      for (const p of visiblePanes) {
        if (p.paneEl && p.paneEl.contains(elem)) return p;
      }
      return null;
    }

    function findPaneForPoint(x, y) {
      for (const p of visiblePanes) {
        try {
          const r = p.convEl?.getBoundingClientRect?.();
          if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return p;
        } catch {}
      }
      return null;
    }

    function findPaneForConvId(cid) {
      if (!cid) return getActivePane();
      return (
        visiblePanes.find((p) => p.conversationId === cid && p.convEl === activePaneEl) ||
        visiblePanes.find((p) => p.conversationId === cid) ||
        null
      );
    }

    function activatePane(pane) {
      if (!pane || !pane.convEl) return false;
      const changed = activePaneEl !== pane.convEl || currentConvId !== pane.conversationId;
      activePaneEl = pane.convEl;
      currentConvId = pane.conversationId || '';
      currentProjectId = pane.projectId || '';
      currentProjectName = pane.projectName || '';
      annotations = getAnnotationsForConv(currentConvId);
      resolvedEntries = pane.resolvedEntries || [];
      if (changed) {
        renderFab();
        if (drawerOpen) updateDrawer();
      }
      return changed;
    }

    function setCachedStyle(annId, st) {
      if (!annId || !BRUSH_LABEL[st]) return;
      styleCache[annId] = st;
      saveStyleCache(styleCache);
    }

    function effectiveStyle(ann) {
      if (ann?.style && BRUSH_LABEL[ann.style]) return ann.style;
      if (ann?.id && styleCache[ann.id] && BRUSH_LABEL[styleCache[ann.id]]) return styleCache[ann.id];
      return settings.defaultStyle;
    }

    function updateSettings(patch) {
      if (patch && typeof patch.autoHighlight === 'boolean') {
        patch = { ...patch, autoModeUserPicked: true };
      }
      if (patch && patch.defaultStyle && BRUSH_LABEL[patch.defaultStyle]) {
        patch = { ...patch, styleUserPicked: true };
      }
      if (patch && typeof patch.syncNativeQuote === 'boolean') {
        patch = { ...patch, quoteSyncUserPicked: true };
      }
      Object.assign(settings, patch);
      saveSettings(settings);
      // Persist to disk (~/.gemini/config/chat-annotator-data/settings.json) so settings survive host upgrades & port changes!
      rpc.call('saveSettings', settings).catch(() => {});
      applyHighlights();
      renderOverlaysNow();
      renderFab();
      if (drawerOpen) updateDrawer();
      if (hubOpen) updateWideHub();
    }

    async function hydratePersistedSettings() {
      try {
        const remote = await rpc.call('getSettings', {});
        if (!remote || typeof remote !== 'object') return;
        if (remote._persisted) {
          let changed = false;
          for (const key of ['autoHighlight', 'autoModeUserPicked', 'defaultColor', 'defaultStyle', 'styleUserPicked', 'syncNativeQuote', 'quoteSyncUserPicked', 'updateMode']) {
            if (remote[key] !== undefined && remote[key] !== settings[key]) {
              settings[key] = remote[key];
              changed = true;
            }
          }
          saveSettings(settings);
          if (changed) {
            applyHighlights();
            renderOverlaysNow();
            renderFab();
            if (drawerOpen) updateDrawer();
          }
        } else {
          // One-time migration: persist existing browser localStorage settings to disk outside plugin folder
          rpc.call('saveSettings', settings).catch(() => {});
        }
      } catch {}
      try {
        const st = await rpc.call('getUpdateStatus', {});
        if (st && typeof st === 'object') {
          updateStatus = { ...updateStatus, ...st };
          if (drawerOpen && drawerSettingsOpen) updateSettingsInsideDrawer();
        }
      } catch {}
    }

    function syncTheme() {
      const dark = detectDarkTheme();
      const changed = dark !== isDarkMode;
      isDarkMode = dark;
      const mode = dark ? 'dark' : 'light';
      doc.documentElement.setAttribute('data-ag-ann-theme', mode);
      if (portalEl) portalEl.setAttribute('data-theme', mode);
      if (paintLayerEl) paintLayerEl.setAttribute('data-theme', mode);
      if (changed) scheduleOverlays();
    }

    function mountBaseDom() {
      if (BOOT.css) {
        styleEl = doc.getElementById(STYLE_ID);
        if (!styleEl) {
          styleEl = el('style', { id: STYLE_ID, 'data-ag-ann-ignore': '1' });
          (doc.head || doc.documentElement).appendChild(styleEl);
        }
        styleEl.textContent = BOOT.css;
      }

      const oldPaint = doc.getElementById(PAINT_LAYER_ID);
      if (oldPaint) oldPaint.remove();
      paintLayerEl = el('div', { id: PAINT_LAYER_ID, 'data-ag-ann-ignore': '1' });
      doc.body.appendChild(paintLayerEl);

      const oldPortal = doc.getElementById(PORTAL_ID);
      if (oldPortal) oldPortal.remove();
      portalEl = el('div', { id: PORTAL_ID, 'data-ag-ann-ignore': '1' });
      marginLayerEl = el('div', { class: 'ag-ann-margin-layer' });
      portalEl.appendChild(marginLayerEl);
      doc.body.appendChild(portalEl);
      syncTheme();
    }

    function showToast(message, opts = {}) {
      if (destroyed || !portalEl || !message) return;
      if (toastTimer) clearTimeout(toastTimer);
      if (toastEl) toastEl.remove();

      const hasUndo = typeof opts.onUndo === 'function';
      const box = el('div', { class: 'ag-ann-toast ag-ann-glass', role: 'status' });
      box.appendChild(el('span', null, message));
      if (hasUndo) {
        const undoBtn = el('button', { type: 'button', class: 'ag-ann-toast-undo' }, opts.undoLabel || '撤销');
        undoBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          if (toastTimer) clearTimeout(toastTimer);
          if (toastEl) {
            toastEl.remove();
            toastEl = null;
          }
          await opts.onUndo();
        });
        box.appendChild(undoBtn);
      } else {
        box.style.pointerEvents = 'none';
      }
      portalEl.appendChild(box);
      toastEl = box;
      toastTimer = setTimeout(() => {
        if (toastEl === box) {
          box.remove();
          toastEl = null;
        }
      }, hasUndo ? 6000 : 2400);
    }

    function clearHighlightBuckets() {
      if (typeof CSS === 'undefined' || !CSS?.highlights?.delete) return;
      for (const st of ['marker', 'underline', 'wavy']) {
        for (const c of COLORS) CSS.highlights.delete(`${HL_PREFIX}${st}-${c.id}`);
      }
      // Clean legacy v1.5 bucket names too
      for (const c of COLORS) CSS.highlights.delete(`${HL_PREFIX}${c.id}`);
      CSS.highlights.delete(`${HL_PREFIX}hover`);
      CSS.highlights.delete(`${HL_PREFIX}preview`);
      CSS.highlights.delete(`${HL_PREFIX}flash`);
    }

    function applyHighlights() {
      if (typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      const buckets = {};
      for (const st of ['marker', 'underline', 'wavy']) {
        for (const c of COLORS) buckets[`${st}-${c.id}`] = [];
      }
      for (const item of allResolvedEntries) {
        const st = effectiveStyle(item.annotation);
        if (st === 'watercolor') continue; // Rendered via per-pane clipped SVG paint layer!
        const col = COLOR_LABEL[item.annotation.color] ? item.annotation.color : 'amber';
        const key = `${st}-${col}`;
        if (buckets[key]) buckets[key].push(item.range);
      }
      for (const [key, ranges] of Object.entries(buckets)) {
        const hlName = HL_PREFIX + key;
        if (ranges.length > 0) CSS.highlights.set(hlName, new Highlight(...ranges));
        else CSS.highlights.delete(hlName);
      }
      // Clean legacy v1.5 names
      for (const c of COLORS) CSS.highlights.delete(`${HL_PREFIX}${c.id}`);
    }

    function setPreviewHighlight(range) {
      if (typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (range) CSS.highlights.set(`${HL_PREFIX}preview`, new Highlight(range));
      else CSS.highlights.delete(`${HL_PREFIX}preview`);
    }

    function flashHighlight(range) {
      if (!range || typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (flashTimer) clearTimeout(flashTimer);
      CSS.highlights.set(`${HL_PREFIX}flash`, new Highlight(range));
      flashTimer = setTimeout(() => {
        CSS.highlights.delete(`${HL_PREFIX}flash`);
        flashTimer = null;
      }, 1600);
    }

    function isRangeLive(range) {
      return Boolean(
        range &&
          range.startContainer &&
          range.endContainer &&
          range.startContainer.isConnected !== false &&
          range.endContainer.isConnected !== false &&
          !range.collapsed
      );
    }

    function reanchorAll(forceFull = true) {
      if (destroyed) return;
      if (visiblePanes.length === 0) {
        resolvedEntries = [];
        allResolvedEntries = [];
        applyHighlights();
        scheduleOverlays();
        return;
      }

      let anyRebuilt = false;
      const flat = [];

      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        const list = getAnnotationsForConv(pane.conversationId);
        if (!conv || conv.isConnected === false || list.length === 0) {
          pane.resolvedEntries = [];
          continue;
        }

        let paneHealthy = !forceFull && pane.resolvedEntries.length === list.length;
        if (paneHealthy) {
          for (let i = 0; i < pane.resolvedEntries.length; i++) {
            if (pane.resolvedEntries[i].annotation.id !== list[i].id || !isRangeLive(pane.resolvedEntries[i].range)) {
              paneHealthy = false;
              break;
            }
            pane.resolvedEntries[i].annotation = list[i];
          }
        }

        if (!paneHealthy) {
          anyRebuilt = true;
          const index = Anchor.buildTextIndex(conv);
          const next = [];
          for (let i = 0; i < list.length; i++) {
            const ann = list[i];
            const range = Anchor.resolveAnchorToRange(ann.anchor, index, doc);
            if (range && range.startContainer && range.endContainer) {
              next.push({
                annotation: ann,
                range,
                conversationId: pane.conversationId,
                convEl: conv,
              });
            }
          }
          pane.resolvedEntries = next;
        }

        for (let i = 0; i < pane.resolvedEntries.length; i++) {
          flat.push(pane.resolvedEntries[i]);
        }
      }

      if (anyRebuilt) reanchorRuns += 1;
      allResolvedEntries = flat;
      const activePane = getActivePane();
      resolvedEntries = activePane ? activePane.resolvedEntries : [];

      if (!anyRebuilt && !forceFull) {
        scheduleOverlays();
        return;
      }

      applyHighlights();
      renderOverlaysNow();

      if (pendingJump) {
        if (Date.now() > pendingJump.expiresAt) {
          pendingJump = null;
        } else {
          const hit = allResolvedEntries.find(
            (e) => e.conversationId === pendingJump.conversationId && e.annotation.id === pendingJump.annotation.id
          );
          if (hit) {
            const target = pendingJump.annotation;
            const targetCid = pendingJump.conversationId;
            pendingJump = null;
            jumpToAnnotation({ ...target, conversationId: targetCid });
          }
        }
      }
    }

    function scheduleReanchor(delayMs = 180) {
      if (destroyed) return;
      if (reanchorTimer) clearTimeout(reanchorTimer);
      reanchorTimer = setTimeout(() => {
        reanchorTimer = null;
        reanchorAll(false);
      }, delayMs);
    }

    function renderOverlaysNow() {
      if (destroyed) return;
      if (rafOverlayId) {
        win.cancelAnimationFrame?.(rafOverlayId);
        rafOverlayId = null;
      }
      renderWatercolorLayer();
      renderMarginBadges();
      positionFab();
    }

    function scheduleOverlays() {
      if (destroyed || rafOverlayId) return;
      rafOverlayId = win.requestAnimationFrame(() => {
        rafOverlayId = null;
        renderWatercolorLayer();
        renderMarginBadges();
        positionFab();
      });
    }

    /**
     * Render Apple Pencil / iPad watercolor highlighter strokes via per-pane clipped SVG overlay.
     * Supports single-pane, horizontal split, vertical split, and grid tiling simultaneously!
     * Zero host DOM mutation; deterministic organic chisel-tip curves & ink pooling gradient.
     */
    function renderWatercolorLayer() {
      if (!paintLayerEl) return;
      if (visiblePanes.length === 0) {
        paintLayerEl.textContent = '';
        paintLayerEl.style.display = 'none';
        return;
      }

      const paneWork = [];
      for (const pane of visiblePanes) {
        const wcEntries = (pane.resolvedEntries || []).filter((it) => effectiveStyle(it.annotation) === 'watercolor');
        if (wcEntries.length === 0) continue;
        const conv = pane.convEl;
        if (!conv || conv.isConnected === false) continue;
        const clipEl = getScrollViewport(conv) || conv;
        const clipRect = clipEl.getBoundingClientRect();
        if (clipRect.width < 100 || clipRect.height < 60) continue;

        // Clip strictly above THIS pane's own bottom composer area
        const paneBox = pane.paneEl || conv;
        const composerBox =
          conv.querySelector?.('[data-testid="agent-input-box"]') ||
          paneBox?.querySelector?.('[data-testid="agent-input-box"]') ||
          (visiblePanes.length === 1 ? doc.querySelector('[data-testid="agent-input-box"]') : null);
        const compRect = composerBox ? composerBox.getBoundingClientRect() : null;
        const safeBottom =
          compRect && compRect.top > clipRect.top + 60 ? Math.min(clipRect.bottom, compRect.top - 4) : clipRect.bottom;
        const top = Math.max(0, Math.round(clipRect.top));
        const left = Math.max(0, Math.round(clipRect.left));
        const width = Math.max(0, Math.round(clipRect.width));
        const height = Math.max(0, Math.round(safeBottom - top));
        if (width < 40 || height < 24) continue;

        paneWork.push({ wcEntries, top, left, width, height });
      }

      if (paneWork.length === 0) {
        paintLayerEl.textContent = '';
        paintLayerEl.style.display = 'none';
        return;
      }

      const vw = Math.max(1, Math.round(win.innerWidth || doc.documentElement?.clientWidth || 1280));
      const vh = Math.max(1, Math.round(win.innerHeight || doc.documentElement?.clientHeight || 800));
      paintLayerEl.style.display = 'block';
      paintLayerEl.style.top = '0px';
      paintLayerEl.style.left = '0px';
      paintLayerEl.style.width = `${vw}px`;
      paintLayerEl.style.height = `${vh}px`;

      const palette = isDarkMode ? WATERCOLOR_INK.dark : WATERCOLOR_INK.light;
      const NS = 'http://www.w3.org/2000/svg';
      const svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('width', String(vw));
      svg.setAttribute('height', String(vh));
      svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      svg.style.cssText = 'display:block;width:100%;height:100%;overflow:hidden;';

      const defs = doc.createElementNS(NS, 'defs');
      const flt = doc.createElementNS(NS, 'filter');
      flt.setAttribute('id', 'ag-wc-soft');
      flt.setAttribute('x', '-4%');
      flt.setAttribute('y', '-20%');
      flt.setAttribute('width', '108%');
      flt.setAttribute('height', '140%');
      const blur = doc.createElementNS(NS, 'feGaussianBlur');
      blur.setAttribute('stdDeviation', '0.55');
      flt.appendChild(blur);
      defs.appendChild(flt);

      for (const col of COLORS) {
        const ink = palette[col.id] || palette.amber;
        const lg = doc.createElementNS(NS, 'linearGradient');
        lg.setAttribute('id', `ag-wc-g-${col.id}`);
        lg.setAttribute('x1', '0%');
        lg.setAttribute('y1', '0%');
        lg.setAttribute('x2', '100%');
        lg.setAttribute('y2', '2%');
        const stops = [
          ['0%', ink.edge],
          ['9%', ink.mid],
          ['50%', ink.core],
          ['91%', ink.mid],
          ['100%', ink.edge],
        ];
        for (const [off, stopColor] of stops) {
          const st = doc.createElementNS(NS, 'stop');
          st.setAttribute('offset', off);
          st.setAttribute('stop-color', stopColor);
          lg.appendChild(st);
        }
        defs.appendChild(lg);
      }

      paneWork.forEach((pw, pIdx) => {
        const cp = doc.createElementNS(NS, 'clipPath');
        cp.setAttribute('id', `ag-wc-clip-${pIdx}`);
        const rectNode = doc.createElementNS(NS, 'rect');
        rectNode.setAttribute('x', String(pw.left));
        rectNode.setAttribute('y', String(pw.top));
        rectNode.setAttribute('width', String(pw.width));
        rectNode.setAttribute('height', String(pw.height));
        cp.appendChild(rectNode);
        defs.appendChild(cp);
      });
      svg.appendChild(defs);

      paneWork.forEach((pw, pIdx) => {
        const group = doc.createElementNS(NS, 'g');
        group.setAttribute('clip-path', `url(#ag-wc-clip-${pIdx})`);

        for (const item of pw.wcEntries) {
          let rawRects;
          try {
            rawRects = Array.from(item.range.getClientRects?.() || []);
          } catch {
            continue;
          }
          const col = COLOR_LABEL[item.annotation.color] ? item.annotation.color : 'amber';
          const seedBase = hashSeed(item.annotation.id);

          const visible = [];
          for (const r of rawRects) {
            if (!r || r.width < 1 || r.height < 4) continue;
            if (r.bottom < pw.top || r.top > pw.top + pw.height) continue;
            if (r.right < pw.left || r.left > pw.left + pw.width) continue;
            visible.push({
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
              cy: (r.top + r.bottom) / 2,
            });
          }
          if (visible.length === 0) continue;

          const heights = visible.map((v) => v.height).sort((a, b) => a - b);
          const medianH = Math.min(28, Math.max(14, heights[Math.floor(heights.length / 2)] || 20));

          const merged = [];
          for (const r of visible) {
            const prev = merged[merged.length - 1];
            const sameLine =
              prev &&
              Math.abs(prev.cy - r.cy) <= Math.max(medianH * 0.72, 13) &&
              r.left <= prev.right + 18 &&
              r.right >= prev.left - 8;
            if (sameLine) {
              prev.left = Math.min(prev.left, r.left);
              prev.right = Math.max(prev.right, r.right);
              prev.width = prev.right - prev.left;
              if (r.height <= medianH * 1.28) {
                prev.top = Math.min(prev.top, r.top);
                prev.bottom = Math.max(prev.bottom, r.bottom);
                prev.height = prev.bottom - prev.top;
                prev.cy = (prev.top + prev.bottom) / 2;
              }
            } else {
              const clampedH = Math.min(r.height, medianH * 1.25);
              const top = r.height > clampedH ? r.cy - clampedH / 2 : r.top;
              merged.push({
                left: r.left,
                top,
                right: r.right,
                bottom: top + clampedH,
                width: r.width,
                height: clampedH,
                cy: r.cy,
              });
            }
          }

          merged.forEach((r, idx) => {
            const s = (seedBase + idx * 7919) >>> 0;
            const tiltL = ((s % 5) - 2) * 0.28;
            const tiltR = (((s >> 4) % 5) - 2) * 0.28;
            const bowT = (((s >> 8) % 5) - 2) * 0.25;
            const bowB = (((s >> 12) % 5) - 2) * 0.25;

            const x = r.left - 2.5;
            const y = r.top + Math.max(0.5, r.height * 0.08);
            const w = r.width + 5;
            const h = Math.max(12, r.height * 0.86);
            const slant = Math.min(2.4, h * 0.12);
            const tip = Math.min(3.5, h * 0.18);

            const d = [
              `M ${(x + slant + tip).toFixed(1)} ${(y + tiltL).toFixed(1)}`,
              `Q ${(x + w * 0.5).toFixed(1)} ${(y + bowT).toFixed(1)} ${(x + w - tip * 0.7).toFixed(1)} ${(y + tiltR).toFixed(1)}`,
              `Q ${(x + w + 0.6).toFixed(1)} ${(y + h * 0.2 + tiltR).toFixed(1)} ${(x + w - slant * 0.4).toFixed(1)} ${(y + h * 0.55 + tiltR * 0.5).toFixed(1)}`,
              `Q ${(x + w - slant).toFixed(1)} ${(y + h + tiltR * 0.5).toFixed(1)} ${(x + w - slant - tip).toFixed(1)} ${(y + h + tiltR * 0.5).toFixed(1)}`,
              `Q ${(x + w * 0.5).toFixed(1)} ${(y + h + bowB).toFixed(1)} ${(x + tip * 0.7).toFixed(1)} ${(y + h + tiltL * 0.5).toFixed(1)}`,
              `Q ${(x - 0.5).toFixed(1)} ${(y + h * 0.8 + tiltL * 0.4).toFixed(1)} ${(x + slant * 0.45).toFixed(1)} ${(y + h * 0.4 + tiltL * 0.5).toFixed(1)}`,
              `Q ${(x + slant).toFixed(1)} ${(y + tiltL).toFixed(1)} ${(x + slant + tip).toFixed(1)} ${(y + tiltL).toFixed(1)}`,
              'Z',
            ].join(' ');

            const wash = doc.createElementNS(NS, 'path');
            wash.setAttribute('d', d);
            wash.setAttribute('fill', `url(#ag-wc-g-${col})`);
            wash.setAttribute('filter', 'url(#ag-wc-soft)');
            group.appendChild(wash);
          });
        }

        svg.appendChild(group);
      });

      paintLayerEl.textContent = '';
      paintLayerEl.appendChild(svg);
    }

    function setHoverHighlightRange(range) {
      if (typeof CSS === 'undefined' || !CSS?.highlights || typeof Highlight === 'undefined') return;
      if (range) CSS.highlights.set(`${HL_PREFIX}hover`, new Highlight(range));
      else CSS.highlights.delete(`${HL_PREFIX}hover`);
    }

    function clearHoverFocus() {
      if (hoverLeaveTimer) {
        clearTimeout(hoverLeaveTimer);
        hoverLeaveTimer = null;
      }
      if (quickDelAutoTimer) {
        clearTimeout(quickDelAutoTimer);
        quickDelAutoTimer = null;
      }
      if (hoverMoveTimer) {
        clearTimeout(hoverMoveTimer);
        hoverMoveTimer = null;
      }
      activeHoverId = '';
      activeHoverEntry = null;
      pointerOnQuickDel = false;
      setHoverHighlightRange(null);
      if (quickDelEl) {
        quickDelEl.remove();
        quickDelEl = null;
      }
      closeHoverTip();
    }

    function scheduleClearHoverFocus(delayMs = 220) {
      if (hoverLeaveTimer) clearTimeout(hoverLeaveTimer);
      hoverLeaveTimer = setTimeout(() => {
        hoverLeaveTimer = null;
        if (!pointerOnQuickDel) clearHoverFocus();
      }, delayMs);
    }

    function setHoverFocus(ann, anchorRect, opts = {}) {
      if (destroyed || !portalEl || !ann || popoverEl || toolbarEl || hubOpen) return;
      if (hoverLeaveTimer) {
        clearTimeout(hoverLeaveTimer);
        hoverLeaveTimer = null;
      }
      if (quickDelAutoTimer) {
        clearTimeout(quickDelAutoTimer);
        quickDelAutoTimer = null;
      }

      const targetCid = opts.conversationId || ann.conversationId || '';
      const entry =
        allResolvedEntries.find(
          (e) =>
            e.annotation.id === ann.id &&
            (!opts.convEl || e.convEl === opts.convEl) &&
            (!targetCid || e.conversationId === targetCid)
        ) || allResolvedEntries.find((e) => e.annotation.id === ann.id);
      if (!entry?.range) return;

      activeHoverId = ann.id;
      activeHoverEntry = entry;
      setHoverHighlightRange(entry.range);

      // Position enlarged 26×26px (42×42px hit box) × button at top-right corner of the targeted highlight line!
      const rect = anchorRect || pickBestSelectionRect(entry.range);
      if (rect && (rect.width > 0 || rect.height > 0)) {
        if (!quickDelEl) {
          quickDelEl = el('button', {
            type: 'button',
            class: 'ag-ann-quick-del',
            'aria-label': '快速删除高亮',
            title: '删除此标记（快捷键 D / Backspace）',
          });
          quickDelEl.appendChild(svgIcon('close', 12));
          quickDelEl.addEventListener('mouseenter', () => {
            pointerOnQuickDel = true;
            if (hoverLeaveTimer) {
              clearTimeout(hoverLeaveTimer);
              hoverLeaveTimer = null;
            }
            if (quickDelAutoTimer) {
              clearTimeout(quickDelAutoTimer);
              quickDelAutoTimer = null;
            }
          });
          quickDelEl.addEventListener('mouseleave', () => {
            pointerOnQuickDel = false;
            scheduleClearHoverFocus(200);
          });
          portalEl.appendChild(quickDelEl);
        }
        quickDelEl.setAttribute('data-ann-id', ann.id);
        quickDelEl.onclick = (ev) => {
          ev.stopPropagation();
          const cid = entry.conversationId || currentConvId;
          const targetAnn = getAnnotationsForConv(cid).find((a) => a.id === ann.id) || ann;
          clearHoverFocus();
          deleteWithUndo(targetAnn, cid);
        };
        const pos = clampPosition(rect.right - 2, rect.top - 16, 26, 26);
        quickDelEl.style.left = `${pos.left}px`;
        quickDelEl.style.top = `${pos.top}px`;
      }

      if (opts.autoExpireMs > 0) {
        quickDelAutoTimer = setTimeout(() => {
          quickDelAutoTimer = null;
          if (!pointerOnQuickDel && activeHoverId === ann.id) {
            clearHoverFocus();
          }
        }, opts.autoExpireMs);
      }
    }

    function pickLastLineRect(range) {
      try {
        const rects = Array.from(range.getClientRects?.() || []).filter((r) => r.width > 1 && r.height > 4);
        if (rects.length > 0) return rects[rects.length - 1];
      } catch {}
      return range?.getBoundingClientRect?.() || null;
    }

    function closeHoverTip() {
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      hoverTargetId = '';
      if (hoverTipEl) {
        hoverTipEl.remove();
        hoverTipEl = null;
      }
    }

    function showHoverTip(ann, rect) {
      if (destroyed || !portalEl || popoverEl || toolbarEl || hubOpen || !ann?.comments?.length) return;
      if (hoverTipEl && hoverTargetId === ann.id) return;
      closeHoverTip();
      hoverTargetId = ann.id;

      const tip = el('div', { class: 'ag-ann-hover-tip ag-ann-glass', role: 'tooltip' });
      const head = el('div', { class: 'ag-ann-hover-head' });
      head.appendChild(el('span', null, `${COLOR_LABEL[ann.color] || '重点'} · ${ann.comments.length} 条评论`));
      head.appendChild(el('span', null, '点击编辑 · D 删除'));
      tip.appendChild(head);

      const latest = ann.comments[ann.comments.length - 1];
      const prefix = latest.author === 'agent' ? 'Agent：' : '';
      tip.appendChild(el('div', { class: 'ag-ann-hover-body' }, `${prefix}${latest.body}`));

      portalEl.appendChild(tip);
      hoverTipEl = tip;
      const tw = tip.offsetWidth || 240;
      const th = tip.offsetHeight || 68;
      const preferredTop = rect.top - th - 8;
      const top = preferredTop >= 12 ? preferredTop : rect.bottom + 8;
      const pos = clampPosition(rect.left, top, tw, th);
      tip.style.left = `${pos.left}px`;
      tip.style.top = `${pos.top}px`;
    }

    function renderMarginBadges() {
      if (!marginLayerEl) return;
      marginLayerEl.textContent = '';
      if (visiblePanes.length === 0) return;

      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        const entries = pane.resolvedEntries || [];
        if (!conv || conv.isConnected === false || entries.length === 0) continue;

        const convRect = conv.getBoundingClientRect();
        if (convRect.width < 160 || convRect.height < 100) continue;

        const topBound = Math.max(convRect.top + 8, 48);
        const bottomBound = Math.min(convRect.bottom - 90, win.innerHeight - 90);
        const badgeRight = Math.max(14, win.innerWidth - convRect.right + 14);

        const candidates = [];
        for (const item of entries) {
          const cmtCount = item.annotation.comments?.length || 0;
          if (cmtCount === 0) continue;
          let rect;
          try {
            rect = item.range.getBoundingClientRect();
          } catch {
            continue;
          }
          if (!rect || (rect.width === 0 && rect.height === 0)) continue;
          if (rect.bottom < topBound || rect.top > bottomBound) continue;
          candidates.push({ item, top: Math.round(Math.max(topBound, rect.top)) });
        }

        candidates.sort((a, b) => a.top - b.top);
        let lastBottom = -999;
        for (const c of candidates) {
          const y = Math.max(c.top, lastBottom + 4);
          if (y > bottomBound) break;
          lastBottom = y + 22;

          const ann = c.item.annotation;
          const badge = el('button', {
            type: 'button',
            class: 'ag-ann-margin-badge',
            'data-resolved': ann.resolved ? '1' : '0',
            title: `${ann.comments.length} 条评论 · 点击查看`,
          });
          badge.style.top = `${y}px`;
          badge.style.right = `${badgeRight}px`;
          badge.appendChild(el('span', { class: 'ag-ann-margin-dot', 'data-color': ann.color }));
          badge.appendChild(el('span', null, String(ann.comments.length)));
          badge.addEventListener('mouseenter', () => {
            const bRect = badge.getBoundingClientRect();
            showHoverTip(ann, { left: bRect.left - 250, top: bRect.top, bottom: bRect.bottom });
          });
          badge.addEventListener('mouseleave', closeHoverTip);
          badge.addEventListener('click', (ev) => {
            ev.stopPropagation();
            closeHoverTip();
            activatePane(pane);
            const rect = c.item.range.getBoundingClientRect();
            openExistingPopover(ann, rect, { conversationId: pane.conversationId, convEl: pane.convEl });
          });
          marginLayerEl.appendChild(badge);
        }
      }
    }

    function positionFab() {
      if (!fabEl) return;
      const conv = getActivePane()?.convEl || getConversationRoot(activePaneEl);
      if (!conv) {
        fabEl.style.display = 'none';
        return;
      }
      const rect = conv.getBoundingClientRect();
      if (rect.width < 160) {
        fabEl.style.display = 'none';
        return;
      }
      fabEl.style.display = 'inline-flex';
      const top = Math.max(54, Math.round(rect.top + 14));
      const right = Math.max(16, Math.round(win.innerWidth - rect.right + 16));
      fabEl.style.top = `${top}px`;
      fabEl.style.right = `${right}px`;
    }

    function renderFab() {
      if (!portalEl) return;
      if (!fabEl || !fabSlots) {
        fabEl = el('button', {
          type: 'button',
          class: 'ag-ann-fab ag-ann-glass',
          title: '查看对话标记与设置 (Alt+Shift+M)',
        });
        fabEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
        fabEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        fabEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          toggleDrawer();
        });
        const dot = el('span', { class: 'ag-ann-margin-dot', 'data-color': settings.defaultColor });
        const icon = svgIcon('bookmark', 13);
        const label = el('span', null, '标记');
        const count = el('span', { class: 'ag-ann-fab-count' }, '');
        fabEl.append(dot, icon, label, count);
        portalEl.appendChild(fabEl);
        fabSlots = { dot, icon, count };
      }
      fabEl.setAttribute('data-empty', annotations.length === 0 ? '1' : '0');
      fabSlots.dot.setAttribute('data-color', settings.defaultColor);
      fabSlots.dot.style.display = settings.autoHighlight ? '' : 'none';
      fabSlots.icon.style.display = settings.autoHighlight ? 'none' : '';
      fabSlots.count.textContent = String(annotations.length);
      fabSlots.count.style.display = annotations.length > 0 ? 'inline-flex' : 'none';
      positionFab();
    }

    function closeToolbar() {
      if (toolbarEl) {
        toolbarEl.remove();
        toolbarEl = null;
      }
      pendingSelection = null;
    }

    function closePopover() {
      if (popoverEl) {
        popoverEl.remove();
        popoverEl = null;
      }
      setPreviewHighlight(null);
    }

    function clampPosition(left, top, width, height) {
      const vw = win.innerWidth || 1280;
      const vh = win.innerHeight || 800;
      return {
        left: Math.round(Math.max(10, Math.min(left, vw - width - 10))),
        top: Math.round(Math.max(10, Math.min(top, vh - height - 10))),
      };
    }

    function pickBestSelectionRect(range) {
      try {
        const rects = Array.from(range.getClientRects?.() || []).filter((r) => r.width > 0 && r.height > 0);
        if (rects.length > 0) {
          const visible = rects.find((r) => r.bottom > 44 && r.top < (win.innerHeight || 800) - 80);
          return visible || rects[0];
        }
      } catch {}
      return range.getBoundingClientRect();
    }

    function positionToolbar() {
      if (!toolbarEl || !pendingSelection?.range) return;
      let rect;
      try {
        rect = pickLastLineRect(pendingSelection.range) || pickBestSelectionRect(pendingSelection.range);
      } catch {
        closeToolbar();
        return;
      }
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        closeToolbar();
        return;
      }
      pendingSelection.rect = rect;
      const bw = toolbarEl.offsetWidth || 26;
      const bh = toolbarEl.offsetHeight || 26;
      const pos = clampPosition(rect.right - 2, rect.top - 16, bw, bh);
      toolbarEl.style.left = `${pos.left}px`;
      toolbarEl.style.top = `${pos.top}px`;
    }

    function openToolbarForSelection(captured) {
      if (!captured?.range || !captured?.anchor) return;
      clearHoverFocus();
      closeToolbar();
      pendingSelection = {
        range: captured.range,
        anchor: captured.anchor,
        rect: captured.rect,
        conversationId: captured.conversationId || currentConvId,
        convEl: captured.convEl || getActivePane()?.convEl || null,
      };

      const color = COLOR_LABEL[settings.defaultColor] ? settings.defaultColor : 'amber';
      const styleLabel = BRUSH_LABEL[settings.defaultStyle] || '背景色';
      const btn = el('button', {
        type: 'button',
        class: 'ag-ann-quick-mark',
        'data-color': color,
        'aria-label': `一键高亮（${COLOR_LABEL[color]} · ${styleLabel}）`,
        title: `一键高亮（${COLOR_LABEL[color]} · ${styleLabel}）｜快捷键 1~4 上色 · C 写评论`,
      });
      btn.appendChild(svgIcon('highlighter', 13));
      // Preserve live text selection on pointer/mousedown so click always highlights cleanly
      btn.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
      });
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const saved = pendingSelection;
        if (!saved) return;
        const targetCid = saved.conversationId || currentConvId;
        const dup = getAnnotationsForConv(targetCid).find(
          (a) =>
            a.anchor?.exact === saved.anchor.exact &&
            Math.abs((a.anchor?.textOffset ?? -1) - (saved.anchor.textOffset ?? -1)) <= 4
        );
        if (dup) {
          closeToolbar();
          try {
            win.getSelection?.()?.removeAllRanges?.();
          } catch {}
          openExistingPopover(dup, saved.rect, { conversationId: targetCid, convEl: saved.convEl });
          return;
        }
        await createFromPending(settings.defaultColor, '', { style: settings.defaultStyle, quickMark: true });
      });

      portalEl.appendChild(btn);
      toolbarEl = btn;
      positionToolbar();
    }

    async function refreshOpenViews() {
      if (activeScope !== 'conv' || hubOpen) {
        await loadScopedData();
      }
      if (drawerOpen) updateDrawer();
      if (hubOpen) updateWideHub();
    }

    async function createFromPending(color, commentText, opts = {}) {
      const saved = pendingSelection;
      const targetCid = saved?.conversationId || currentConvId;
      const targetConvEl = saved?.convEl || getActivePane()?.convEl || getConversationRoot();
      if (!saved || !targetCid) return null;
      closeToolbar();
      try {
        win.getSelection?.()?.removeAllRanges?.();
      } catch {}
      const proj = getProjectMetaForRoot(targetConvEl);
      const useStyle = opts.style || settings.defaultStyle;
      try {
        const res = await rpc.call('create', {
          conversationId: targetCid,
          conversationTitle: getConversationTitleForRoot(targetConvEl, targetCid),
          projectId: proj.projectId,
          projectName: proj.projectName,
          color,
          style: useStyle,
          anchor: saved.anchor,
          comment: commentText,
        });
        if (res?.annotation?.id) setCachedStyle(res.annotation.id, useStyle);
        // If user clicked native Quote / Side Question while this auto-highlight RPC was in-flight, cancel immediately!
        if (opts.autoMode && cancelInFlightAuto && res?.annotation?.id) {
          cancelInFlightAuto = false;
          const del = await rpc.call('delete', { conversationId: targetCid, annotationId: res.annotation.id }).catch(() => null);
          if (del?.state) setAnnotationsForConv(targetCid, del.state.annotations);
          clearHoverFocus();
          reanchorAll(true);
          renderFab();
          await refreshOpenViews();
          return null;
        }
        setAnnotationsForConv(targetCid, res.state.annotations);
        reanchorAll(true);
        renderFab();
        await refreshOpenViews();
        if (opts.quoteToComposer) {
          sendSingleToAgent(res.annotation, { savedToo: true, convEl: targetConvEl });
        } else if (opts.autoMode || opts.quickMark) {
          if (opts.autoMode) {
            lastAutoCreated = {
              id: res.annotation.id,
              conversationId: targetCid,
              convEl: targetConvEl,
              exact: String(res.annotation.anchor?.exact || '').trim(),
              ts: Date.now(),
              baseQuotePills: countNativeQuotePills(doc),
              baseSidePills: countSideQuestionPills(doc),
              baseSideOpen: isSideQuestionOpen(doc),
            };
            startAutoCancelDomWatch();
          } else {
            stopAutoCancelDomWatch();
            lastAutoCreated = null;
          }
          // Surface the matching 26×26px top-right × delete badge right on the freshly highlighted region!
          const freshEntry =
            allResolvedEntries.find(
              (e) => e.annotation.id === res.annotation.id && e.conversationId === targetCid && (!targetConvEl || e.convEl === targetConvEl)
            ) || allResolvedEntries.find((e) => e.annotation.id === res.annotation.id);
          const freshRect = freshEntry ? pickLastLineRect(freshEntry.range) : saved.rect;
          if (freshEntry && freshRect) {
            setHoverFocus(res.annotation, freshRect, {
              autoExpireMs: 4800,
              conversationId: targetCid,
              convEl: targetConvEl,
            });
          }
          showToast(`${BRUSH_LABEL[useStyle]}已标记（${COLOR_LABEL[color]}）· 点右上角 × 或按 D 速删`, {
            undoLabel: '撤销',
            onUndo: async () => {
              stopAutoCancelDomWatch();
              lastAutoCreated = null;
              clearHoverFocus();
              const del = await rpc.call('delete', { conversationId: targetCid, annotationId: res.annotation.id });
              setAnnotationsForConv(targetCid, del.state.annotations);
              reanchorAll(true);
              renderFab();
              await refreshOpenViews();
            },
          });
        } else {
          stopAutoCancelDomWatch();
          lastAutoCreated = null;
          showToast(commentText ? `已添加高亮与评论（${COLOR_LABEL[color]}）` : `已高亮标记（${COLOR_LABEL[color]}）`);
        }
        return res.annotation;
      } catch (err) {
        showToast(`保存失败：${err?.message || err}`);
        return null;
      }
    }

    function hideToast() {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      if (toastEl) {
        toastEl.remove();
        toastEl = null;
      }
    }

    function stopAutoCancelDomWatch() {
      if (autoCancelObserver) {
        autoCancelObserver.disconnect();
        autoCancelObserver = null;
      }
      if (autoCancelWatchTimer) {
        clearTimeout(autoCancelWatchTimer);
        autoCancelWatchTimer = null;
      }
      if (autoCancelCheckTimer) {
        clearTimeout(autoCancelCheckTimer);
        autoCancelCheckTimer = null;
      }
    }

    function checkDomForNativeQuoteOrSide() {
      if (destroyed || !lastAutoCreated) return;
      if (Date.now() < suppressNativeQuoteObserverUntil) return;
      const recent = lastAutoCreated;
      if (!isConvMounted(recent.conversationId) || Date.now() - recent.ts > 20000) {
        stopAutoCancelDomWatch();
        lastAutoCreated = null;
        return;
      }

      // Layer 2a: Native Quote ⌘L inserted a new quote-scope-pill in composer!
      if (!settings.syncNativeQuote && countNativeQuotePills(doc) > recent.baseQuotePills) {
        cancelRecentAutoHighlight('dom-quote-pill');
        return;
      }

      // Layer 2b: Native Side Question ⌘E opened the side panel or inserted a side-question quote pill!
      const sidePillsNow = countSideQuestionPills(doc);
      const sideOpenNow = isSideQuestionOpen(doc);
      if (sidePillsNow > recent.baseSidePills || (!recent.baseSideOpen && sideOpenNow)) {
        cancelRecentAutoHighlight('dom-side-question');
        return;
      }

      // Layer 2c: Side Question panel was already open and its composer received the quoted snippet!
      if (sideOpenNow && recent.exact && recent.exact.length >= 6) {
        const sqEd = doc.querySelector(
          '[data-testid="side-question-tab-composer"] [contenteditable="true"], [data-testid="side-question-panel"] [contenteditable="true"]'
        );
        const sqText = String(sqEd?.textContent || '');
        if (sqText && sqText.includes(recent.exact.slice(0, Math.min(20, recent.exact.length)))) {
          cancelRecentAutoHighlight('dom-side-question-text');
        }
      }
    }

    function startAutoCancelDomWatch() {
      stopAutoCancelDomWatch();
      if (typeof MutationObserver !== 'function' || !doc.body) return;
      autoCancelObserver = new MutationObserver((mutations) => {
        if (!lastAutoCreated) {
          stopAutoCancelDomWatch();
          return;
        }
        let external = false;
        for (let i = 0; i < mutations.length; i++) {
          if (!mutations[i].target?.closest?.(`#${PORTAL_ID}`)) {
            external = true;
            break;
          }
        }
        if (!external) return;
        if (autoCancelCheckTimer) clearTimeout(autoCancelCheckTimer);
        autoCancelCheckTimer = setTimeout(() => {
          autoCancelCheckTimer = null;
          checkDomForNativeQuoteOrSide();
        }, 45);
      });
      autoCancelObserver.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-testid', 'style', 'class'] });
      autoCancelWatchTimer = setTimeout(() => {
        stopAutoCancelDomWatch();
      }, 20500);
    }

    // Silently cancel a freshly auto-created highlight when user actually clicked native Quote ⌘L or Side Question ⌘E
    async function cancelRecentAutoHighlight(reason = 'native-action') {
      if (destroyed) return;
      const recent = lastAutoCreated;
      if (!recent || !isConvMounted(recent.conversationId)) return;
      if (Date.now() - recent.ts > 20000) {
        stopAutoCancelDomWatch();
        lastAutoCreated = null;
        return;
      }
      const targetCid = recent.conversationId;
      const live = getAnnotationsForConv(targetCid).find((a) => a.id === recent.id);
      stopAutoCancelDomWatch();
      lastAutoCreated = null;
      // Never cancel if user already attached comments to it
      if (!live || (live.comments && live.comments.length > 0)) return;
      lastCancelReason = reason;
      try {
        clearHoverFocus();
        hideToast();
        const del = await rpc.call('delete', { conversationId: targetCid, annotationId: live.id });
        setAnnotationsForConv(targetCid, del.state.annotations);
        reanchorAll(true);
        renderFab();
        await refreshOpenViews();
      } catch {}
    }

    function scheduleCancelAutoForNativeAction(actionKind, snap, targetCid = '', targetConvEl = null) {
      if (selectionTimer) {
        clearTimeout(selectionTimer);
        selectionTimer = null;
      }
      const shouldCancelAuto = actionKind === 'side' || !settings.syncNativeQuote;
      if (shouldCancelAuto) {
        cancelInFlightAuto = true;
        setTimeout(() => {
          cancelInFlightAuto = false;
        }, 400);
      }
      // Defer 120ms so Antigravity's native Quote / Side Question click runs 100% untouched first!
      setTimeout(() => {
        closeToolbar();
        if (shouldCancelAuto) {
          cancelRecentAutoHighlight(`button-${actionKind}`);
        } else if (actionKind === 'quote' && snap) {
          handleNativeQuoteMirror(snap, targetCid || currentConvId, targetConvEl);
        }
      }, 120);
    }

    async function handleNativeQuoteMirror(anchorSnapshot, targetConvId = currentConvId, targetConvEl = null) {
      const cid = targetConvId || currentConvId;
      if (!settings.syncNativeQuote || !anchorSnapshot || !cid) return;
      const mirrorKey = `${cid}:${anchorSnapshot.exact}:${anchorSnapshot.textOffset ?? -1}`;
      if (pendingMirrorKeys.has(mirrorKey)) return;
      const dup = getAnnotationsForConv(cid).find(
        (a) =>
          a.anchor?.exact === anchorSnapshot.exact &&
          Math.abs((a.anchor?.textOffset ?? -1) - (anchorSnapshot.textOffset ?? -1)) <= 4
      );
      if (dup) return;
      pendingMirrorKeys.add(mirrorKey);
      const convRoot = targetConvEl || findPaneForConvId(cid)?.convEl || getConversationRoot();
      const proj = getProjectMetaForRoot(convRoot);
      try {
        const res = await rpc.call('create', {
          conversationId: cid,
          conversationTitle: getConversationTitleForRoot(convRoot, cid),
          projectId: proj.projectId,
          projectName: proj.projectName,
          color: 'cobalt',
          style: settings.defaultStyle,
          anchor: anchorSnapshot,
          comment: '',
          source: 'quote',
        });
        if (res?.annotation?.id) setCachedStyle(res.annotation.id, settings.defaultStyle);
        setAnnotationsForConv(cid, res.state.annotations);
        reanchorAll(true);
        renderFab();
        await refreshOpenViews();
      } catch {
      } finally {
        pendingMirrorKeys.delete(mirrorKey);
      }
    }

    async function deleteWithUndo(ann, targetConvId = currentConvId) {
      const cid = targetConvId || ann.conversationId || currentConvId;
      const res = await rpc.call('delete', { conversationId: cid, annotationId: ann.id });
      const deletedCopy = res.deleted || ann;
      if (isConvMounted(cid)) {
        setAnnotationsForConv(cid, res.state.annotations);
        closePopover();
        reanchorAll(true);
        renderFab();
      }
      await refreshOpenViews();
      showToast('已删除标记', {
        undoLabel: '撤销',
        onUndo: async () => {
          const pane = findPaneForConvId(cid);
          const restored = await rpc.call('restore', {
            conversationId: cid,
            conversationTitle: ann.conversationTitle || (pane ? getConversationTitleForRoot(pane.convEl, cid) : ''),
            projectId: ann.projectId && ann.projectId !== '__unassigned__' ? ann.projectId : '',
            projectName: ann.projectName || '',
            annotations: [deletedCopy],
          });
          if (isConvMounted(cid)) {
            setAnnotationsForConv(cid, restored.state.annotations);
            reanchorAll(true);
            renderFab();
          }
          await refreshOpenViews();
          showToast('已恢复标记');
        },
      });
    }

    async function clearResolvedWithUndo() {
      const cid = currentConvId;
      const res = await rpc.call('clearResolved', { conversationId: cid });
      if (!res.clearedCount) return;
      const deletedList = res.deleted || [];
      setAnnotationsForConv(cid, res.state.annotations);
      reanchorAll(true);
      renderFab();
      await refreshOpenViews();
      const activeConvEl = getActivePane()?.convEl || getConversationRoot();
      const proj = getProjectMetaForRoot(activeConvEl);
      showToast(`已清理 ${res.clearedCount} 条已解决标记`, {
        undoLabel: '撤销',
        onUndo: async () => {
          const restored = await rpc.call('restore', {
            conversationId: cid,
            conversationTitle: getConversationTitleForRoot(activeConvEl, cid),
            projectId: proj.projectId,
            projectName: proj.projectName,
            annotations: deletedList,
          });
          if (isConvMounted(cid)) {
            setAnnotationsForConv(cid, restored.state.annotations);
            reanchorAll(true);
            renderFab();
          }
          await refreshOpenViews();
          showToast(`已恢复 ${deletedList.length} 条标记`);
        },
      });
    }

    async function applyDefaultStyleToAllInConv() {
      if (!currentConvId || annotations.length === 0) {
        showToast('当前会话暂无可切换的标记');
        return;
      }
      const targetStyle = settings.defaultStyle;
      for (const a of annotations) {
        if (a?.id) styleCache[a.id] = targetStyle;
      }
      saveStyleCache(styleCache);
      try {
        const res = await rpc.call('applyStyleAll', { conversationId: currentConvId, style: targetStyle });
        setAnnotationsForConv(currentConvId, res.state.annotations);
      } catch {
        // Fallback for older daemon before restart: update locally & best-effort RPC
        for (const a of annotations) {
          a.style = targetStyle;
          const r = await rpc.call('update', { conversationId: currentConvId, annotationId: a.id, style: targetStyle }).catch(() => null);
          if (r?.state) setAnnotationsForConv(currentConvId, r.state.annotations);
        }
      }
      reanchorAll(false);
      applyHighlights();
      renderOverlaysNow();
      await refreshOpenViews();
      showToast(`已将本会话全部标记切换为「${BRUSH_LABEL[targetStyle]}」`);
    }

    function buildBrushDropdown(currentStyle, { onPickCurrent, onPickDefault } = {}) {
      let menuEl = null;
      const wrap = el('div', { class: 'ag-ann-brush-wrap' });
      const trigger = el('button', {
        type: 'button',
        class: 'ag-ann-brush-trigger',
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
        title: '点击切换当前笔刷或默认笔刷',
      });
      const lbl = el('span', null, BRUSH_LABEL[currentStyle] || '水彩笔');
      trigger.appendChild(lbl);
      trigger.appendChild(svgIcon('caretDown', 11));
      wrap.appendChild(trigger);

      const closeMenu = () => {
        if (menuEl) {
          menuEl.remove();
          menuEl = null;
        }
        trigger.setAttribute('aria-expanded', 'false');
      };

      trigger.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (menuEl) {
          closeMenu();
          return;
        }
        const menu = el('div', { class: 'ag-ann-brush-menu', role: 'menu' });

        if (typeof onPickCurrent === 'function') {
          menu.appendChild(el('div', { class: 'ag-ann-menu-sec' }, '当前标记笔刷'));
          for (const b of BRUSH_STYLES) {
            const row = el('button', {
              type: 'button',
              class: 'ag-ann-menu-row',
              role: 'menuitemradio',
              'data-active': b.id === currentStyle ? '1' : '0',
            });
            row.appendChild(el('span', { class: 'ag-ann-menu-preview', 'data-style': b.id }, b.label));
            if (b.id === currentStyle) row.appendChild(svgIcon('check', 12));
            row.addEventListener('click', (e) => {
              e.stopPropagation();
              closeMenu();
              onPickCurrent(b.id);
            });
            menu.appendChild(row);
          }
          menu.appendChild(el('div', { class: 'ag-ann-menu-sep' }));
        }

        menu.appendChild(el('div', { class: 'ag-ann-menu-sec' }, '切换默认笔刷（后续划词）'));
        for (const b of BRUSH_STYLES) {
          const row = el('button', {
            type: 'button',
            class: 'ag-ann-menu-row',
            role: 'menuitemradio',
            'data-active': b.id === settings.defaultStyle ? '1' : '0',
          });
          row.appendChild(el('span', { class: 'ag-ann-menu-preview', 'data-style': b.id }, b.label));
          if (b.id === settings.defaultStyle) row.appendChild(svgIcon('check', 12));
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            closeMenu();
            updateSettings({ defaultStyle: b.id });
            onPickDefault?.(b.id);
            showToast(`默认笔刷已切换为「${b.label}」`);
          });
          menu.appendChild(row);
        }

        menu.appendChild(el('div', { class: 'ag-ann-menu-sep' }));
        const autoRow = el('button', {
          type: 'button',
          class: 'ag-ann-menu-row',
          role: 'menuitemcheckbox',
          'aria-checked': settings.autoHighlight ? 'true' : 'false',
        });
        autoRow.appendChild(el('span', null, '划过直接高亮'));
        const track = el('span', { class: 'ag-ann-switch-track', 'data-on': settings.autoHighlight ? '1' : '0' });
        track.appendChild(el('span', { class: 'ag-ann-switch-thumb' }));
        autoRow.appendChild(track);
        autoRow.addEventListener('click', (e) => {
          e.stopPropagation();
          closeMenu();
          updateSettings({ autoHighlight: !settings.autoHighlight });
          showToast(settings.autoHighlight ? '已切换为「划过即高亮」模式' : '已切换为「点标高亮」模式（日常划选不误标）');
        });
        menu.appendChild(autoRow);

        wrap.appendChild(menu);
        menuEl = menu;
        trigger.setAttribute('aria-expanded', 'true');
      });

      return { wrap, trigger, closeMenu, setLabel: (st) => (lbl.textContent = BRUSH_LABEL[st] || '水彩笔') };
    }

    function openNewCommentPopover(saved) {
      clearHoverFocus();
      closePopover();
      setPreviewHighlight(saved.range);
      let chosenColor = settings.defaultColor;
      let chosenStyle = settings.defaultStyle;

      const pop = el('div', { class: 'ag-ann-popover ag-ann-glass ag-ann-enter', role: 'dialog', 'aria-label': '添加评论' });
      const head = el('div', { class: 'ag-ann-pop-header' });
      const left = el('div', { class: 'ag-ann-pop-left' });
      const swatches = el('div', { class: 'ag-ann-swatches' });
      const quoteEl = el('div', { class: 'ag-ann-pop-quote', 'data-color': chosenColor }, saved.anchor.exact);

      const swatchBtns = COLORS.map((c) => {
        const b = el('button', {
          type: 'button',
          class: 'ag-ann-swatch',
          'data-color': c.id,
          'data-active': c.id === chosenColor ? '1' : '0',
          title: c.label,
        });
        b.addEventListener('click', () => {
          chosenColor = c.id;
          swatchBtns.forEach((x) => x.setAttribute('data-active', x.getAttribute('data-color') === chosenColor ? '1' : '0'));
          quoteEl.setAttribute('data-color', chosenColor);
        });
        swatches.appendChild(b);
        return b;
      });
      left.appendChild(swatches);

      const brushDd = buildBrushDropdown(chosenStyle, {
        onPickCurrent: (st) => {
          chosenStyle = st;
          brushDd.setLabel(st);
        },
        onPickDefault: (st) => {
          chosenStyle = st;
          brushDd.setLabel(st);
        },
      });
      left.appendChild(brushDd.wrap);
      head.appendChild(left);

      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '关闭' });
      closeBtn.appendChild(svgIcon('close', 14));
      closeBtn.addEventListener('click', closePopover);
      head.appendChild(closeBtn);
      pop.appendChild(head);
      pop.appendChild(quoteEl);

      const form = el('div', { class: 'ag-ann-pop-form' });
      const ta = el('textarea', { class: 'ag-ann-textarea', placeholder: '写下评论或修改意见（可复用官方 Quote 胶囊发给 Agent）…' });
      const foot = el('div', { class: 'ag-ann-form-footer' });
      foot.appendChild(el('span', { class: 'ag-ann-hint' }, '⌘↵ 保存 · ⇧⌘↵ 引用'));

      const btns = el('div', { class: 'ag-ann-form-btns' });
      const saveOnlyBtn = el('button', { type: 'button', class: 'ag-ann-btn' }, '仅保存');
      const saveQuoteBtn = el('button', {
        type: 'button',
        class: 'ag-ann-btn ag-ann-btn-primary',
        title: '保存高亮与评论，并复用官方原生 Quote 胶囊填入输入框',
      });
      saveQuoteBtn.appendChild(svgIcon('send', 12));
      saveQuoteBtn.appendChild(el('span', null, '保存并引用'));

      const submit = async (quoteToComposer) => {
        const body = ta.value.trim();
        pendingSelection = saved;
        closePopover();
        await createFromPending(chosenColor, body, { quoteToComposer, style: chosenStyle });
      };
      saveOnlyBtn.addEventListener('click', () => submit(false));
      saveQuoteBtn.addEventListener('click', () => submit(true));
      ta.addEventListener('keydown', (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
          ev.preventDefault();
          submit(Boolean(ev.shiftKey));
        }
      });

      btns.appendChild(saveOnlyBtn);
      btns.appendChild(saveQuoteBtn);
      foot.appendChild(btns);
      form.appendChild(ta);
      form.appendChild(foot);
      pop.appendChild(form);

      portalEl.appendChild(pop);
      popoverEl = pop;
      pop.addEventListener('click', () => brushDd.closeMenu());
      const pos = clampPosition(saved.rect.left, saved.rect.bottom + 10, pop.offsetWidth || 356, pop.offsetHeight || 226);
      pop.style.left = `${pos.left}px`;
      pop.style.top = `${pos.top}px`;
      try {
        win.getSelection?.()?.removeAllRanges?.();
      } catch {}
      ta.focus();
    }

    function openExistingPopover(ann, anchorRect, opts = {}) {
      clearHoverFocus();
      closeToolbar();
      const wasOpen = Boolean(popoverEl);
      closePopover();
      const targetCid = opts.conversationId || ann.conversationId || currentConvId;
      const targetConvEl = opts.convEl || findPaneForConvId(targetCid)?.convEl || getActivePane()?.convEl || null;
      const popOpts = { conversationId: targetCid, convEl: targetConvEl };
      const liveAnn = getAnnotationsForConv(targetCid).find((a) => a.id === ann.id) || ann;
      const curStyle = effectiveStyle(liveAnn);

      const pop = el('div', {
        class: `ag-ann-popover ag-ann-glass${wasOpen ? '' : ' ag-ann-enter'}`,
        role: 'dialog',
        'aria-label': '标记与评论',
      });
      const head = el('div', { class: 'ag-ann-pop-header' });
      const left = el('div', { class: 'ag-ann-pop-left' });
      const swatches = el('div', { class: 'ag-ann-swatches' });
      for (const c of COLORS) {
        const b = el('button', {
          type: 'button',
          class: 'ag-ann-swatch',
          'data-color': c.id,
          'data-active': liveAnn.color === c.id ? '1' : '0',
          title: `切换颜色：${c.label}`,
        });
        b.addEventListener('click', async () => {
          const res = await rpc.call('update', { conversationId: targetCid, annotationId: liveAnn.id, color: c.id });
          setAnnotationsForConv(targetCid, res.state.annotations);
          reanchorAll(false);
          applyHighlights();
          scheduleOverlays();
          await refreshOpenViews();
          openExistingPopover(res.annotation, anchorRect, popOpts);
        });
        swatches.appendChild(b);
      }
      left.appendChild(swatches);

      // Brush dropdown (▾) right inside the Popover header!
      const brushDd = buildBrushDropdown(curStyle, {
        onPickCurrent: async (st) => {
          setCachedStyle(liveAnn.id, st);
          const res = await rpc.call('update', { conversationId: targetCid, annotationId: liveAnn.id, style: st });
          setAnnotationsForConv(targetCid, res.state.annotations);
          reanchorAll(false);
          applyHighlights();
          renderOverlaysNow();
          await refreshOpenViews();
          openExistingPopover(res.annotation, anchorRect, popOpts);
        },
        onPickDefault: () => {
          openExistingPopover(liveAnn, anchorRect, popOpts);
        },
      });
      left.appendChild(brushDd.wrap);
      head.appendChild(left);

      const acts = el('div', { class: 'ag-ann-pop-actions' });
      const resolveBtn = el('button', {
        type: 'button',
        class: 'ag-ann-icon-btn',
        'data-active': liveAnn.resolved ? '1' : '0',
        title: liveAnn.resolved ? '重新打开' : '标为已解决',
      });
      resolveBtn.appendChild(svgIcon('check', 14));
      resolveBtn.addEventListener('click', async () => {
        const res = await rpc.call('update', {
          conversationId: targetCid,
          annotationId: liveAnn.id,
          resolved: !liveAnn.resolved,
        });
        setAnnotationsForConv(targetCid, res.state.annotations);
        renderMarginBadges();
        await refreshOpenViews();
        openExistingPopover(res.annotation, anchorRect, popOpts);
      });
      acts.appendChild(resolveBtn);

      const sendBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '复用官方 Quote 胶囊发给 Agent' });
      sendBtn.appendChild(svgIcon('send', 13));
      sendBtn.addEventListener('click', () => {
        sendSingleToAgent(liveAnn, { convEl: targetConvEl });
        closePopover();
      });
      acts.appendChild(sendBtn);

      const cpBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '复制原文' });
      cpBtn.appendChild(svgIcon('copy', 13));
      cpBtn.addEventListener('click', () => {
        copyToClipboard(liveAnn.anchor?.exact || '').then(() => showToast('已复制高亮原文'));
      });
      acts.appendChild(cpBtn);

      const delBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', 'data-danger': '1', title: '删除此标记（支持撤销）' });
      delBtn.appendChild(svgIcon('trash', 13));
      delBtn.addEventListener('click', () => deleteWithUndo(liveAnn, targetCid));
      acts.appendChild(delBtn);

      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '关闭' });
      closeBtn.appendChild(svgIcon('close', 14));
      closeBtn.addEventListener('click', closePopover);
      acts.appendChild(closeBtn);

      head.appendChild(acts);
      pop.appendChild(head);
      pop.appendChild(el('div', { class: 'ag-ann-pop-quote', 'data-color': liveAnn.color }, liveAnn.anchor.exact));

      if (liveAnn.comments && liveAnn.comments.length > 0) {
        const listEl = el('div', { class: 'ag-ann-comments-list' });
        for (const cmt of liveAnn.comments) {
          const item = el('div', { class: 'ag-ann-comment-item' });
          const meta = el('div', { class: 'ag-ann-comment-meta' });
          const who = cmt.author === 'agent' ? 'Agent · ' : '';
          meta.appendChild(el('span', null, `${who}${fmtTime(cmt.createdAt)}`));
          const ops = el('div', { class: 'ag-ann-comment-ops' });
          const bodyEl = el('div', null, cmt.body);
          if (cmt.author !== 'agent') {
            const editCmt = el('button', { type: 'button', class: 'ag-ann-link-btn' }, '编辑');
            editCmt.addEventListener('click', () => {
              bodyEl.textContent = '';
              const editTa = el('textarea', { class: 'ag-ann-textarea' });
              editTa.value = cmt.body;
              editTa.style.minHeight = '48px';
              const saveRow = el('div', { class: 'ag-ann-form-footer' });
              saveRow.style.marginTop = '6px';
              const cancelBtn = el('button', { type: 'button', class: 'ag-ann-btn' }, '取消');
              cancelBtn.addEventListener('click', () => openExistingPopover(liveAnn, anchorRect, popOpts));
              const okBtn = el('button', { type: 'button', class: 'ag-ann-btn ag-ann-btn-primary' }, '保存');
              const commitEdit = async () => {
                const nextBody = editTa.value.trim();
                if (!nextBody) return;
                const res = await rpc.call('updateComment', {
                  conversationId: targetCid,
                  annotationId: liveAnn.id,
                  commentId: cmt.id,
                  body: nextBody,
                });
                setAnnotationsForConv(targetCid, res.state.annotations);
                await refreshOpenViews();
                openExistingPopover(res.annotation, anchorRect, popOpts);
              };
              okBtn.addEventListener('click', commitEdit);
              editTa.addEventListener('keydown', (ev) => {
                if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
                  ev.preventDefault();
                  commitEdit();
                }
              });
              saveRow.appendChild(cancelBtn);
              saveRow.appendChild(okBtn);
              bodyEl.appendChild(editTa);
              bodyEl.appendChild(saveRow);
              editTa.focus();
            });
            ops.appendChild(editCmt);
          }
          const delCmt = el('button', { type: 'button', class: 'ag-ann-link-btn', 'data-danger': '1' }, '删除');
          delCmt.addEventListener('click', async () => {
            const res = await rpc.call('deleteComment', {
              conversationId: targetCid,
              annotationId: liveAnn.id,
              commentId: cmt.id,
            });
            setAnnotationsForConv(targetCid, res.state.annotations);
            renderMarginBadges();
            await refreshOpenViews();
            openExistingPopover(res.annotation, anchorRect, popOpts);
          });
          ops.appendChild(delCmt);
          meta.appendChild(ops);
          item.appendChild(meta);
          item.appendChild(bodyEl);
          listEl.appendChild(item);
        }
        pop.appendChild(listEl);
      }

      const form = el('div', { class: 'ag-ann-pop-form' });
      const ta = el('textarea', {
        class: 'ag-ann-textarea',
        placeholder: liveAnn.comments?.length ? '补充一条评论…' : '给这条高亮加上评论…',
      });
      const foot = el('div', { class: 'ag-ann-form-footer' });
      foot.appendChild(el('span', { class: 'ag-ann-hint' }, '⌘↵ 添加'));
      const addBtn = el('button', { type: 'button', class: 'ag-ann-btn ag-ann-btn-primary' }, '添加评论');

      const submitReply = async () => {
        const body = ta.value.trim();
        if (!body) return;
        const res = await rpc.call('addComment', {
          conversationId: targetCid,
          annotationId: liveAnn.id,
          body,
        });
        setAnnotationsForConv(targetCid, res.state.annotations);
        renderMarginBadges();
        await refreshOpenViews();
        openExistingPopover(res.annotation, anchorRect, popOpts);
      };
      addBtn.addEventListener('click', submitReply);
      ta.addEventListener('keydown', (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
          ev.preventDefault();
          submitReply();
        }
      });

      foot.appendChild(addBtn);
      form.appendChild(ta);
      form.appendChild(foot);
      pop.appendChild(form);

      portalEl.appendChild(pop);
      popoverEl = pop;
      pop.addEventListener('click', () => brushDd.closeMenu());
      const rect = anchorRect || { left: win.innerWidth / 2 - 175, bottom: 140 };
      const pos = clampPosition(rect.left, rect.bottom + 10, pop.offsetWidth || 356, pop.offsetHeight || 280);
      pop.style.left = `${pos.left}px`;
      pop.style.top = `${pos.top}px`;
      if (opts.focusInput) ta.focus();
    }

    function buildQuoteItem(ann, extraConvTitle = '') {
      const label = COLOR_LABEL[ann.color] || '重点';
      const isCode = ann.anchor?.contextType === 'code';
      const rawExact = String(ann.anchor?.exact || '').trim();
      const quote = isCode ? `\`\`\`${ann.anchor.codeLang || ''}\n${rawExact}\n\`\`\`` : rawExact;
      const userComments = (ann.comments || [])
        .map((c) => (c.author === 'agent' ? `（Agent）${c.body}` : c.body))
        .filter(Boolean);
      return {
        rawQuote: rawExact,
        quote,
        isCode,
        tag: extraConvTitle ? `${label} · ${extraConvTitle}` : label,
        fromConvTitle: extraConvTitle || '',
        comment: userComments.join('；'),
      };
    }

    function sendSingleToAgent(ann, opts = {}) {
      const item = buildQuoteItem(ann, opts.fromConvTitle || '');
      const fallbackLines = [
        item.isCode
          ? `针对标记 **[${item.tag}]** 的代码片段：\n${item.quote}`
          : `针对标记 **[${item.tag}]** 的原文：「${item.quote.replace(/\n+/g, ' ')}」`,
      ];
      if (ann.comments?.length) {
        for (const c of ann.comments) fallbackLines.push(`- 评论：${c.body}`);
      }
      const fallbackText = fallbackLines.join('\n');
      suppressNativeQuoteObserverUntil = Date.now() + 650;
      const targetConvEl = opts.convEl || getActivePane()?.convEl || null;
      const res = insertQuoteItemsIntoComposer([item], fallbackText, targetConvEl);
      if (res.ok) {
        if (res.mode === 'native-quote') {
          showToast(opts.savedToo ? '已保存并插入官方 Quote 胶囊' : '已复用官方 Quote 胶囊填入输入框');
        } else {
          showToast(opts.savedToo ? '已保存并填入输入框' : '已填入输入框，确认后按 Enter 发送');
        }
      } else {
        copyToClipboard(fallbackText).then(() => showToast('未找到输入框，已复制到剪贴板'));
      }
    }

    async function sendVisibleListToAgent(list) {
      if (!list || list.length === 0) {
        showToast('当前筛选下没有可发送的标记');
        return;
      }
      const items = list.map((a) =>
        buildQuoteItem(a, a.conversationId && a.conversationId !== currentConvId ? a.conversationTitle || '' : '')
      );
      const fallbackLines = ['请结合以下我整理的对话标记与评论，逐条回应或调整：', ''];
      items.forEach((it, idx) => {
        fallbackLines.push(
          it.isCode
            ? `${idx + 1}. **[${it.tag}]** 代码片段：\n${it.quote}`
            : `${idx + 1}. **[${it.tag}]** 原文：「${it.quote.replace(/\n+/g, ' ')}」`
        );
        if (it.comment) fallbackLines.push(`   - 评论：${it.comment}`);
      });
      const fallbackText = fallbackLines.join('\n');
      suppressNativeQuoteObserverUntil = Date.now() + 650;
      const res = insertQuoteItemsIntoComposer(items, fallbackText, getActivePane()?.convEl || null);
      if (res.ok) {
        showToast(
          res.mode === 'native-quote'
            ? `已插入 ${items.length} 条官方 Quote 胶囊与评论`
            : '已打包填入输入框，可微调后发送'
        );
      } else {
        await copyToClipboard(fallbackText);
        showToast('已复制到剪贴板');
      }
    }

    async function copyScopedMarkdown(scopeParams) {
      let text = '';
      try {
        const res = await rpc.call('exportScopedMarkdown', scopeParams);
        text = res?.markdown || '';
      } catch {
        if (scopeParams.conversationId) {
          const res = await rpc.call('exportMarkdown', {
            conversationId: scopeParams.conversationId,
            onlyUnresolved: scopeParams.onlyUnresolved,
            onlyWithComments: scopeParams.kind === 'comments',
            forAgent: false,
          });
          text = res?.markdown || '';
        }
      }
      if (!text) {
        showToast('当前筛选下没有可导出的标记');
        return;
      }
      await copyToClipboard(text);
      showToast('已复制 Obsidian 格式 Markdown');
    }

    function jumpToRange(range) {
      if (!range) return false;
      const targetEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (targetEl?.scrollIntoView) {
        const reduced = Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
        targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
      flashHighlight(range);
      return true;
    }

    function jumpToAnnotation(ann, opts = {}) {
      const targetCid = opts.conversationId || ann.conversationId || '';
      const findEntry = () =>
        allResolvedEntries.find((x) => x.annotation.id === ann.id && (!targetCid || x.conversationId === targetCid)) ||
        allResolvedEntries.find((x) => x.annotation.id === ann.id);
      let entry = findEntry();
      if (!entry) {
        reanchorAll(true);
        entry = findEntry();
      }
      if (!entry?.range) {
        showToast('该原文当前不在页面视口中（可能已被折叠）');
        return;
      }
      const pane = visiblePanes.find((p) => p.convEl === entry.convEl);
      if (pane) activatePane(pane);
      jumpToRange(entry.range);
      if (opts.noPopover) return;
      setTimeout(() => {
        try {
          const r = entry.range.getBoundingClientRect();
          openExistingPopover(entry.annotation, r, {
            ...opts,
            conversationId: entry.conversationId,
            convEl: entry.convEl,
          });
        } catch {}
      }, 240);
    }

    function navigateToConversation(targetConvId, ann) {
      if (!targetConvId) return;
      const mountedPane = findPaneForConvId(targetConvId);
      if (mountedPane) {
        activatePane(mountedPane);
        closeWideHub();
        if (ann) jumpToAnnotation({ ...ann, conversationId: targetConvId });
        return;
      }
      if (ann) {
        pendingJump = { conversationId: targetConvId, annotation: ann, expiresAt: Date.now() + 7000 };
      }
      const escaped = String(targetConvId).replace(/"/g, '\\"');
      const row =
        doc.querySelector(`[data-testid="conversation-row-sidebar"][data-cascade-id="${escaped}"]`) ||
        doc.querySelector(`aside [data-cascade-id="${escaped}"]`);
      if (row && typeof row.click === 'function') {
        closeWideHub();
        row.click();
        setTimeout(() => syncConversation(false), 180);
        return;
      }
      if (/\/c\/[^/?#]+/.test(String(win.location?.pathname || '')) && typeof win.history?.pushState === 'function') {
        try {
          closeWideHub();
          const nextPath = `/c/${encodeURIComponent(targetConvId)}`;
          win.history.pushState({ agAnnJump: 1 }, '', nextPath);
          win.dispatchEvent(new PopStateEvent('popstate'));
          setTimeout(() => syncConversation(false), 200);
          return;
        } catch {}
      }
      pendingJump = null;
      const title = ann?.conversationTitle || `会话 ${targetConvId.slice(0, 8)}`;
      showToast(`请从左侧栏打开「${title}」，打开后将自动恢复高亮`);
    }

    function getEffectiveQueryParams() {
      const kind = activeKind === 'unresolved' ? 'all' : activeKind;
      const onlyUnresolved = activeKind === 'unresolved';
      if (activeScope === 'conv') {
        return {
          projectId: '',
          conversationId: currentConvId,
          kind,
          color: activeColorFilter,
          query: searchQuery,
          onlyUnresolved,
        };
      }
      if (activeScope === 'project') {
        return {
          projectId: selectedProjectId || currentProjectId || '__unassigned__',
          conversationId: selectedConversationId || '',
          kind,
          color: activeColorFilter,
          query: searchQuery,
          onlyUnresolved,
        };
      }
      return {
        projectId: selectedProjectId || '',
        conversationId: selectedConversationId || '',
        kind,
        color: activeColorFilter,
        query: searchQuery,
        onlyUnresolved,
      };
    }

    async function loadScopedData() {
      try {
        projectsTree = await rpc.call('listProjects', {});
      } catch {
        projectsTree = { projects: [], totals: { annotationCount: 0, commentCount: 0, unresolvedCount: 0, conversationCount: 0 } };
      }
      const qp = getEffectiveQueryParams();
      try {
        const res = await rpc.call('query', { ...qp, limit: 300 });
        scopedHits = res?.hits || [];
      } catch {
        try {
          const res = await rpc.call('search', {
            query: qp.query,
            color: qp.color,
            onlyUnresolved: qp.onlyUnresolved,
            limit: 100,
          });
          scopedHits = res?.hits || [];
        } catch {
          scopedHits = [];
        }
      }
    }

    function getFilteredLocalAnnotations() {
      const q = searchQuery.trim().toLowerCase();
      return annotations.filter((a) => {
        if (activeColorFilter && a.color !== activeColorFilter) return false;
        const cmtLen = a.comments?.length || 0;
        if (activeKind === 'comments' && cmtLen === 0) return false;
        if (activeKind === 'highlights' && cmtLen > 0) return false;
        if (activeKind === 'unresolved' && a.resolved) return false;
        if (q) {
          const exactHit = String(a.anchor?.exact || '').toLowerCase().includes(q);
          const cmtHit = (a.comments || []).some((c) => String(c.body || '').toLowerCase().includes(q));
          if (!exactHit && !cmtHit) return false;
        }
        return true;
      });
    }

    function buildAnnotationCard(ann, { isCrossConv = false } = {}) {
      const card = el('div', {
        class: 'ag-ann-card',
        'data-color': ann.color,
        'data-resolved': ann.resolved ? '1' : '0',
      });
      const isCode = ann.anchor?.contextType === 'code';
      const targetCid = ann.conversationId || currentConvId;
      const isLocal = targetCid === currentConvId;

      const quote = el(
        'div',
        {
          class: 'ag-ann-card-quote',
          'data-code': isCode ? '1' : '0',
          title: isLocal ? '点击定位到原文' : '点击尝试跳去原会话',
        },
        ann.anchor.exact
      );
      quote.addEventListener('click', () => {
        if (isLocal) {
          if (hubOpen) closeWideHub();
          jumpToAnnotation(ann);
        } else {
          navigateToConversation(targetCid, ann);
        }
      });
      card.appendChild(quote);

      if (ann.comments?.length) {
        const cmts = el('div', { class: 'ag-ann-card-comments' });
        for (const c of ann.comments) {
          const tag = c.author === 'agent' ? 'Agent：' : '';
          cmts.appendChild(el('div', { class: 'ag-ann-card-cmt' }, `${tag}${c.body}`));
        }
        card.appendChild(cmts);
      }

      const foot = el('div', { class: 'ag-ann-card-foot' });
      const codeTag = isCode ? ` · ${ann.anchor.codeLang || 'code'}` : '';
      const styleTag = BRUSH_LABEL[effectiveStyle(ann)] || '';
      const metaParts = [COLOR_LABEL[ann.color] || '重点'];
      if (styleTag) metaParts.push(styleTag);
      if (codeTag) metaParts[0] += codeTag;
      if (ann.resolved) metaParts.push('已解决');
      if (isCrossConv && ann.projectName) metaParts.push(ann.projectName);
      metaParts.push(fmtTime(ann.createdAt));
      foot.appendChild(el('span', null, metaParts.join(' · ')));

      const acts = el('div', { class: 'ag-ann-card-acts' });
      if (isLocal) {
        const jmp = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '定位到原文' });
        jmp.appendChild(svgIcon('jump', 14));
        jmp.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (hubOpen) closeWideHub();
          jumpToAnnotation(ann);
        });
        acts.appendChild(jmp);

        const cmtQuick = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '查看或添加评论' });
        cmtQuick.appendChild(svgIcon('comment', 13));
        cmtQuick.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (hubOpen) closeWideHub();
          jumpToAnnotation(ann, { focusInput: true });
        });
        acts.appendChild(cmtQuick);
      } else {
        const navBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '尝试跳去原会话' });
        navBtn.appendChild(svgIcon('external', 13));
        navBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          navigateToConversation(targetCid, ann);
        });
        acts.appendChild(navBtn);
      }

      const snd = el('button', {
        type: 'button',
        class: 'ag-ann-icon-btn',
        title: isLocal ? '复用官方 Quote 胶囊发给 Agent' : '以官方 Quote 胶囊引用到当前输入框',
      });
      snd.appendChild(svgIcon('send', 13));
      snd.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (hubOpen) closeWideHub();
        sendSingleToAgent(ann, { fromConvTitle: !isLocal ? ann.conversationTitle || targetCid.slice(0, 8) : '' });
      });
      acts.appendChild(snd);

      const resBtn = el('button', {
        type: 'button',
        class: 'ag-ann-icon-btn',
        'data-active': ann.resolved ? '1' : '0',
        title: ann.resolved ? '重新打开' : '标为已解决',
      });
      resBtn.appendChild(svgIcon('check', 14));
      resBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (resBtn.disabled) return;
        resBtn.disabled = true;
        try {
          const res = await rpc.call('update', {
            conversationId: targetCid,
            annotationId: ann.id,
            resolved: !ann.resolved,
          });
          if (isConvMounted(targetCid)) {
            setAnnotationsForConv(targetCid, res.state.annotations);
            renderMarginBadges();
          }
          await refreshOpenViews();
        } finally {
          resBtn.disabled = false;
        }
      });
      acts.appendChild(resBtn);

      const del = el('button', { type: 'button', class: 'ag-ann-icon-btn', 'data-danger': '1', title: '删除（支持撤销）' });
      del.appendChild(svgIcon('trash', 13));
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        deleteWithUndo(ann, targetCid);
      });
      acts.appendChild(del);

      foot.appendChild(acts);
      card.appendChild(foot);
      return card;
    }

    function renderGroupedCards(container, list, { groupByConv = false, onToggleGroup } = {}) {
      if (!groupByConv) {
        for (const ann of list) container.appendChild(buildAnnotationCard(ann, { isCrossConv: false }));
        return;
      }
      const groups = new Map();
      for (const ann of list) {
        const cid = ann.conversationId || currentConvId;
        if (!groups.has(cid)) {
          groups.set(cid, {
            conversationId: cid,
            conversationTitle: ann.conversationTitle || `会话 ${cid.slice(0, 8)}`,
            projectName: ann.projectName || '未归属项目',
            items: [],
          });
        }
        groups.get(cid).items.push(ann);
      }

      for (const grp of groups.values()) {
        const collapsed = collapsedGroups.has(grp.conversationId);
        const head = el('div', { class: 'ag-ann-group-head', role: 'button', tabindex: '0' });
        head.appendChild(
          el('span', { class: 'ag-ann-group-title', title: `${grp.projectName} / ${grp.conversationTitle}` }, `${collapsed ? '▸' : '▾'} ${grp.conversationTitle}`)
        );
        const isCur = grp.conversationId === currentConvId;
        head.appendChild(el('span', { class: 'ag-ann-group-meta' }, `${isCur ? '当前 · ' : ''}${grp.items.length} 条`));
        head.addEventListener('click', () => {
          if (collapsedGroups.has(grp.conversationId)) collapsedGroups.delete(grp.conversationId);
          else collapsedGroups.add(grp.conversationId);
          onToggleGroup?.();
        });
        container.appendChild(head);
        if (!collapsed) {
          for (const ann of grp.items) {
            container.appendChild(buildAnnotationCard(ann, { isCrossConv: grp.conversationId !== currentConvId }));
          }
        }
      }
    }

    // ==================== PERSISTENT ZERO-JITTER DRAWER ====================
    function positionDrawerTop() {
      if (!drawerEl) return;
      let topPx = 48;
      try {
        const tb = doc.querySelector('[data-testid="title-menu-bar"], header.agy-titlebar, [data-testid*="titlebar"], [data-testid*="header-bar"]');
        if (tb) {
          const r = tb.getBoundingClientRect();
          if (r.top <= 4 && r.height > 10 && r.bottom > 10 && r.bottom < 100) {
            topPx = Math.max(48, Math.ceil(r.bottom) + 6);
          }
        }
      } catch {}
      drawerEl.style.top = `${topPx}px`;
    }

    async function refreshDrawerScopedAsync() {
      const seq = ++scopedReqSeq;
      await loadScopedData();
      if (seq === scopedReqSeq && drawerOpen) {
        updateDrawer();
      }
    }

    function ensureDrawerShell() {
      if (drawerEl && drawerSlots) return;
      const drawer = el('aside', { class: 'ag-ann-drawer ag-ann-glass ag-ann-enter', role: 'complementary', 'aria-label': '对话标记抽屉' });
      drawer.addEventListener('animationend', () => drawer.classList.remove('ag-ann-enter'), { once: true });
      // Isolate pointer/mouse down from host window drag/focus listeners while preserving native input/select behavior
      drawer.addEventListener('mousedown', (ev) => ev.stopPropagation());
      drawer.addEventListener('pointerdown', (ev) => ev.stopPropagation());

      const head = el('div', { class: 'ag-ann-drawer-head' });
      const titleWrap = el('div', { class: 'ag-ann-drawer-title' });
      const backBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '返回标记列表' });
      backBtn.appendChild(svgIcon('back', 15));
      backBtn.style.display = 'none';
      backBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        drawerSettingsOpen = false;
        updateDrawer();
      });
      const titleIconSlot = el('span', null);
      titleIconSlot.style.display = 'inline-flex';
      titleIconSlot.appendChild(svgIcon('bookmark', 15));
      const titleText = el('span', null, '对话标记');
      titleWrap.append(backBtn, titleIconSlot, titleText);

      const headActs = el('div', { class: 'ag-ann-drawer-head-acts' });
      const settingsBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '设置（默认笔刷 / 划过高亮 / 默认颜色）' });
      settingsBtn.appendChild(svgIcon('settings', 15));
      settingsBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        drawerSettingsOpen = !drawerSettingsOpen;
        updateDrawer();
      });
      headActs.appendChild(settingsBtn);

      const expandBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '展开宽屏总览（Alt+Shift+O）' });
      expandBtn.appendChild(svgIcon('expand', 15));
      expandBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openWideHub();
      });
      headActs.appendChild(expandBtn);

      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '关闭 (Esc)' });
      closeBtn.appendChild(svgIcon('close', 15));
      closeBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggleDrawer(false);
      });
      headActs.appendChild(closeBtn);
      head.append(titleWrap, headActs);

      // List View Container (persistent controls — NEVER detach buttons mid-click!)
      const listView = el('div', null);
      listView.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0;';

      const scopeBar = el('div', { class: 'ag-ann-scope-bar', role: 'tablist', 'aria-label': '查看范围' });
      const scopeBtns = {};
      for (const sd of [
        { id: 'conv', label: '当前会话' },
        { id: 'project', label: '当前项目' },
        { id: 'all', label: '全部项目' },
      ]) {
        const sb = el('button', { type: 'button', class: 'ag-ann-scope-btn' }, sd.label);
        sb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeScope = sd.id;
          selectedConversationId = '';
          selectedProjectId = sd.id === 'project' ? currentProjectId || '__unassigned__' : '';
          updateDrawer(); // Immediate synchronous highlight!
          if (activeScope !== 'conv') refreshDrawerScopedAsync();
        });
        scopeBtns[sd.id] = sb;
        scopeBar.appendChild(sb);
      }

      const selectRow = el('div', { class: 'ag-ann-select-row' });

      // Persistent Subbar (penPill + clearResolved button stay mounted forever!)
      const subbar = el('div', { class: 'ag-ann-drawer-subbar' });
      const penPill = el('button', {
        type: 'button',
        class: 'ag-ann-pen-pill',
        title: '点击打开设置调整默认笔刷与划词模式',
      });
      const penDot = el('span', { class: 'ag-ann-margin-dot', 'data-color': settings.defaultColor });
      const penLabel = el('span', null, '');
      penPill.append(penDot, penLabel);
      penPill.addEventListener('click', (ev) => {
        ev.stopPropagation();
        drawerSettingsOpen = true;
        updateDrawer();
      });

      const subRight = el('div', { class: 'ag-ann-subbar-right' });
      const clearBtn = el(
        'button',
        { type: 'button', class: 'ag-ann-clear-btn', title: '批量删除本会话已解决标记（支持撤销）' },
        ''
      );
      clearBtn.style.display = 'none';
      clearBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clearResolvedWithUndo();
      });
      subRight.appendChild(clearBtn);
      subbar.append(penPill, subRight);

      const tabs = el('div', { class: 'ag-ann-tabs', role: 'tablist' });
      const kindBtns = {};
      for (const td of [
        { id: 'all', label: '全部' },
        { id: 'comments', label: '有评论' },
        { id: 'highlights', label: '仅高亮' },
        { id: 'unresolved', label: '待处理' },
      ]) {
        const tb = el('button', { type: 'button', class: 'ag-ann-tab', role: 'tab' }, td.label);
        tb.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeKind = td.id;
          updateDrawer(); // Immediate synchronous feedback!
          if (activeScope !== 'conv') refreshDrawerScopedAsync();
        });
        kindBtns[td.id] = tb;
        tabs.appendChild(tb);
      }

      const filterRow = el('div', { class: 'ag-ann-filter-row' });
      const colorChips = {};
      const allChip = el('button', { type: 'button', class: 'ag-ann-chip' }, '全部');
      allChip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        activeColorFilter = '';
        updateDrawer();
        if (activeScope !== 'conv') refreshDrawerScopedAsync();
      });
      colorChips[''] = allChip;
      filterRow.appendChild(allChip);
      for (const c of COLORS) {
        const chip = el('button', { type: 'button', class: 'ag-ann-chip' });
        chip.appendChild(el('span', { class: 'ag-ann-margin-dot', 'data-color': c.id }));
        chip.appendChild(el('span', null, c.label));
        chip.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeColorFilter = activeColorFilter === c.id ? '' : c.id;
          updateDrawer();
          if (activeScope !== 'conv') refreshDrawerScopedAsync();
        });
        colorChips[c.id] = chip;
        filterRow.appendChild(chip);
      }

      const search = el('input', { type: 'search', class: 'ag-ann-search', placeholder: '筛选本会话高亮或评论…' });
      search.addEventListener('input', (ev) => {
        searchQuery = ev.target.value;
        updateDrawer();
        if (activeScope !== 'conv') refreshDrawerScopedAsync();
      });

      const body = el('div', { class: 'ag-ann-drawer-body' });

      // Persistent Footer buttons (NEVER wipe textContent on update!)
      const footer = el('div', { class: 'ag-ann-drawer-foot' });
      const batchBtn = el('button', {
        type: 'button',
        class: 'ag-ann-btn ag-ann-btn-primary',
        title: '复用官方原生 Quote 胶囊将所选标记与评论填入输入框',
      });
      const batchLabel = el('span', null, '引用给 Agent (0)');
      batchBtn.append(svgIcon('send', 13), batchLabel);
      batchBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (batchBtn.disabled) return;
        const list = activeScope === 'conv' ? getFilteredLocalAnnotations() : scopedHits;
        sendVisibleListToAgent(list);
      });

      const expBtn = el('button', { type: 'button', class: 'ag-ann-btn' });
      const expLabel = el('span', null, '复制 MD');
      expBtn.append(svgIcon('copy', 13), expLabel);
      expBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (expBtn.disabled) return;
        copyScopedMarkdown(getEffectiveQueryParams());
      });
      footer.append(batchBtn, expBtn);

      listView.append(scopeBar, selectRow, subbar, tabs, filterRow, search, body, footer);

      // Persistent Settings Panel (mounted ONCE, never wiped on button click!)
      const settingsView = el('div', { class: 'ag-ann-settings' });
      settingsView.style.display = 'none';

      const g1 = el('div', { class: 'ag-ann-set-group' });
      g1.appendChild(el('div', { class: 'ag-ann-set-label' }, '划词触发模式'));
      g1.appendChild(
        el(
          'div',
          { class: 'ag-ann-set-desc' },
          '「点标高亮」（默认）在划选或双击文字时仅浮现右上角迷你标记钮，点一下即可高亮，日常复制与引用零干扰；「划过即高亮」则拖选松手直接高亮。'
        )
      );
      const seg = el('div', { class: 'ag-ann-seg2' });
      const manBtn = el('button', { type: 'button' }, '点标高亮');
      const autoBtn = el('button', { type: 'button' }, '划过即高亮');
      manBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        updateSettings({ autoHighlight: false });
      });
      autoBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        updateSettings({ autoHighlight: true });
      });
      seg.append(manBtn, autoBtn);
      g1.appendChild(seg);

      const g2 = el('div', { class: 'ag-ann-set-group' });
      g2.appendChild(el('div', { class: 'ag-ann-set-label' }, '默认高亮颜色'));
      const cGrid = el('div', { class: 'ag-ann-color-grid' });
      const setColorOpts = {};
      for (const c of COLORS) {
        const opt = el('button', { type: 'button', class: 'ag-ann-color-opt' });
        opt.appendChild(el('span', { class: 'ag-ann-swatch', 'data-color': c.id }));
        opt.appendChild(el('span', null, c.label));
        opt.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ defaultColor: c.id });
        });
        setColorOpts[c.id] = opt;
        cGrid.appendChild(opt);
      }
      g2.appendChild(cGrid);

      const g3 = el('div', { class: 'ag-ann-set-group' });
      g3.appendChild(el('div', { class: 'ag-ann-set-label' }, '默认笔刷样式'));
      const bGrid = el('div', { class: 'ag-ann-brush-grid' });
      const setBrushCards = {};
      for (const b of BRUSH_STYLES) {
        const card = el('button', { type: 'button', class: 'ag-ann-brush-card' });
        card.appendChild(el('span', { class: 'ag-ann-brush-card-name' }, b.label));
        card.appendChild(el('span', { class: 'ag-ann-brush-sample', 'data-style': b.id }, '示例文字'));
        card.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ defaultStyle: b.id });
        });
        setBrushCards[b.id] = card;
        bGrid.appendChild(card);
      }
      g3.appendChild(bGrid);

      const applyAllBtn = el('button', { type: 'button', class: 'ag-ann-btn', style: 'width:100%;height:36px;margin-top:2px;' }, '');
      applyAllBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (applyAllBtn.disabled) return;
        applyDefaultStyleToAllInConv();
      });
      g3.appendChild(applyAllBtn);

      // Entire row is a single accessible switch button — effortless full-row hit target!
      const g4 = el('div', { class: 'ag-ann-set-group' });
      const quoteSyncRow = el('button', {
        type: 'button',
        class: 'ag-ann-set-row ag-ann-switch',
        role: 'switch',
        'aria-checked': 'false',
      });
      const qLeft = el('div', null);
      qLeft.appendChild(el('div', { class: 'ag-ann-set-label' }, '原生 Quote ⌘L 留痕高亮'));
      qLeft.appendChild(el('div', { class: 'ag-ann-set-desc' }, '开启后点击官方 Quote 按钮自动在原文留痕；默认关闭以保持整洁'));
      const quoteTrack = el('span', { class: 'ag-ann-switch-track', 'data-on': '0' });
      quoteTrack.appendChild(el('span', { class: 'ag-ann-switch-thumb' }));
      quoteSyncRow.append(qLeft, quoteTrack);
      quoteSyncRow.addEventListener('click', (ev) => {
        ev.stopPropagation();
        updateSettings({ syncNativeQuote: !settings.syncNativeQuote });
      });
      g4.appendChild(quoteSyncRow);

      // 5. Version & npm Auto-Update Controls
      const g5 = el('div', { class: 'ag-ann-set-group' });
      const updCard = el('div', { class: 'ag-ann-upd-card' });
      const updHead = el('div', { class: 'ag-ann-upd-head' });
      updHead.appendChild(el('span', { class: 'ag-ann-set-label' }, '插件版本与自动更新'));
      const updVerBadge = el('span', { class: 'ag-ann-upd-ver' }, `v${BOOT.version || '1.9.0'}`);
      updHead.appendChild(updVerBadge);
      const updDesc = el('div', { class: 'ag-ann-set-desc' }, '数据与设置独立持久化在用户数据目录，升级或重装均不丢失。');
      const updSeg = el('div', { class: 'ag-ann-seg3' });
      const updModeBtns = {};
      for (const um of [
        { id: 'off', label: '关闭' },
        { id: 'notify', label: '提醒更新' },
        { id: 'auto', label: '自动更新' },
      ]) {
        const b = el('button', { type: 'button' }, um.label);
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          updateSettings({ updateMode: um.id });
        });
        updModeBtns[um.id] = b;
        updSeg.appendChild(b);
      }
      const updActionBtn = el('button', { type: 'button', class: 'ag-ann-btn', style: 'width:100%;height:34px;' }, '检查更新');
      updActionBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (updateBusy) return;
        updateBusy = true;
        updateSettingsInsideDrawer();
        try {
          if (updateStatus.updateAvailable) {
            const res = await rpc.call('applyUpdate', {});
            if (res?.updated) {
              updateStatus = { ...updateStatus, updateAvailable: false, status: 'up-to-date', latestVersion: res.toVersion, message: `已更新至 v${res.toVersion}，即将自动重载` };
              showToast(`已安全更新至 v${res.toVersion}，Antigravity 将自动重载`);
            } else {
              updateStatus = { ...updateStatus, message: res?.message || res?.error || '暂无需更新' };
              showToast(updateStatus.message);
            }
          } else {
            const res = await rpc.call('checkUpdate', { force: true });
            if (res && typeof res === 'object') {
              updateStatus = { ...updateStatus, ...res };
              showToast(res.updateAvailable ? `发现新版本 v${res.latestVersion}` : res.message || `已是最新版本 (v${res.currentVersion || BOOT.version})`);
            }
          }
        } catch (err) {
          showToast(`更新操作失败：${err?.message || err}`);
        } finally {
          updateBusy = false;
          if (drawerOpen && drawerSettingsOpen) updateSettingsInsideDrawer();
        }
      });
      updCard.append(updHead, updDesc, updSeg, updActionBtn);
      g5.appendChild(updCard);

      settingsView.append(g1, g2, g3, g4, g5);

      drawer.append(head, listView, settingsView);
      portalEl.appendChild(drawer);
      drawerEl = drawer;
      positionDrawerTop();
      drawerSlots = {
        backBtn,
        titleIconSlot,
        titleText,
        settingsBtn,
        listView,
        settingsView,
        scopeBtns,
        selectRow,
        penDot,
        penLabel,
        clearBtn,
        kindBtns,
        colorChips,
        search,
        body,
        batchBtn,
        batchLabel,
        expBtn,
        expLabel,
        setControls: {
          autoBtn,
          manBtn,
          setColorOpts,
          setBrushCards,
          applyAllBtn,
          quoteSyncRow,
          quoteTrack,
          updVerBadge,
          updDesc,
          updModeBtns,
          updActionBtn,
        },
      };
    }

    function updateSettingsInsideDrawer() {
      const sc = drawerSlots?.setControls;
      if (!sc) return;
      sc.autoBtn.setAttribute('data-active', settings.autoHighlight ? '1' : '0');
      sc.manBtn.setAttribute('data-active', !settings.autoHighlight ? '1' : '0');
      for (const [cid, opt] of Object.entries(sc.setColorOpts)) {
        opt.setAttribute('data-active', settings.defaultColor === cid ? '1' : '0');
      }
      for (const [bid, card] of Object.entries(sc.setBrushCards)) {
        card.setAttribute('data-active', settings.defaultStyle === bid ? '1' : '0');
      }
      sc.applyAllBtn.textContent = `将当前会话全部设为「${BRUSH_LABEL[settings.defaultStyle]}」`;
      sc.applyAllBtn.disabled = annotations.length === 0;
      sc.quoteSyncRow.setAttribute('aria-checked', settings.syncNativeQuote ? 'true' : 'false');
      sc.quoteTrack.setAttribute('data-on', settings.syncNativeQuote ? '1' : '0');
      for (const [mid, btn] of Object.entries(sc.updModeBtns)) {
        btn.setAttribute('data-active', (settings.updateMode || 'notify') === mid ? '1' : '0');
      }
      const curVer = updateStatus.currentVersion || BOOT.version || '1.9.0';
      sc.updVerBadge.textContent = updateStatus.updateAvailable ? `v${curVer} → v${updateStatus.latestVersion}` : `v${curVer}`;
      sc.updDesc.textContent =
        updateStatus.message ||
        (updateStatus.updateAvailable
          ? `检测到官方 npm 新版本 v${updateStatus.latestVersion}（SHA-512 完整性校验），升级不丢失任何数据。`
          : '数据与设置独立持久化在用户数据目录，升级或重装均不丢失。');
      sc.updActionBtn.disabled = updateBusy;
      sc.updActionBtn.textContent = updateBusy
        ? '处理中…'
        : updateStatus.updateAvailable
          ? `立即更新至 v${updateStatus.latestVersion}`
          : '检查更新';
    }

    function updateDrawer() {
      if (!portalEl || !drawerOpen) return;
      ensureDrawerShell();
      positionDrawerTop();
      const s = drawerSlots;
      const isConvScope = activeScope === 'conv';
      const unresolvedCount = annotations.filter((a) => !a.resolved).length;
      const resolvedCount = annotations.length - unresolvedCount;

      s.backBtn.style.display = drawerSettingsOpen ? 'inline-flex' : 'none';
      s.titleIconSlot.style.display = drawerSettingsOpen ? 'none' : 'inline-flex';
      s.titleText.textContent = drawerSettingsOpen
        ? '标记设置'
        : isConvScope
          ? `对话标记 (${annotations.length})`
          : `全部标记 (${scopedHits.length})`;
      s.settingsBtn.setAttribute('data-active', drawerSettingsOpen ? '1' : '0');

      if (drawerSettingsOpen) {
        s.listView.style.display = 'none';
        s.settingsView.style.display = 'flex';
        updateSettingsInsideDrawer();
        return;
      }

      s.settingsView.style.display = 'none';
      s.listView.style.display = 'flex';

      for (const [id, btn] of Object.entries(s.scopeBtns)) {
        btn.setAttribute('data-active', activeScope === id ? '1' : '0');
        if (id === 'project' && currentProjectName) btn.title = `当前项目：${currentProjectName}`;
      }

      // Progressive selects (hidden in conv scope)
      s.selectRow.textContent = '';
      if (isConvScope) {
        s.selectRow.style.display = 'none';
      } else {
        s.selectRow.style.display = 'flex';
        if (activeScope === 'all') {
          const projSel = el('select', { class: 'ag-ann-select', 'aria-label': '筛选项目' });
          projSel.appendChild(el('option', { value: '' }, `全部项目 (${projectsTree.projects.length})`));
          for (const p of projectsTree.projects) {
            const opt = el('option', { value: p.projectId }, `${p.projectName} (${p.annotationCount})`);
            if (p.projectId === selectedProjectId) opt.selected = true;
            projSel.appendChild(opt);
          }
          projSel.addEventListener('change', () => {
            selectedProjectId = projSel.value;
            selectedConversationId = '';
            refreshDrawerScopedAsync();
          });
          s.selectRow.appendChild(projSel);
        }

        const convOptions = [];
        for (const p of projectsTree.projects) {
          if (activeScope === 'project') {
            const targetPid = selectedProjectId || currentProjectId || '__unassigned__';
            if (p.projectId !== targetPid) continue;
          } else if (selectedProjectId && p.projectId !== selectedProjectId) {
            continue;
          }
          for (const c of p.conversations) convOptions.push(c);
        }
        const convSel = el('select', { class: 'ag-ann-select', 'aria-label': '筛选会话' });
        convSel.appendChild(el('option', { value: '' }, `全部会话 (${convOptions.length})`));
        for (const c of convOptions) {
          const opt = el('option', { value: c.conversationId }, `${c.conversationTitle} (${c.annotationCount})`);
          if (c.conversationId === selectedConversationId) opt.selected = true;
          convSel.appendChild(opt);
        }
        convSel.addEventListener('change', () => {
          selectedConversationId = convSel.value;
          refreshDrawerScopedAsync();
        });
        s.selectRow.appendChild(convSel);
      }

      // Persistent Subbar in-place update (ZERO button detachment!)
      s.penDot.setAttribute('data-color', settings.defaultColor);
      s.penLabel.textContent = settings.autoHighlight
        ? `划过高亮 · ${BRUSH_LABEL[settings.defaultStyle]}`
        : `点标高亮 · ${BRUSH_LABEL[settings.defaultStyle]}`;
      if (isConvScope && resolvedCount > 0) {
        s.clearBtn.textContent = `清理已解决 (${resolvedCount})`;
        s.clearBtn.style.display = 'inline-flex';
      } else {
        s.clearBtn.style.display = 'none';
      }

      // Tabs & Color chips (in-place attribute update = ZERO jitter!)
      s.kindBtns.all.setAttribute('data-active', activeKind === 'all' ? '1' : '0');
      s.kindBtns.comments.setAttribute('data-active', activeKind === 'comments' ? '1' : '0');
      s.kindBtns.highlights.setAttribute('data-active', activeKind === 'highlights' ? '1' : '0');
      s.kindBtns.unresolved.setAttribute('data-active', activeKind === 'unresolved' ? '1' : '0');
      s.kindBtns.unresolved.textContent = isConvScope && unresolvedCount > 0 ? `待处理 ${unresolvedCount}` : '待处理';

      for (const [cid, chip] of Object.entries(s.colorChips)) {
        chip.setAttribute('data-active', activeColorFilter === cid ? '1' : '0');
      }

      s.search.placeholder = isConvScope ? '筛选本会话高亮或评论…' : '按关键词搜索高亮原文或评论…';
      if (s.search.value !== searchQuery) s.search.value = searchQuery;

      // Update list body while preserving scrollTop!
      const prevScroll = s.body.scrollTop;
      s.body.textContent = '';
      const list = isConvScope ? getFilteredLocalAnnotations() : scopedHits;
      if (list.length === 0) {
        s.body.appendChild(
          el(
            'div',
            { class: 'ag-ann-empty' },
            !isConvScope
              ? '当前项目或筛选条件下暂无标记。'
              : searchQuery.trim()
                ? '没有匹配该关键词的标记。'
                : settings.autoHighlight
                  ? `在聊天正文中划选任意文字，将直接用「${BRUSH_LABEL[settings.defaultStyle]}」高亮。\n点击高亮区域可切换颜色、笔刷或写评论。`
                  : `划选文字后点击右上角迷你标记钮即可用「${BRUSH_LABEL[settings.defaultStyle]}」高亮（也可按 1~4 上色、C 写评论）；日常双击与复制零干扰。`
          )
        );
      } else {
        renderGroupedCards(s.body, list, {
          groupByConv: !isConvScope && !selectedConversationId,
          onToggleGroup: updateDrawer,
        });
      }
      s.body.scrollTop = prevScroll;

      // Persistent Footer buttons in-place update (ZERO inner DOM wipe!)
      s.batchLabel.textContent = `引用给 Agent (${list.length})`;
      s.batchBtn.disabled = list.length === 0;
      s.expLabel.textContent = isConvScope ? '复制 MD' : '导出汇总';
      s.expBtn.disabled = list.length === 0;
    }

    function toggleDrawer(force) {
      drawerOpen = force !== undefined ? Boolean(force) : !drawerOpen;
      if (drawerOpen) {
        updateDrawer();
        if (activeScope !== 'conv') refreshDrawerScopedAsync();
      } else if (drawerEl) {
        drawerEl.remove();
        drawerEl = null;
        drawerSlots = null;
        drawerSettingsOpen = false;
      }
    }

    // ==================== PERSISTENT ZERO-JITTER WIDE HUB ====================
    function ensureHubShell() {
      if (hubBackdropEl && hubSlots) return;
      const backdrop = el('div', { class: 'ag-ann-hub-backdrop ag-ann-enter', role: 'dialog', 'aria-modal': 'true', 'aria-label': '高亮与评论总览' });
      backdrop.addEventListener('animationend', () => backdrop.classList.remove('ag-ann-enter'), { once: true });
      backdrop.addEventListener('mousedown', (ev) => {
        if (ev.target === backdrop) closeWideHub();
      });

      const hub = el('div', { class: 'ag-ann-hub ag-ann-glass' });
      const top = el('div', { class: 'ag-ann-hub-top' });
      const titleWrap = el('div', { class: 'ag-ann-hub-title' });
      titleWrap.appendChild(svgIcon('bookmark', 16));
      titleWrap.appendChild(el('span', null, '高亮与评论总览'));
      const statsSpan = el('span', { class: 'ag-ann-hub-stats' }, '');
      titleWrap.appendChild(statsSpan);
      const closeBtn = el('button', { type: 'button', class: 'ag-ann-icon-btn', title: '关闭 (Esc)' });
      closeBtn.appendChild(svgIcon('close', 15));
      closeBtn.addEventListener('click', closeWideHub);
      top.append(titleWrap, closeBtn);

      const body = el('div', { class: 'ag-ann-hub-body' });
      const nav = el('nav', { class: 'ag-ann-hub-nav', 'aria-label': '项目与会话筛选' });
      const main = el('div', { class: 'ag-ann-hub-main' });

      const bar = el('div', { class: 'ag-ann-hub-toolbar' });
      const tabs = el('div', { class: 'ag-ann-tabs', role: 'tablist' });
      const kindBtns = {};
      for (const td of [
        { id: 'all', label: '全部' },
        { id: 'comments', label: '有评论' },
        { id: 'highlights', label: '仅高亮' },
        { id: 'unresolved', label: '待处理' },
      ]) {
        const tb = el('button', { type: 'button', class: 'ag-ann-tab' }, td.label);
        tb.addEventListener('click', async () => {
          activeKind = td.id;
          await loadScopedData();
          updateWideHub();
        });
        kindBtns[td.id] = tb;
        tabs.appendChild(tb);
      }

      const search = el('input', { type: 'search', class: 'ag-ann-search', placeholder: '搜索原文或评论…' });
      search.addEventListener('input', async (ev) => {
        searchQuery = ev.target.value;
        await loadScopedData();
        updateWideHub();
      });

      const expBtn = el('button', { type: 'button', class: 'ag-ann-btn' });
      const sendBtn = el('button', { type: 'button', class: 'ag-ann-btn ag-ann-btn-primary' });
      bar.append(tabs, search, expBtn, sendBtn);

      const cRow = el('div', { class: 'ag-ann-filter-row' });
      cRow.style.padding = '8px 16px 2px';
      const colorChips = {};
      const cAll = el('button', { type: 'button', class: 'ag-ann-chip' }, '全部色');
      cAll.addEventListener('click', async () => {
        activeColorFilter = '';
        await loadScopedData();
        updateWideHub();
      });
      colorChips[''] = cAll;
      cRow.appendChild(cAll);
      for (const c of COLORS) {
        const chip = el('button', { type: 'button', class: 'ag-ann-chip' });
        chip.appendChild(el('span', { class: 'ag-ann-margin-dot', 'data-color': c.id }));
        chip.appendChild(el('span', null, c.label));
        chip.addEventListener('click', async () => {
          activeColorFilter = activeColorFilter === c.id ? '' : c.id;
          await loadScopedData();
          updateWideHub();
        });
        colorChips[c.id] = chip;
        cRow.appendChild(chip);
      }

      const listEl = el('div', { class: 'ag-ann-hub-list' });
      main.append(bar, cRow, listEl);
      body.append(nav, main);
      hub.append(top, body);
      backdrop.appendChild(hub);
      portalEl.appendChild(backdrop);

      hubBackdropEl = backdrop;
      hubSlots = { statsSpan, nav, kindBtns, search, expBtn, sendBtn, colorChips, listEl };
    }

    function updateWideHub() {
      if (!portalEl || !hubOpen) return;
      ensureHubShell();
      const s = hubSlots;
      const totals = projectsTree.totals || { annotationCount: 0, commentCount: 0, unresolvedCount: 0 };
      s.statsSpan.textContent = `${totals.annotationCount} 标记 · ${totals.commentCount} 评论 · ${totals.unresolvedCount} 待处理`;

      const prevNavScroll = s.nav.scrollTop;
      s.nav.textContent = '';

      const isAllSelected = activeScope === 'all' && !selectedProjectId && !selectedConversationId;
      const allBtn = el('button', { type: 'button', class: 'ag-ann-nav-item', 'data-active': isAllSelected ? '1' : '0' });
      allBtn.appendChild(el('span', { class: 'ag-ann-nav-label' }, '全部标记'));
      allBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(totals.annotationCount)));
      allBtn.addEventListener('click', async () => {
        activeScope = 'all';
        selectedProjectId = '';
        selectedConversationId = '';
        await loadScopedData();
        updateWideHub();
      });
      s.nav.appendChild(allBtn);

      if (currentConvId) {
        const isCurSelected = activeScope === 'conv' || selectedConversationId === currentConvId;
        const curBtn = el('button', { type: 'button', class: 'ag-ann-nav-item', 'data-active': isCurSelected ? '1' : '0' });
        const lbl = el('span', { class: 'ag-ann-nav-label' });
        lbl.appendChild(el('span', { class: 'ag-ann-cur-tag' }, '当前'));
        lbl.appendChild(el('span', null, getConversationTitle() || '当前会话'));
        curBtn.appendChild(lbl);
        curBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(annotations.length)));
        curBtn.addEventListener('click', async () => {
          activeScope = 'conv';
          selectedProjectId = '';
          selectedConversationId = currentConvId;
          await loadScopedData();
          updateWideHub();
        });
        s.nav.appendChild(curBtn);
      }

      if (projectsTree.projects.length > 0) {
        s.nav.appendChild(el('div', { class: 'ag-ann-nav-section' }, 'Projects & 会话'));
        for (const p of projectsTree.projects) {
          const projActive = activeScope !== 'conv' && selectedProjectId === p.projectId && !selectedConversationId;
          const pBtn = el('button', { type: 'button', class: 'ag-ann-nav-item', 'data-active': projActive ? '1' : '0' });
          const pLbl = el('span', { class: 'ag-ann-nav-label', title: p.projectName });
          pLbl.appendChild(svgIcon('folder', 13));
          pLbl.appendChild(el('span', null, p.projectName));
          pBtn.appendChild(pLbl);
          pBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(p.annotationCount)));
          pBtn.addEventListener('click', async () => {
            activeScope = 'all';
            selectedProjectId = p.projectId;
            selectedConversationId = '';
            await loadScopedData();
            updateWideHub();
          });
          s.nav.appendChild(pBtn);

          for (const c of p.conversations) {
            const cActive = selectedConversationId === c.conversationId && activeScope !== 'conv';
            const cBtn = el('button', {
              type: 'button',
              class: 'ag-ann-nav-item',
              'data-sub': '1',
              'data-active': cActive ? '1' : '0',
            });
            const cLbl = el('span', { class: 'ag-ann-nav-label', title: c.conversationTitle });
            if (c.conversationId === currentConvId) cLbl.appendChild(el('span', { class: 'ag-ann-cur-tag' }, '当前'));
            cLbl.appendChild(el('span', null, c.conversationTitle));
            cBtn.appendChild(cLbl);
            cBtn.appendChild(el('span', { class: 'ag-ann-nav-badge' }, String(c.annotationCount)));
            cBtn.addEventListener('click', async () => {
              activeScope = 'all';
              selectedProjectId = p.projectId;
              selectedConversationId = c.conversationId;
              await loadScopedData();
              updateWideHub();
            });
            s.nav.appendChild(cBtn);
          }
        }
      }
      s.nav.scrollTop = prevNavScroll;

      for (const [id, tb] of Object.entries(s.kindBtns)) {
        tb.setAttribute('data-active', activeKind === id ? '1' : '0');
      }
      for (const [cid, chip] of Object.entries(s.colorChips)) {
        chip.setAttribute('data-active', activeColorFilter === cid ? '1' : '0');
      }
      if (s.search.value !== searchQuery) s.search.value = searchQuery;

      const list = activeScope === 'conv' ? getFilteredLocalAnnotations() : scopedHits;
      s.expBtn.textContent = '';
      s.expBtn.appendChild(svgIcon('copy', 12));
      s.expBtn.appendChild(el('span', null, `导出 MD (${list.length})`));
      s.expBtn.disabled = list.length === 0;
      s.expBtn.onclick = () => copyScopedMarkdown(getEffectiveQueryParams());

      s.sendBtn.textContent = '';
      s.sendBtn.appendChild(svgIcon('send', 12));
      s.sendBtn.appendChild(el('span', null, `引用给 Agent (${list.length})`));
      s.sendBtn.disabled = list.length === 0;
      s.sendBtn.onclick = () => {
        closeWideHub();
        sendVisibleListToAgent(list);
      };

      const prevListScroll = s.listEl.scrollTop;
      s.listEl.textContent = '';
      if (list.length === 0) {
        s.listEl.appendChild(el('div', { class: 'ag-ann-empty' }, '当前筛选下没有匹配的高亮或评论。'));
      } else {
        renderGroupedCards(s.listEl, list, {
          groupByConv: activeScope !== 'conv' && !selectedConversationId,
          onToggleGroup: updateWideHub,
        });
      }
      s.listEl.scrollTop = prevListScroll;
    }

    async function openWideHub(initialScope = null) {
      closeToolbar();
      closePopover();
      clearHoverFocus();
      if (initialScope) {
        activeScope = initialScope;
        if (initialScope === 'all') {
          selectedProjectId = '';
          selectedConversationId = '';
        } else if (initialScope === 'project') {
          selectedProjectId = currentProjectId || '__unassigned__';
          selectedConversationId = '';
        }
      } else if (activeScope === 'conv') {
        selectedProjectId = '';
        selectedConversationId = '';
        activeScope = 'all';
      }
      hubOpen = true;
      await loadScopedData();
      if (hubOpen) updateWideHub();
    }

    function closeWideHub() {
      hubOpen = false;
      if (hubBackdropEl) {
        hubBackdropEl.remove();
        hubBackdropEl = null;
        hubSlots = null;
      }
    }

    function captureCurrentSelection() {
      const sel = win.getSelection?.();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
      const text = String(sel.toString() || '').trim();
      if (text.length < 2) return null;
      const range = sel.getRangeAt(0);
      const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      const endEl = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
      if (!startEl || !endEl) return null;

      let pane = findPaneForNode(startEl);
      if (!pane || !pane.convEl) {
        const fallbackConv = getConversationRoot(activePaneEl);
        if (!fallbackConv || !fallbackConv.contains(startEl) || !fallbackConv.contains(endEl)) return null;
        pane = { convEl: fallbackConv, conversationId: getConversationId(fallbackConv) };
      } else if (!pane.convEl.contains(startEl) || !pane.convEl.contains(endEl)) {
        return null;
      }

      if (startEl.closest?.(EDITABLE_SEL) || endEl.closest?.(EDITABLE_SEL)) return null;
      if (startEl.closest?.(QUOTE_PILL_SEL) || endEl.closest?.(QUOTE_PILL_SEL)) return null;
      if (startEl.closest?.(`#${PORTAL_ID}`) || endEl.closest?.(`#${PORTAL_ID}`)) return null;

      const anchor = Anchor.captureAnchorFromRange(range, pane.convEl);
      if (!anchor) return null;
      const rect = pickBestSelectionRect(range);
      if (!rect || (rect.width === 0 && rect.height === 0)) return null;
      return {
        range: range.cloneRange(),
        anchor,
        rect,
        conversationId: pane.conversationId || currentConvId,
        convEl: pane.convEl,
      };
    }

    async function handleSelectionSettled(fromKeyboard = false, fromMultiClick = false) {
      if (destroyed || hubOpen) return;
      const captured = captureCurrentSelection();
      if (!captured) {
        closeToolbar();
        return;
      }
      const targetPane = visiblePanes.find((p) => p.convEl === captured.convEl);
      if (targetPane) activatePane(targetPane);
      const targetCid = captured.conversationId || currentConvId;

      if (settings.autoHighlight && !fromKeyboard && !fromMultiClick) {
        // Avoid duplicating an already-highlighted exact span; open its Popover instead!
        const dup = getAnnotationsForConv(targetCid).find(
          (a) =>
            a.anchor?.exact === captured.anchor.exact &&
            Math.abs((a.anchor?.textOffset ?? -1) - (captured.anchor.textOffset ?? -1)) <= 4
        );
        if (dup) {
          try {
            win.getSelection?.()?.removeAllRanges?.();
          } catch {}
          openExistingPopover(dup, captured.rect, { conversationId: targetCid, convEl: captured.convEl });
          return;
        }
        pendingSelection = captured;
        lastAutoHighlightTs = Date.now();
        cancelInFlightAuto = false;
        await createFromPending(settings.defaultColor, '', { style: settings.defaultStyle, autoMode: true });
        return;
      }
      openToolbarForSelection(captured);
    }

    // Passive, non-intrusive fallback jump when clicking a Quote pill whose native scroll didn't move
    function handleQuotePillFallbackJump(pillEl) {
      const pane = findPaneForNode(pillEl) || getActivePane();
      const conv = pane?.convEl || getConversationRoot(activePaneEl);
      if (!conv) return;
      const beforeSnaps = collectScrollSnapshot(conv);
      const beforeWinY = win.scrollY || 0;
      const pillText = extractQuotePillContent(pillEl);
      if (!pillText || pillText.length < 2) return;

      // Strip legacy `[重点]\n` prefix and optional fenced code wrapper so both old & code pills jump cleanly!
      let cleaned = pillText.replace(/^\[(?:重点|确认|待查|问题)(?:\s*·[^\]]+)?\]\s*\n?/, '').trim();
      cleaned = cleaned.replace(/^```[a-zA-Z0-9_+-]*\n([\s\S]*?)\n```$/, '$1').trim();
      if (!cleaned) return;

      const paneEntries = pane?.resolvedEntries || resolvedEntries;

      setTimeout(() => {
        if (destroyed) return;
        // If Antigravity's native Quote jump ALREADY scrolled ANY container or window, do NOTHING!
        if (Math.abs((win.scrollY || 0) - beforeWinY) > 12) return;
        for (const s of beforeSnaps) {
          if (Math.abs((s.node.scrollTop ?? 0) - s.top) > 12) return;
        }

        // 1. Prefer matching an already-anchored annotation in this pane
        const matchedEntry = paneEntries.find(
          (e) =>
            e.annotation.anchor?.exact === cleaned ||
            (cleaned.length >= 6 && e.annotation.anchor?.exact?.includes(cleaned)) ||
            (e.annotation.anchor?.exact?.length >= 6 && cleaned.includes(e.annotation.anchor.exact))
        );
        if (matchedEntry?.range) {
          jumpToRange(matchedEntry.range);
          return;
        }

        // 2. Fallback: search this pane's DOM top-down (skipping text inside the clicked pill itself!)
        const idx = Anchor.buildTextIndex(conv);
        const range = Anchor.resolveAnchorToRange({ exact: cleaned, prefix: '', suffix: '', textOffset: -1 }, idx, doc);
        if (range) {
          const holder = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
          if (holder && !pillEl.contains(holder) && !holder.closest?.(QUOTE_PILL_SEL)) {
            jumpToRange(range);
          }
        }
      }, 160);
    }

    async function syncConversation(force = false) {
      if (destroyed) return;
      const roots = getVisibleConversationRoots();
      const prevByEl = new Map(visiblePanes.map((p) => [p.convEl, p]));

      // Determine active pane: respect explicit host focus change; otherwise preserve user's last interacted pane
      let nextActiveEl = activePaneEl && roots.includes(activePaneEl) ? activePaneEl : null;
      const focusedConv = doc.querySelector('[data-tiling-pane][data-focused="true"] [data-testid="conversation-view"]');
      if (focusedConv && roots.includes(focusedConv) && (focusedConv !== lastFocusedConvEl || !nextActiveEl)) {
        nextActiveEl = focusedConv;
      }
      lastFocusedConvEl = focusedConv && roots.includes(focusedConv) ? focusedConv : null;
      if (!nextActiveEl) {
        nextActiveEl = getConversationRoot(null);
      }

      const nextPanes = roots.map((convEl) => {
        const cid = getConversationIdForRoot(convEl, roots.length);
        const proj = getProjectMetaForRoot(convEl);
        const prev = prevByEl.get(convEl);
        return {
          convEl,
          paneEl: getPaneContainer(convEl),
          conversationId: cid,
          title: getConversationTitleForRoot(convEl, cid),
          projectId: proj.projectId,
          projectName: proj.projectName,
          resolvedEntries: prev && prev.conversationId === cid ? prev.resolvedEntries : [],
        };
      });

      const activePane = nextPanes.find((p) => p.convEl === nextActiveEl) || nextPanes[0] || null;
      const nextCid = activePane?.conversationId || '';
      const layoutSig = `${nextPanes.map((p) => p.conversationId).join('|')}::${nextCid}::${nextPanes.length}`;
      const mountedCids = Array.from(new Set(nextPanes.map((p) => p.conversationId).filter(Boolean)));
      const needsFetchCids = force
        ? mountedCids
        : mountedCids.filter((cid) => !convAnnotationsById.has(cid));

      const domChanged =
        nextPanes.length !== visiblePanes.length ||
        nextPanes.some((p, idx) => visiblePanes[idx]?.convEl !== p.convEl || visiblePanes[idx]?.conversationId !== p.conversationId);

      visiblePanes = nextPanes;
      activePaneEl = activePane?.convEl || null;
      currentProjectId = activePane?.projectId || '';
      currentProjectName = activePane?.projectName || '';

      if (!force && !domChanged && layoutSig === lastLayoutSig && needsFetchCids.length === 0) {
        positionFab();
        return;
      }

      const activeChanged = nextCid !== currentConvId;
      currentConvId = nextCid;
      lastLayoutSig = layoutSig;

      if (activeChanged) {
        closeToolbar();
        closePopover();
        clearHoverFocus();
      }
      observeConversationDom();

      if (mountedCids.length === 0) {
        annotations = [];
        resolvedEntries = [];
        allResolvedEntries = [];
        clearHighlightBuckets();
        if (paintLayerEl) {
          paintLayerEl.textContent = '';
          paintLayerEl.style.display = 'none';
        }
        renderFab();
        renderMarginBadges();
        if (drawerOpen) updateDrawer();
        return;
      }

      if (needsFetchCids.length > 0) {
        const reqId = ++syncSeq;
        await Promise.all(
          needsFetchCids.map(async (cid) => {
            try {
              const res = await rpc.call('list', { conversationId: cid });
              if (destroyed || reqId !== syncSeq) return;
              const list = Array.isArray(res?.annotations) ? res.annotations : [];
              convAnnotationsById.set(cid, list);
              const pInfo = visiblePanes.find((p) => p.conversationId === cid);
              if (list.length > 0 && pInfo?.projectId && !res?.projectId) {
                rpc
                  .call('syncMeta', {
                    conversationId: cid,
                    conversationTitle: pInfo.title || getConversationTitleForRoot(pInfo.convEl, cid),
                    projectId: pInfo.projectId,
                    projectName: pInfo.projectName,
                  })
                  .catch(() => {});
              }
            } catch {
              if (!convAnnotationsById.has(cid)) convAnnotationsById.set(cid, []);
            }
          })
        );
        if (destroyed || reqId !== syncSeq) return;
      }

      annotations = getAnnotationsForConv(currentConvId);
      renderFab();
      reanchorAll(true);
      await refreshOpenViews();
    }

    function observeConversationDom() {
      if (typeof MutationObserver !== 'function') return;
      const liveSet = new Set(visiblePanes.map((p) => p.convEl).filter(Boolean));
      for (const [node, obs] of paneObservers.entries()) {
        if (!liveSet.has(node)) {
          try {
            obs.disconnect();
          } catch {}
          paneObservers.delete(node);
        }
      }
      for (const pane of visiblePanes) {
        const conv = pane.convEl;
        if (!conv || paneObservers.has(conv)) continue;
        const obs = new MutationObserver((mutations) => {
          const hasAnyAnns = visiblePanes.some((p) => getAnnotationsForConv(p.conversationId).length > 0);
          if (!hasAnyAnns) return;
          let hasExternal = false;
          for (let i = 0; i < mutations.length; i++) {
            if (!mutations[i].target?.closest?.(`#${PORTAL_ID}`)) {
              hasExternal = true;
              break;
            }
          }
          if (!hasExternal) return;
          const now = Date.now();
          const burst = now - lastMutationTs < 140;
          lastMutationTs = now;
          scheduleReanchor(burst ? 420 : 180);
        });
        obs.observe(conv, { childList: true, subtree: true, characterData: true });
        paneObservers.set(conv, obs);
      }

      // Track split-pane divider resizes smoothly without relying only on window resize
      if (typeof ResizeObserver === 'function') {
        if (paneResizeObserver) {
          try {
            paneResizeObserver.disconnect();
          } catch {}
        }
        paneResizeObserver = new ResizeObserver(() => scheduleOverlays());
        for (const pane of visiblePanes) {
          if (pane.convEl) paneResizeObserver.observe(pane.convEl);
        }
      }

      // Immediately detect adding/removing horizontal or vertical split panes under [data-split-root]
      const splitRoot = doc.querySelector('[data-split-root]') || visiblePanes[0]?.paneEl?.parentElement || null;
      if (splitRoot && splitRoot !== observedSplitRoot) {
        if (splitRootObserver) {
          try {
            splitRootObserver.disconnect();
          } catch {}
        }
        observedSplitRoot = splitRoot;
        splitRootObserver = new MutationObserver(() => {
          if (splitSyncTimer) clearTimeout(splitSyncTimer);
          splitSyncTimer = setTimeout(() => {
            splitSyncTimer = null;
            syncConversation(false);
          }, 80);
        });
        splitRootObserver.observe(splitRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id', 'data-focused'] });
      }
    }

    function bindEvents() {
      listen(doc, 'mouseup', (ev) => {
        if (hubOpen || ev.target?.closest?.(`#${PORTAL_ID}`)) return;
        if (detectNativeSelectionAction(ev)) return;
        if (ev.target?.closest?.(QUOTE_PILL_SEL)) return;
        const pane = findPaneForNode(ev.target);
        if (pane) activatePane(pane);
        const isMultiClick = Number(ev.detail || 0) >= 2;
        if (selectionTimer) clearTimeout(selectionTimer);
        selectionTimer = setTimeout(() => handleSelectionSettled(false, isMultiClick), 55);
      });

      // Dismiss Quick-Mark badge silently when user copies (⌘C) or collapses selection
      listen(doc, 'copy', () => {
        if (toolbarEl) closeToolbar();
      });

      listen(doc, 'selectionchange', () => {
        if (!toolbarEl) return;
        const sel = win.getSelection?.();
        if (!sel || sel.isCollapsed || String(sel.toString() || '').trim().length < 2) {
          closeToolbar();
        }
      });

      listen(doc, 'keyup', (ev) => {
        if (hubOpen) return;
        if (ev.key === 'Shift' || ev.key.startsWith('Arrow')) {
          if (selectionTimer) clearTimeout(selectionTimer);
          selectionTimer = setTimeout(() => handleSelectionSettled(true), 60);
        }
      });

      listen(doc, 'focusin', (ev) => {
        if (hubOpen || ev.target?.closest?.(`#${PORTAL_ID}`)) return;
        const pane = findPaneForNode(ev.target);
        if (pane) activatePane(pane);
      }, true);

      // Layer 1: Observe native Quote ⌘L & Side Question ⌘E on window capture across pointerdown, mousedown & click
      const onNativeActionEvent = (ev) => {
        const nativeAction = detectNativeSelectionAction(ev);
        if (!nativeAction) return false;
        const cap = captureCurrentSelection() || pendingSelection;
        const snap = cap?.anchor ? { ...cap.anchor } : null;
        scheduleCancelAutoForNativeAction(nativeAction, snap, cap?.conversationId || currentConvId, cap?.convEl || null);
        return true;
      };

      listen(win, 'pointerdown', (ev) => {
        if (onNativeActionEvent(ev)) return;
        if (!ev.target?.closest?.(`#${PORTAL_ID}`)) {
          const pane = findPaneForNode(ev.target);
          if (pane) activatePane(pane);
        }
      }, true);

      listen(win, 'mousedown', (ev) => {
        if (onNativeActionEvent(ev)) return;
        if (ev.target?.closest?.(`#${PORTAL_ID}`)) return;
        const pane = findPaneForNode(ev.target);
        if (pane) activatePane(pane);
        clearHoverFocus();
        closeToolbar();
        if (popoverEl && !popoverEl.contains(ev.target)) {
          closePopover();
        }
      }, true);

      // Capture-phase passive snapshot BEFORE target native Quote onClick runs,
      // so both synchronous AND async native Quote scrolls are accurately detected and NEVER overridden!
      listen(win, 'click', (ev) => {
        if (hubOpen || ev.target?.closest?.(`#${PORTAL_ID}`)) return;
        if (onNativeActionEvent(ev)) return;
        const quotePill = findClickedQuotePill(ev.target);
        if (quotePill) {
          handleQuotePillFallbackJump(quotePill);
        }
      }, true);

      // Window-capture keydown for native ⌘L / ⌘E so even stopPropagation() inside host React cannot hide it!
      listen(win, 'keydown', (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey) {
          const lk = ev.key.toLowerCase();
          if (lk === 'l' || lk === 'e') {
            const cap = captureCurrentSelection() || pendingSelection;
            const snap = cap?.anchor ? { ...cap.anchor } : null;
            scheduleCancelAutoForNativeAction(
              lk === 'e' ? 'side' : 'quote',
              snap,
              cap?.conversationId || currentConvId,
              cap?.convEl || null
            );
          }
        }
      }, true);

      listen(doc, 'click', (ev) => {
        if (hubOpen || ev.target?.closest?.(`#${PORTAL_ID}`)) return;
        if (detectNativeSelectionAction(ev)) return;
        if (findClickedQuotePill(ev.target)) return;

        if (Date.now() - lastAutoHighlightTs < 60) return;

        const pane = findPaneForNode(ev.target);
        if (!pane || !pane.convEl || !pane.convEl.contains(ev.target)) return;
        if (ev.target.closest?.(INTERACTIVE_SKIP_SEL)) return;
        const sel = win.getSelection?.();
        if (sel && !sel.isCollapsed && String(sel.toString() || '').trim().length > 0) return;

        const hit = Anchor.hitTestPoint(ev.clientX, ev.clientY, pane.resolvedEntries || []);
        if (hit) {
          activatePane(pane);
          openExistingPopover(hit.annotation, hit.rect, { conversationId: pane.conversationId, convEl: pane.convEl });
        }
      });

      listen(doc, 'mousemove', (ev) => {
        if (hubOpen || popoverEl || toolbarEl || ev.buttons !== 0 || allResolvedEntries.length === 0) {
          if (activeHoverId || hoverTipEl) clearHoverFocus();
          return;
        }
        if (ev.target?.closest?.('.ag-ann-quick-del')) return;
        if (ev.target?.closest?.(`#${PORTAL_ID}`)) return;
        const hoveredPane = findPaneForNode(ev.target);
        if (!hoveredPane || !hoveredPane.convEl?.contains(ev.target)) {
          if (activeHoverId && !quickDelAutoTimer) scheduleClearHoverFocus(200);
          else if (hoverTipEl) closeHoverTip();
          return;
        }
        lastMouseX = ev.clientX;
        lastMouseY = ev.clientY;

        // Fast hover highlight emphasis + tiny top-right × button (40ms throttle using latest pointer coords)
        if (!hoverMoveTimer) {
          hoverMoveTimer = setTimeout(() => {
            hoverMoveTimer = null;
            if (hubOpen || popoverEl || toolbarEl) return;
            const pane = findPaneForPoint(lastMouseX, lastMouseY) || hoveredPane;
            const hit = Anchor.hitTestPoint(lastMouseX, lastMouseY, pane?.resolvedEntries || allResolvedEntries);
            if (hit) {
              setHoverFocus(hit.annotation, hit.rect, {
                conversationId: pane?.conversationId || hit.conversationId,
                convEl: pane?.convEl || hit.convEl,
              });
            } else if (activeHoverId && !pointerOnQuickDel) {
              // Keep quick-delete × button rock-steady while pointer travels from highlight onto the enlarged 26px pill!
              const qRect = quickDelEl?.getBoundingClientRect?.();
              const nearBtn = qRect && Math.hypot(lastMouseX - (qRect.left + 13), lastMouseY - (qRect.top + 13)) <= 52;
              if (!nearBtn) scheduleClearHoverFocus(220);
            }
          }, 40);
        }

        // Comment preview tooltip after gentle 260ms hover dwell
        if (hoverTimer) clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
          hoverTimer = null;
          if (hubOpen || popoverEl || toolbarEl) return;
          const pane = findPaneForPoint(lastMouseX, lastMouseY) || hoveredPane;
          const hit = Anchor.hitTestPoint(lastMouseX, lastMouseY, pane?.resolvedEntries || allResolvedEntries);
          if (hit && hit.annotation.comments?.length > 0) {
            showHoverTip(hit.annotation, hit.rect);
          } else if (hoverTipEl) {
            closeHoverTip();
          }
        }, 260);
      }, { passive: true });

      listen(doc, 'keydown', (ev) => {
        if (ev.key === 'Escape') {
          if (hubOpen) {
            closeWideHub();
            return;
          }
          if (popoverEl) {
            closePopover();
            return;
          }
          if (toolbarEl) {
            closeToolbar();
            return;
          }
          if (drawerOpen) toggleDrawer(false);
          return;
        }

        if (toolbarEl && pendingSelection && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !isEditableTarget(ev.target)) {
          const k = ev.key.toLowerCase();
          const colorHit = COLORS.find((c) => c.key === k);
          if (colorHit) {
            ev.preventDefault();
            createFromPending(colorHit.id, '');
            return;
          }
          if (k === 'c') {
            ev.preventDefault();
            const saved = pendingSelection;
            closeToolbar();
            openNewCommentPopover(saved);
            return;
          }
        }

        // Instant keyboard delete (D / Backspace / Delete) while hovering a highlight in ANY pane or right after auto-highlighting!
        if (
          activeHoverId &&
          !hubOpen &&
          !popoverEl &&
          !toolbarEl &&
          !ev.metaKey &&
          !ev.ctrlKey &&
          !ev.altKey &&
          !isEditableTarget(ev.target)
        ) {
          const k = ev.key.toLowerCase();
          if (k === 'd' || ev.key === 'Backspace' || ev.key === 'Delete') {
            const targetCid = activeHoverEntry?.conversationId || currentConvId;
            const targetAnn =
              getAnnotationsForConv(targetCid).find((a) => a.id === activeHoverId) || activeHoverEntry?.annotation;
            if (targetAnn) {
              ev.preventDefault();
              clearHoverFocus();
              deleteWithUndo(targetAnn, targetCid);
              return;
            }
          }
        }

        if (ev.altKey && ev.shiftKey && (ev.code === 'KeyM' || ev.key.toLowerCase() === 'm')) {
          ev.preventDefault();
          toggleDrawer();
          return;
        }
        if (ev.altKey && ev.shiftKey && (ev.code === 'KeyO' || ev.key.toLowerCase() === 'o')) {
          ev.preventDefault();
          if (hubOpen) closeWideHub();
          else openWideHub();
          return;
        }
        if (ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code === 'KeyH') {
          const cap = captureCurrentSelection();
          if (cap) {
            ev.preventDefault();
            pendingSelection = cap;
            createFromPending(settings.defaultColor, '');
          }
          return;
        }
        if (ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code === 'KeyC') {
          const cap = captureCurrentSelection();
          if (cap) {
            ev.preventDefault();
            closeToolbar();
            openNewCommentPopover(cap);
          }
        }
      });

      listen(doc, 'scroll', () => {
        if (toolbarEl) closeToolbar();
        if (activeHoverId || hoverTipEl) clearHoverFocus();
        scheduleOverlays();
      }, { capture: true, passive: true });

      listen(win, 'resize', () => {
        if (toolbarEl) positionToolbar();
        if (hoverTipEl) closeHoverTip();
        if (drawerOpen) positionDrawerTop();
        if (activeHoverId && quickDelEl) {
          const entry = activeHoverEntry || allResolvedEntries.find((e) => e.annotation.id === activeHoverId);
          const rect = entry ? pickLastLineRect(entry.range) : null;
          if (rect) {
            const pos = clampPosition(rect.right - 2, rect.top - 16, 26, 26);
            quickDelEl.style.left = `${pos.left}px`;
            quickDelEl.style.top = `${pos.top}px`;
          }
        }
        scheduleOverlays();
      });

      listen(win, 'popstate', () => {
        setTimeout(() => syncConversation(false), 120);
      });

      if (typeof MutationObserver === 'function') {
        themeObserver = new MutationObserver(() => syncTheme());
        themeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
        themeObserver.observe(doc.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
      }

      convPollTimer = setInterval(() => {
        syncConversation(false);
      }, 900);
    }

    function onExternalState(convId, state) {
      if (destroyed) return;
      if (convId && state) {
        const list = Array.isArray(state.annotations) ? state.annotations : [];
        setAnnotationsForConv(convId, list);
        if (isConvMounted(convId)) {
          reanchorAll(true);
          renderFab();
        }
      }
      refreshOpenViews().catch(() => {});
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      closeWideHub();
      clearHoverFocus();
      closeToolbar();
      closePopover();
      if (drawerEl) drawerEl.remove();
      if (toastEl) toastEl.remove();
      if (paintLayerEl) paintLayerEl.remove();
      if (portalEl) portalEl.remove();
      if (styleEl) styleEl.remove();
      clearHighlightBuckets();
      for (const obs of paneObservers.values()) {
        try {
          obs.disconnect();
        } catch {}
      }
      paneObservers.clear();
      if (paneResizeObserver) paneResizeObserver.disconnect();
      if (splitRootObserver) splitRootObserver.disconnect();
      if (splitSyncTimer) clearTimeout(splitSyncTimer);
      if (themeObserver) themeObserver.disconnect();
      stopAutoCancelDomWatch();
      if (convPollTimer) clearInterval(convPollTimer);
      if (reanchorTimer) clearTimeout(reanchorTimer);
      if (selectionTimer) clearTimeout(selectionTimer);
      if (flashTimer) clearTimeout(flashTimer);
      if (toastTimer) clearTimeout(toastTimer);
      if (rafOverlayId) win.cancelAnimationFrame?.(rafOverlayId);
      while (cleanups.length) {
        try {
          cleanups.pop()();
        } catch {}
      }
    }

    mountBaseDom();
    bindEvents();
    hydratePersistedSettings();
    syncConversation(true);

    return {
      version: BOOT.version || '1.9.0',
      destroy,
      syncConversation,
      reanchorAll,
      toggleDrawer,
      openWideHub,
      closeWideHub,
      updateSettings,
      insertQuoteItemsIntoComposer,
      getState: () => ({
        conversationId: currentConvId,
        projectId: currentProjectId,
        projectName: currentProjectName,
        visiblePaneCount: visiblePanes.length,
        visibleConversationIds: visiblePanes.map((p) => p.conversationId),
        count: annotations.length,
        resolvedCount: resolvedEntries.length,
        allResolvedCount: allResolvedEntries.length,
        reanchorRuns,
        drawerOpen,
        drawerSettingsOpen,
        hubOpen,
        activeScope,
        activeKind,
        activeHoverId,
        lastCancelReason,
        settings: { ...settings },
      }),
      _onRpcResponse: rpc.onResponse,
      _onExternalState: onExternalState,
    };
  }

  const runtime = createAnnotatorRuntime();
  G.__agChatAnnotator = runtime;
  if (win && win !== G) win.__agChatAnnotator = runtime;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
