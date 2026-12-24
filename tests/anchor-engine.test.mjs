import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/client/anchor-engine.js';

const Anchor = globalThis.__agChatAnnotatorAnchor;

// Lightweight DOM tree mock for verifying cross-node capture & re-anchoring without external deps.
function mkEl(tagName, attrs = {}, children = []) {
  const el = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id: attrs.id || '',
    hidden: Boolean(attrs.hidden),
    open: attrs.open !== false,
    attrs,
    childNodes: [],
    parentNode: null,
    parentElement: null,
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? String(this.attrs[k]) : null;
    },
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.tagName.toLowerCase() === sel.toLowerCase()) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
  };
  for (const ch of children) {
    ch.parentNode = el;
    ch.parentElement = el;
    el.childNodes.push(ch);
  }
  return el;
}

function mkText(value) {
  return {
    nodeType: 3,
    nodeValue: String(value),
    parentNode: null,
    parentElement: null,
  };
}

test('captures and re-anchors across mixed bold/code inline nodes', () => {
  const t1 = mkText('在新客里，');
  const code1 = mkEl('code', {}, [mkText('11')]);
  const t2 = mkText(' 组把单开 ');
  const code2 = mkEl('code', {}, [mkText('L1')]);
  const t3 = mkText(' 的客单打掉了，这是一个清晰结论。');
  const p = mkEl('p', {}, [t1, code1, t2, code2, t3]);
  const ignoredPortal = mkEl('div', { id: 'ag-chat-annotator-portal' }, [mkText('11 组把单开 L1')]);
  const conv = mkEl('div', { 'data-testid': 'conversation-view' }, [p, ignoredPortal]);

  const idx = Anchor.buildTextIndex(conv);
  assert.ok(!idx.fullText.includes('11 组把单开 L1 的客单打掉了，这是一个清晰结论。11'));

  // Select across t1 -> code1 -> t2 -> code2 -> t3
  const mockRange = {
    startContainer: code1.childNodes[0],
    startOffset: 0,
    endContainer: t3,
    endOffset: 7,
  };
  const anchor = Anchor.captureAnchorFromRange(mockRange, conv, idx);
  assert.equal(anchor.exact, '11 组把单开 L1 的客单打掉了');
  assert.equal(anchor.prefix, '在新客里，');
  assert.equal(anchor.suffix, '，这是一个清晰结论。');

  // Simulate React re-render creating brand new DOM nodes with identical text
  const freshConv = mkEl('div', { 'data-testid': 'conversation-view' }, [
    mkEl('p', {}, [
      mkText('在新客里，'),
      mkEl('code', {}, [mkText('11')]),
      mkText(' 组把单开 '),
      mkEl('code', {}, [mkText('L1')]),
      mkText(' 的客单打掉了，这是一个清晰结论。'),
    ]),
  ]);
  const freshIdx = Anchor.buildTextIndex(freshConv);
  const resolved = Anchor.resolveAnchorToRange(anchor, freshIdx, null);
  assert.ok(resolved);
  assert.equal(resolved.startPt.node.nodeValue, '11');
  assert.equal(resolved.startPt.offset, 0);
  assert.equal(resolved.endPt.node.nodeValue, ' 的客单打掉了，这是一个清晰结论。');
  assert.equal(resolved.endPt.offset, 7);
});

test('disambiguates duplicate exact quotes using prefix, suffix, and offset', () => {
  const conv = mkEl('div', { 'data-testid': 'conversation-view' }, [
    mkEl('p', {}, [mkText('第一段：这里提到核心结论需要进一步验证，这是旧客的表现。')]),
    mkEl('p', {}, [mkText('第二段：这里提到核心结论需要进一步验证，这是新客的爆发。')]),
  ]);
  const idx = Anchor.buildTextIndex(conv);
  const secondNode = conv.childNodes[1].childNodes[0];
  const anchor = Anchor.captureAnchorFromRange(
    { startContainer: secondNode, startOffset: 8, endContainer: secondNode, endOffset: 18 },
    conv,
    idx
  );
  assert.equal(anchor.exact, '核心结论需要进一步验');

  const resolved = Anchor.resolveAnchorToRange(anchor, idx, null);
  assert.equal(resolved.startPt.node, secondNode);
  assert.equal(resolved.startPt.offset, 8);
});

test('whitespace-normalized fallback recovers anchor after minor formatting shift', () => {
  const text = '新客走 L1，\n老客走 L5。';
  const original = mkEl('div', {}, [mkEl('p', {}, [mkText(text)])]);
  const idx1 = Anchor.buildTextIndex(original);
  const anchor = Anchor.captureAnchorFromRange(
    { startContainer: original.childNodes[0].childNodes[0], startOffset: 0, endContainer: original.childNodes[0].childNodes[0], endOffset: text.length },
    original,
    idx1
  );

  // Re-rendered with collapsed spaces instead of newline
  const shifted = mkEl('div', {}, [mkEl('p', {}, [mkText('前言：新客走 L1，   老客走 L5。结语')])]);
  const idx2 = Anchor.buildTextIndex(shifted);
  const span = Anchor.resolveAnchorToSpan(anchor, idx2);
  assert.ok(span);
  assert.equal(idx2.fullText.slice(span.start, span.end), '新客走 L1，   老客走 L5。');
});

test('captures fenced code block language metadata when selecting inside pre>code', () => {
  const codeText = mkText('const timeoutMs = 3000;');
  const codeEl = mkEl('code', { class: 'language-ts' }, [codeText]);
  codeEl.className = 'language-ts';
  const preEl = mkEl('pre', {}, [codeEl]);
  preEl.querySelector = (sel) => (sel === 'code' ? codeEl : null);
  const conv = mkEl('div', { 'data-testid': 'conversation-view' }, [preEl]);

  const idx = Anchor.buildTextIndex(conv);
  const anchor = Anchor.captureAnchorFromRange(
    { startContainer: codeText, startOffset: 0, endContainer: codeText, endOffset: codeText.nodeValue.length },
    conv,
    idx
  );
  assert.equal(anchor.contextType, 'code');
  assert.equal(anchor.codeLang, 'ts');
  assert.equal(anchor.exact, 'const timeoutMs = 3000;');
});
