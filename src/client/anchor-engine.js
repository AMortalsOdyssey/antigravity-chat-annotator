// Zero-DOM-mutation W3C TextQuoteSelector anchor engine for Chat Annotator.
// Works both inlined in browser runtime and imported in Node tests.
(function (root) {
  'use strict';

  const CONTEXT_LEN = 48;
  const MAX_INDEX_CHARS = 1_500_000;
  const MAX_CANDIDATES = 64;
  const IGNORED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION']);
  const IGNORED_IDS = new Set(['ag-chat-annotator-portal', 'ag-chat-annotator-paint-layer', 'ag-chat-annotator-margin-layer', 'ag-prism-overlay-portal']);

  function isIgnoredElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (IGNORED_TAGS.has(el.tagName)) return true;
    if (el.id && IGNORED_IDS.has(el.id)) return true;
    if (el.hidden) return true;
    if (el.getAttribute) {
      if (el.getAttribute('data-ag-ann-ignore') === '1') return true;
      if (el.getAttribute('contenteditable') === 'true') return true;
      const tid = el.getAttribute('data-testid');
      if (tid === 'agent-input-box' || tid === 'composer-editor' || tid === 'subagent-tab-composer') return true;
      if (el.getAttribute('aria-hidden') === 'true' && !el.querySelector?.('code,pre,p,li,span')) return true;
    }
    return false;
  }

  function hasIgnoredAncestor(node, rootEl) {
    let cur = node && node.nodeType === 1 ? node : node?.parentElement || node?.parentNode;
    while (cur && cur !== rootEl) {
      if (cur.nodeType === 1) {
        if (isIgnoredElement(cur)) return true;
        // Skip text inside closed <details> except inside its <summary>.
        if (cur.tagName === 'DETAILS' && !cur.open) {
          const inSummary = node.nodeType === 1 ? node.closest?.('summary') : node.parentElement?.closest?.('summary');
          if (!inSummary || !cur.contains?.(inSummary)) return true;
        }
      }
      cur = cur.parentElement || cur.parentNode;
    }
    return false;
  }

  function collectTextNodes(rootEl) {
    if (!rootEl) return [];
    const nodes = [];
    const doc = rootEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (doc && typeof doc.createTreeWalker === 'function') {
      // Visit both ELEMENT and TEXT so ignored subtrees are rejected in O(1) without walking up ancestors per text node!
      const SHOW_BOTH =
        typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT : 5;
      const walker = doc.createTreeWalker(rootEl, SHOW_BOTH, {
        acceptNode(n) {
          if (!n) return 2; // FILTER_REJECT
          if (n.nodeType === 1) {
            if (isIgnoredElement(n)) return 2; // FILTER_REJECT entire subtree
            const pe = n.parentElement;
            if (pe && pe.tagName === 'DETAILS' && !pe.open && n.tagName !== 'SUMMARY') return 2;
            return 3; // FILTER_SKIP element itself, descend into children
          }
          if (n.nodeType === 3) {
            if (!n.nodeValue) return 2;
            const pe = n.parentElement;
            if (pe && pe.tagName === 'DETAILS' && !pe.open) return 2;
            return 1; // FILTER_ACCEPT
          }
          return 2;
        },
      });
      let cur;
      while ((cur = walker.nextNode())) {
        nodes.push(cur);
      }
      return nodes;
    }

    // Pure recursive fallback for minimal DOM shims in unit tests.
    const visit = (n) => {
      if (!n) return;
      if (n.nodeType === 3) {
        if (n.nodeValue && !hasIgnoredAncestor(n, rootEl)) nodes.push(n);
        return;
      }
      if (n.nodeType === 1) {
        if (isIgnoredElement(n)) return;
        const children = n.childNodes || [];
        for (let i = 0; i < children.length; i++) visit(children[i]);
      }
    };
    visit(rootEl);
    return nodes;
  }

  function buildTextIndex(rootEl) {
    const textNodes = collectTextNodes(rootEl);
    const segments = [];
    const parts = [];
    let cursor = 0;
    for (let i = 0; i < textNodes.length; i++) {
      if (cursor >= MAX_INDEX_CHARS) break;
      const node = textNodes[i];
      const text = String(node.nodeValue || '');
      if (!text) continue;
      const remaining = MAX_INDEX_CHARS - cursor;
      const slice = text.length > remaining ? text.slice(0, remaining) : text;
      const start = cursor;
      cursor += slice.length;
      segments.push({ node, start, end: cursor, text: slice });
      parts.push(slice);
    }
    return {
      rootEl,
      segments,
      fullText: parts.join(''),
      nodeMap: new Map(segments.map((s) => [s.node, s])),
      _normCache: null,
    };
  }

  function offsetToDomPoint(index, charOffset, preferEnd) {
    const segs = index.segments;
    if (!segs.length) return null;
    const total = index.fullText.length;
    const target = Math.max(0, Math.min(total, charOffset));

    let lo = 0;
    let hi = segs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const s = segs[mid];
      if (target < s.start) {
        hi = mid - 1;
      } else if (target > s.end) {
        lo = mid + 1;
      } else {
        if (target === s.end && !preferEnd && mid + 1 < segs.length && segs[mid + 1].start === target) {
          return { node: segs[mid + 1].node, offset: 0 };
        }
        if (target === s.start && preferEnd && mid > 0 && segs[mid - 1].end === target) {
          return { node: segs[mid - 1].node, offset: segs[mid - 1].text.length };
        }
        return { node: s.node, offset: target - s.start };
      }
    }
    const last = segs[segs.length - 1];
    return { node: last.node, offset: last.text.length };
  }

  function firstTextInside(node, nodeMap) {
    if (!node) return null;
    if (node.nodeType === 3) return nodeMap.get(node) || null;
    const kids = node.childNodes || [];
    for (let i = 0; i < kids.length; i++) {
      const hit = firstTextInside(kids[i], nodeMap);
      if (hit) return hit;
    }
    return null;
  }

  function lastTextInside(node, nodeMap) {
    if (!node) return null;
    if (node.nodeType === 3) return nodeMap.get(node) || null;
    const kids = node.childNodes || [];
    for (let i = kids.length - 1; i >= 0; i--) {
      const hit = lastTextInside(kids[i], nodeMap);
      if (hit) return hit;
    }
    return null;
  }

  function resolveBoundaryOffset(container, offset, isEnd, index) {
    if (!container) return -1;
    if (container.nodeType === 3) {
      const seg = index.nodeMap.get(container);
      if (!seg) return -1;
      return seg.start + Math.max(0, Math.min(seg.text.length, offset));
    }
    if (container.nodeType === 1) {
      const kids = container.childNodes || [];
      const clamped = Math.max(0, Math.min(kids.length, offset));
      if (!isEnd) {
        for (let i = clamped; i < kids.length; i++) {
          const hit = firstTextInside(kids[i], index.nodeMap);
          if (hit) return hit.start;
        }
        for (let i = clamped - 1; i >= 0; i--) {
          const hit = lastTextInside(kids[i], index.nodeMap);
          if (hit) return hit.end;
        }
      } else {
        for (let i = clamped - 1; i >= 0; i--) {
          const hit = lastTextInside(kids[i], index.nodeMap);
          if (hit) return hit.end;
        }
        for (let i = clamped; i < kids.length; i++) {
          const hit = firstTextInside(kids[i], index.nodeMap);
          if (hit) return hit.start;
        }
      }
    }
    return -1;
  }

  function detectCodeContext(range, rootEl) {
    try {
      const sEl = range.startContainer?.nodeType === 1 ? range.startContainer : range.startContainer?.parentElement;
      const eEl = range.endContainer?.nodeType === 1 ? range.endContainer : range.endContainer?.parentElement;
      const sPre = sEl?.closest?.('pre');
      const ePre = eEl?.closest?.('pre');
      if (!sPre || sPre !== ePre || (rootEl && !rootEl.contains?.(sPre))) return null;
      let lang = '';
      const codeEl = sPre.querySelector?.('code') || sEl?.closest?.('code');
      const cls = String(codeEl?.className || sPre.className || '');
      const m = cls.match(/(?:language|lang)-([a-z0-9_+#.-]+)/i);
      if (m?.[1]) lang = m[1].toLowerCase();
      if (!lang) {
        const attrLang = sPre.getAttribute?.('data-language') || codeEl?.getAttribute?.('data-language') || '';
        if (attrLang) lang = attrLang.trim().toLowerCase();
      }
      return { contextType: 'code', ...(lang ? { codeLang: lang } : {}) };
    } catch {
      return null;
    }
  }

  function readReactFiber(el) {
    if (!el || typeof el !== 'object') return null;
    try {
      const keys = Object.keys(el);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].startsWith('__reactFiber')) return el[keys[i]];
      }
    } catch {}
    return null;
  }

  function readTurnStepStartFromFiber(turnEl) {
    let f = readReactFiber(turnEl);
    for (let d = 0; d < 8 && f; d++) {
      const c = f.memoizedProps?.container;
      const start = c?.stepRange?.startIndex;
      if (Number.isInteger(start) && start >= 0) return start;
      f = f.return;
    }
    return -1;
  }

  function readNavigatorTurnsFromFiber(convView) {
    const nav = convView?.querySelector?.('[data-testid="conversation-navigator"]');
    if (!nav) return null;
    let f = readReactFiber(nav);
    for (let d = 0; d < 10 && f; d++) {
      const mp = f.memoizedProps;
      if (mp && Array.isArray(mp.turns) && mp.turns.length > 0) {
        return {
          turns: mp.turns,
          navigateTo: typeof mp.navigateTo === 'function' ? mp.navigateTo : null,
        };
      }
      f = f.return;
    }
    return null;
  }

  function detectAnchorContext(range, rootEl) {
    const out = {};
    try {
      const sEl = range.startContainer?.nodeType === 1 ? range.startContainer : range.startContainer?.parentElement;
      if (!sEl || !rootEl) return out;

      // 1. Detect if selection sits inside a collapsible/details panel
      if (sEl.closest?.('details, [data-testid="worked-for-collapsible"], [data-testid="step-plan-chip"]')) {
        out.insideCollapsible = true;
      }

      // 2. Locate enclosing turn container
      let turnEl = sEl.closest?.('[data-turn-index]') || null;
      if (turnEl) {
        const directIdx = Number(turnEl.getAttribute('data-turn-index'));
        if (Number.isInteger(directIdx) && directIdx >= 0) out.turnIndex = directIdx;
      }

      const convView = rootEl.closest?.('[data-testid="conversation-view"]') || rootEl;
      const listEl = rootEl.querySelector?.('.flex.flex-col.gap-y-3') || null;
      if (!turnEl && listEl && listEl.contains?.(sEl)) {
        let cur = sEl;
        while (cur && cur.parentElement && cur.parentElement !== listEl) {
          cur = cur.parentElement;
        }
        if (cur && cur.parentElement === listEl) turnEl = cur;
      }

      // 2a. Priority 1: Exact Antigravity React fiber stepRange.startIndex <-> navigator turns[] mapping
      // Works accurately at ANY scroll position (even in the middle of a 100-turn conversation)!
      const navData = readNavigatorTurnsFromFiber(convView);
      if (navData?.turns?.length) {
        out.turnTotal = navData.turns.length;
        const stepStart = turnEl ? readTurnStepStartFromFiber(turnEl) : -1;
        if (stepStart >= 0) {
          out.stepIndex = stepStart;
          if (out.turnIndex === undefined) {
            let matchedIdx = -1;
            for (let i = 0; i < navData.turns.length; i++) {
              const tStart = Number(navData.turns[i]?.startStepIndex);
              if (!Number.isInteger(tStart)) continue;
              if (tStart === stepStart) {
                matchedIdx = i;
                break;
              }
              if (tStart < stepStart) matchedIdx = i;
              else break;
            }
            if (matchedIdx >= 0) out.turnIndex = matchedIdx;
          }
        }
      }

      // 2b. Priority 2: Pure DOM fallback via conversation-navigator-turn maxTurnIdx - turnsAfter
      if (out.turnIndex === undefined && turnEl && listEl && convView) {
        const navTurns = convView.querySelectorAll?.('[data-testid="conversation-navigator-turn"][data-turn-index]');
        if (navTurns && navTurns.length > 0) {
          let maxTurnIdx = -1;
          for (let i = 0; i < navTurns.length; i++) {
            const v = Number(navTurns[i].getAttribute('data-turn-index'));
            if (Number.isInteger(v) && v > maxTurnIdx) maxTurnIdx = v;
          }
          if (maxTurnIdx >= 0) {
            if (out.turnTotal === undefined) out.turnTotal = maxTurnIdx + 1;
            const kids = Array.from(listEl.children || []);
            const myIdx = kids.indexOf(turnEl);
            if (myIdx >= 0) {
              let turnsAfter = 0;
              for (let j = myIdx + 1; j < kids.length; j++) {
                if (kids[j].querySelector?.('[data-testid="user-message"]')) turnsAfter += 1;
              }
              out.turnIndex = Math.max(0, maxTurnIdx - turnsAfter);
            }
          }
        }
      }

      // 3. Nearest preceding Markdown heading inside the same turn container
      const headingScope = turnEl || rootEl;
      const headings = headingScope.querySelectorAll?.('h1, h2, h3, h4');
      if (headings && headings.length > 0) {
        let nearest = '';
        for (let i = 0; i < headings.length; i++) {
          const h = headings[i];
          if (h.contains?.(sEl)) {
            nearest = String(h.textContent || '').replace(/\s+/g, ' ').trim();
            break;
          }
          if (typeof h.compareDocumentPosition === 'function') {
            const pos = h.compareDocumentPosition(sEl);
            if (pos & 4) {
              nearest = String(h.textContent || '').replace(/\s+/g, ' ').trim();
            } else if (pos & 2) {
              break;
            }
          }
        }
        if (nearest) out.sectionTitle = nearest.slice(0, 100);
      }
    } catch {}
    return out;
  }

  function captureAnchorFromRange(range, rootEl, existingIndex) {
    if (!range || !rootEl) return null;
    const index = existingIndex || buildTextIndex(rootEl);
    if (!index.segments.length) return null;

    let startOff = resolveBoundaryOffset(range.startContainer, range.startOffset, false, index);
    let endOff = resolveBoundaryOffset(range.endContainer, range.endOffset, true, index);
    if (startOff < 0 || endOff < 0 || endOff <= startOff) {
      // Fallback: search range.toString() directly if boundary landed outside indexed nodes.
      const fallbackExact = String(range.toString ? range.toString() : '').replace(/\u200B/g, '');
      if (!fallbackExact.trim()) return null;
      const pos = index.fullText.indexOf(fallbackExact);
      if (pos < 0) return null;
      startOff = pos;
      endOff = pos + fallbackExact.length;
    }

    // Trim leading/trailing pure whitespace from the captured range for crisp highlights.
    let rawExact = index.fullText.slice(startOff, endOff);
    const leadWs = rawExact.match(/^[\s\u200B]+/);
    if (leadWs) startOff += leadWs[0].length;
    rawExact = index.fullText.slice(startOff, endOff);
    const tailWs = rawExact.match(/[\s\u200B]+$/);
    if (tailWs) endOff -= tailWs[0].length;
    if (endOff <= startOff) return null;

    const exact = index.fullText.slice(startOff, endOff).replace(/\u200B/g, '');
    if (!exact.trim()) return null;

    const prefix = index.fullText.slice(Math.max(0, startOff - CONTEXT_LEN), startOff).replace(/\u200B/g, '');
    const suffix = index.fullText.slice(endOff, Math.min(index.fullText.length, endOff + CONTEXT_LEN)).replace(/\u200B/g, '');
    const codeCtx = detectCodeContext(range, rootEl);
    const navCtx = detectAnchorContext(range, rootEl);

    return {
      exact,
      prefix,
      suffix,
      textOffset: startOff,
      ...(codeCtx || {}),
      ...navCtx,
    };
  }

  function rightMatchScore(actualPrefix, expectedPrefix) {
    if (!expectedPrefix) return 0.5;
    const len = Math.min(actualPrefix.length, expectedPrefix.length);
    if (len === 0) return 0;
    let matched = 0;
    for (let i = 1; i <= len; i++) {
      if (actualPrefix[actualPrefix.length - i] === expectedPrefix[expectedPrefix.length - i]) {
        matched += 1;
      } else {
        break;
      }
    }
    return matched / expectedPrefix.length;
  }

  function leftMatchScore(actualSuffix, expectedSuffix) {
    if (!expectedSuffix) return 0.5;
    const len = Math.min(actualSuffix.length, expectedSuffix.length);
    if (len === 0) return 0;
    let matched = 0;
    for (let i = 0; i < len; i++) {
      if (actualSuffix[i] === expectedSuffix[i]) {
        matched += 1;
      } else {
        break;
      }
    }
    return matched / expectedSuffix.length;
  }

  function buildNormalizedStream(fullText) {
    let norm = '';
    const normToRaw = [];
    let prevWs = false;
    for (let i = 0; i < fullText.length; i++) {
      const ch = fullText[i];
      if (ch === '\u200B') continue;
      if (/\s/.test(ch)) {
        if (!prevWs) {
          norm += ' ';
          normToRaw.push(i);
          prevWs = true;
        }
      } else {
        norm += ch;
        normToRaw.push(i);
        prevWs = false;
      }
    }
    return { norm, normToRaw };
  }

  function findCandidateSpans(fullText, exact, indexObj = null) {
    const spans = [];
    if (!exact) return spans;
    let from = 0;
    while (from <= fullText.length - exact.length && spans.length < MAX_CANDIDATES) {
      const idx = fullText.indexOf(exact, from);
      if (idx < 0) break;
      spans.push({ start: idx, end: idx + exact.length });
      from = idx + Math.max(1, exact.length);
    }
    if (spans.length > 0) return spans;

    // Fallback: whitespace-collapsed matching (lazily cached ONCE per text index to avoid O(A*N) blowups!)
    const normExact = exact.replace(/\u200B/g, '').replace(/\s+/g, ' ').trim();
    if (!normExact) return spans;
    const normStream = indexObj
      ? indexObj._normCache || (indexObj._normCache = buildNormalizedStream(fullText))
      : buildNormalizedStream(fullText);
    const { norm, normToRaw } = normStream;
    let nFrom = 0;
    while (nFrom <= norm.length - normExact.length && spans.length < MAX_CANDIDATES) {
      const idx = norm.indexOf(normExact, nFrom);
      if (idx < 0) break;
      const rawStart = normToRaw[idx];
      const lastNormIdx = idx + normExact.length - 1;
      const rawEnd = (normToRaw[lastNormIdx] ?? rawStart) + 1;
      spans.push({ start: rawStart, end: rawEnd });
      nFrom = idx + Math.max(1, normExact.length);
    }
    return spans;
  }

  function resolveAnchorToSpan(anchor, index) {
    if (!anchor || !anchor.exact || !index || !index.fullText) return null;
    const candidates = findCandidateSpans(index.fullText, anchor.exact, index);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    const expectedPrefix = anchor.prefix || '';
    const expectedSuffix = anchor.suffix || '';
    const hasOffset = Number.isFinite(anchor.textOffset) && anchor.textOffset >= 0;

    let best = candidates[0];
    let bestScore = -1;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const actPrefix = index.fullText.slice(Math.max(0, c.start - CONTEXT_LEN), c.start);
      const actSuffix = index.fullText.slice(c.end, Math.min(index.fullText.length, c.end + CONTEXT_LEN));
      const pScore = rightMatchScore(actPrefix, expectedPrefix);
      const sScore = leftMatchScore(actSuffix, expectedSuffix);
      const oScore = hasOffset ? 1 / (1 + Math.abs(c.start - anchor.textOffset) / 300) : 0.5;
      const total = pScore * 0.45 + sScore * 0.45 + oScore * 0.1;
      if (total > bestScore) {
        bestScore = total;
        best = c;
      }
    }
    return best;
  }

  function resolveAnchorToRange(anchor, index, doc) {
    const span = resolveAnchorToSpan(anchor, index);
    if (!span) return null;
    const startPt = offsetToDomPoint(index, span.start, false);
    const endPt = offsetToDomPoint(index, span.end, true);
    if (!startPt || !endPt) return null;
    const d = doc || index.rootEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!d || typeof d.createRange !== 'function') return { startPt, endPt, span };
    try {
      const range = d.createRange();
      range.setStart(startPt.node, startPt.offset);
      range.setEnd(endPt.node, endPt.offset);
      return range;
    } catch {
      return null;
    }
  }

  function hitTestPoint(clientX, clientY, resolvedEntries) {
    const PAD = 3;
    for (let i = resolvedEntries.length - 1; i >= 0; i--) {
      const item = resolvedEntries[i];
      const range = item.range;
      if (!range || typeof range.getClientRects !== 'function') continue;
      let rects;
      try {
        rects = range.getClientRects();
      } catch {
        continue;
      }
      for (let r = 0; r < rects.length; r++) {
        const rect = rects[r];
        if (!rect || (rect.width === 0 && rect.height === 0)) continue;
        if (
          clientX >= rect.left - PAD &&
          clientX <= rect.right + PAD &&
          clientY >= rect.top - PAD &&
          clientY <= rect.bottom + PAD
        ) {
          return { annotation: item.annotation, range, rect };
        }
      }
    }
    return null;
  }

  const api = {
    CONTEXT_LEN,
    buildTextIndex,
    offsetToDomPoint,
    detectAnchorContext,
    captureAnchorFromRange,
    resolveAnchorToSpan,
    resolveAnchorToRange,
    hitTestPoint,
  };

  if (root) root.__agChatAnnotatorAnchor = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
