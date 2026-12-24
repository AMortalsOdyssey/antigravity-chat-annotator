import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

test('reuses native Lexical Quote pills (contextScopeItemMention), supports batch send, and mirrors native Quote ⌘L clicks in Chromium', async () => {
  const chrome = findChromeExecutable();
  if (!chrome) {
    return; // Skip Chromium check if Chrome is not installed
  }

  const tmpDir = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');
  fs.mkdirSync(tmpDir, { recursive: true });
  const htmlPath = path.join(tmpDir, 'verify-native-quote.html');
  const pngPath = path.join(tmpDir, 'verify-native-quote.png');
  const bundle = buildClientBundle();

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="dark" class="dark">
<head>
<meta charset="utf-8" />
<title>Native Quote Integration Verify</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #0e0e11; color: #f1f5f9; display: flex; height: 100vh; overflow: hidden; }
  .sidebar { width: 220px; border-right: 1px solid rgba(255,255,255,0.08); background: #09090b; padding: 16px 12px; }
  .main { flex: 1; display: flex; flex-direction: column; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 48px 92px 170px; max-width: 920px; margin: 0 auto; line-height: 1.75; font-size: 15px; }
  code { font-family: ui-monospace, Menlo, monospace; font-size: 13px; padding: 2px 6px; border-radius: 5px; background: rgba(255,255,255,0.09); }
  .native-popover { position: fixed; display: inline-flex; background: #1e2028; border: 1px solid rgba(255,255,255,0.14); border-radius: 8px; overflow: hidden; z-index: 50; }
  .native-popover button { border: none; background: transparent; color: #e5e7eb; padding: 6px 11px; font-size: 12.5px; cursor: pointer; }
  [data-testid="agent-input-box"] { position: fixed; left: 220px; right: 372px; bottom: 18px; display: flex; justify-content: center; }
  .composer-inner { width: min(680px, calc(100% - 36px)); border-radius: 14px; padding: 12px 14px; background: #16181e; border: 1px solid rgba(255,255,255,0.12); }
  [data-lexical-editor="true"] { min-height: 64px; outline: none; font-size: 13.5px; line-height: 1.7; }
  .lex-para { margin: 0 0 6px; }
  [data-testid="quote-scope-pill"] { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; margin-right: 4px; border-radius: 6px; background: rgba(94, 160, 255, 0.16); border: 1px solid rgba(94, 160, 255, 0.32); color: #93c5fd; font-size: 12px; font-weight: 500; vertical-align: baseline; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-quote-reuse">原生 Quote 复用测试</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-quote-reuse">
      <h3>核心结论复盘</h3>
      <p id="p1">新客里只开 <code>L1</code> 全面第一，付费率达到 <code>12.82%</code>。</p>
      <p id="p2"><strong>新客/冷启走 L1，有热聊历史的老客走 L5，不再让两套打分同时叠在同一个人身上。</strong></p>
      <p id="p3">点击原生 Quote 按钮时，本段文字会被自动留痕高亮为浅蓝色。</p>
      <div class="native-popover selection-quote-popup" data-ag-ann-ignore="1" style="left: 440px; top: 226px;">
        <button type="button" data-testid="selection-quote-button">Quote ⌘L</button>
      </div>
    </div>
    <div data-testid="agent-input-box">
      <div class="composer-inner">
        <div contenteditable="true" data-lexical-editor="true" id="lex-editor"></div>
      </div>
    </div>
  </main>
  <script>
    localStorage.clear();
    // Wire up an authentic minimal Lexical mock matching Antigravity's contextScopeItemMention contract.
    (function setupMockLexical() {
      const ed = document.getElementById('lex-editor');
      let keySeq = 1;
      const nodeMap = new Map();
      class MockText {
        constructor(t) { this.__key = 't' + (keySeq++); this.text = t; this.type = 'text'; nodeMap.set(this.__key, this); }
        getKey() { return this.__key; }
        selectEnd() {}
      }
      class MockMention {
        constructor(json) { this.__key = 'm' + (keySeq++); this.json = json; this.type = 'contextScopeItemMention'; nodeMap.set(this.__key, this); }
        static importJSON(json) { return new MockMention(json); }
        getKey() { return this.__key; }
      }
      class MockParagraph {
        constructor() { this.__key = 'p' + (keySeq++); this.children = []; this.type = 'paragraph'; nodeMap.set(this.__key, this); }
        getWritable() { return this; }
        getChildren() { return this.children; }
        append(...nodes) { this.children.push(...nodes); }
      }
      const rootNode = {
        children: [new MockParagraph()],
        getWritable() { return this; },
        getChildren() { return this.children; },
        append(p) { this.children.push(p); },
      };
      nodeMap.set('root', rootNode);

      function renderLexDom() {
        ed.textContent = '';
        for (const p of rootNode.children) {
          const div = document.createElement('div');
          div.className = 'lex-para';
          for (const ch of p.children) {
            if (ch.type === 'contextScopeItemMention') {
              const payload = JSON.parse(ch.json.data.data);
              const pill = document.createElement('span');
              pill.setAttribute('data-testid', 'quote-scope-pill');
              const preview = payload.textBlock.content.replace(/\\n+/g, ' ').slice(0, 26);
              pill.textContent = '❝ Quote · ' + preview + '…';
              div.appendChild(pill);
            } else {
              div.appendChild(document.createTextNode(ch.text));
            }
          }
          ed.appendChild(div);
        }
      }

      const nodes = new Map([
        ['contextScopeItemMention', { klass: MockMention }],
        ['text', { klass: MockText }],
        ['paragraph', { klass: MockParagraph }],
      ]);
      const state = { _nodeMap: nodeMap };
      ed.__lexicalEditor = {
        _nodes: nodes,
        _editorState: state,
        getEditorState: () => state,
        update(fn) {
          fn();
          renderLexDom();
        },
      };
      window.__lexCapturedMentions = () =>
        Array.from(nodeMap.values())
          .filter((n) => n.type === 'contextScopeItemMention')
          .map((n) => JSON.parse(n.json.data.data));
    })();

    ${bundle}

    (async function run() {
      const conv = document.querySelector('[data-testid="conversation-view"]');

      // 1. Create an annotation with comment, then reuse native Quote pill via batch send
      const p2 = document.getElementById('p2').firstChild.firstChild;
      const r2 = document.createRange();
      r2.setStart(p2, 0);
      r2.setEnd(p2, p2.nodeValue.length);
      const a2 = window.__agChatAnnotatorAnchor.captureAnchorFromRange(r2, conv);

      const now = new Date().toISOString();
      localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
        'conv-quote-reuse': {
          conversationId: 'conv-quote-reuse',
          conversationTitle: '原生 Quote 复用测试',
          updatedAt: now,
          annotations: [{
            id: 'ann_q1',
            color: 'amber',
            anchor: a2,
            comments: [{ id: 'c1', body: '确认明天满 48h 数据后按此定案', author: 'user', createdAt: now, updatedAt: now }],
            resolved: false,
            createdAt: now,
            updatedAt: now,
          }],
        },
      }));
      await window.__agChatAnnotator.syncConversation(true);
      // Explicitly opt into syncNativeQuote=true & manual toolbar to verify the opt-in mirror feature
      window.__agChatAnnotator.updateSettings({ autoHighlight: false, syncNativeQuote: true });

      // 2. Test native Quote ⌘L click mirroring (select p3, trigger mousedown on official selection-quote-button)
      const p3 = document.getElementById('p3').firstChild;
      const r3 = document.createRange();
      r3.setStart(p3, 0);
      r3.setEnd(p3, 18);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r3);
      const nativeBtn = document.querySelector('[data-testid="selection-quote-button"]');
      nativeBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      // Trigger twice to verify deduplication!
      nativeBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      // Mirroring is intentionally deferred 180ms so native Quote click runs completely untouched
      await new Promise((r) => setTimeout(r, 260));

      // 3. Open drawer and click "引用给 Agent (2)" -> should insert 2 native Quote pills into Lexical composer!
      window.__agChatAnnotator.toggleDrawer(true);
      await new Promise((r) => setTimeout(r, 80));
      document.querySelector('.ag-ann-drawer-foot .ag-ann-btn-primary').click();
      await new Promise((r) => setTimeout(r, 120));

      // 4. Also open New Comment Popover on p1 to visually inspect dual buttons ("仅保存" + "保存并引用")
      const p1 = document.getElementById('p1');
      const r1 = document.createRange();
      r1.setStart(p1.firstChild, 0);
      r1.setEnd(p1.childNodes[2], 6);
      sel.removeAllRanges();
      sel.addRange(r1);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 80));
      // Press 'c' while Quick-Mark pill is visible to open the new-comment popover
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 100));

      const mentions = window.__lexCapturedMentions();
      const report = {
        totalAnnotations: window.__agChatAnnotator.getState().count,
        nativeQuotePillsInDom: document.querySelectorAll('[data-testid="quote-scope-pill"]').length,
        mentionCount: mentions.length,
        firstMentionLabel: mentions[0]?.textBlock?.label,
        firstMentionIsPureRawQuote: mentions[0]?.textBlock?.content === a2.exact,
        firstMentionHasNoPrefixTag: !String(mentions[0]?.textBlock?.content || '').includes('[重点]'),
        composerHasComment: document.getElementById('lex-editor').textContent.includes('确认明天满 48h'),
        popoverDualButtons: document.querySelectorAll('.ag-ann-form-btns button').length,
        quoteSyncEnabled: window.__agChatAnnotator.getState().settings.syncNativeQuote,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      };
      document.title = 'QUOTE_OK:' + JSON.stringify(report);
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');

  const dumpOut = await new Promise((resolve, reject) => {
    const child = spawn(
      chrome,
      ['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3000', '--dump-dom', toFileUrl(htmlPath)],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '';
    child.stdout.on('data', (d) => (out += String(d)));
    child.on('error', reject);
    child.on('close', () => resolve(out));
  });

  await new Promise((resolve, reject) => {
    const child = spawn(
      chrome,
      ['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3000', `--screenshot=${pngPath}`, toFileUrl(htmlPath)],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
    child.on('error', reject);
    child.on('close', () => resolve());
  });

  const m = dumpOut.match(/<title>QUOTE_OK:([^<]+)<\/title>/);
  assert.ok(m, 'headless Chrome verification should emit QUOTE_OK report');
  const report = JSON.parse(m[1]);
  assert.equal(report.totalAnnotations, 2, 'should have 1 seeded + 1 deduplicated native Quote mirror');
  assert.equal(report.nativeQuotePillsInDom, 2, 'should insert 2 official quote-scope-pill nodes');
  assert.equal(report.mentionCount, 2);
  assert.equal(report.firstMentionLabel, 'Quote');
  assert.equal(report.firstMentionIsPureRawQuote, true, 'textBlock.content must stay pure raw quote so Quote jump matches DOM');
  assert.equal(report.firstMentionHasNoPrefixTag, true, 'must never pollute textBlock.content with [重点] prefix');
  assert.equal(report.composerHasComment, true);
  assert.equal(report.popoverDualButtons, 2);
  assert.equal(report.quoteSyncEnabled, true);
  assert.equal(report.docOverflowX, 0);
});
