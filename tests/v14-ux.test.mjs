import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

test('v1.4.0 UX & stability: streaming O(1) skip, 1-4 hotkeys, code-block quoting, undo toast, hover preview, cross-conv quote pull', async () => {
  const chrome = findChromeExecutable();
  if (!chrome) return;

  const tmpDir = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');
  fs.mkdirSync(tmpDir, { recursive: true });
  const htmlPath = path.join(tmpDir, 'verify-v14.html');
  const pngPath = path.join(tmpDir, 'verify-v14.png');
  const bundle = buildClientBundle();

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>v1.4.0 Verification</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #ffffff; color: #18181b; display: flex; height: 100vh; overflow: hidden; }
  .sidebar { width: 220px; border-right: 1px solid rgba(15,23,42,0.08); background: #f8fafc; padding: 16px 12px; }
  .main { flex: 1; display: flex; flex-direction: column; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 48px 92px 170px; max-width: 920px; margin: 0 auto; line-height: 1.75; font-size: 15px; }
  pre { background: #f4f6fa; border: 1px solid rgba(15,23,42,0.08); border-radius: 10px; padding: 12px 14px; font-family: ui-monospace, Menlo, monospace; font-size: 13px; line-height: 1.6; overflow-x: auto; }
  [data-testid="agent-input-box"] { position: fixed; left: 220px; right: 372px; bottom: 18px; display: flex; justify-content: center; }
  .composer-inner { width: min(680px, calc(100% - 36px)); border-radius: 14px; padding: 12px 14px; background: #ffffff; border: 1px solid rgba(15,23,42,0.14); box-shadow: 0 8px 24px rgba(15,23,42,0.06); }
  [data-lexical-editor="true"] { min-height: 58px; outline: none; font-size: 13px; line-height: 1.7; }
  .lex-para { margin: 0 0 6px; }
  [data-testid="quote-scope-pill"] { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; margin-right: 4px; border-radius: 6px; background: rgba(56, 130, 246, 0.12); border: 1px solid rgba(56, 130, 246, 0.28); color: #2563eb; font-size: 12px; font-weight: 500; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-v14-cur">API 超时改造评审</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-v14-cur">
      <h3>一、服务端超时与限流代码</h3>
      <pre><code class="language-ts" id="code-block">export async function fetchOrder(id: string) {
  const res = await fetch('/api/orders/' + id);
  return res.json();
}</code></pre>
      <p id="p-summary">上线前需要给下游订单接口补齐 3 秒超时与降级兜底，避免慢查询拖垮主链路。</p>
      <div id="stream-box"></div>
    </div>
    <div data-testid="agent-input-box">
      <div class="composer-inner">
        <div contenteditable="true" data-lexical-editor="true" id="lex-editor"></div>
      </div>
    </div>
  </main>
  <script>
    localStorage.clear();
    (function setupLex() {
      const ed = document.getElementById('lex-editor');
      let seq = 1;
      const nodeMap = new Map();
      class MockText { constructor(t){ this.__key='t'+(seq++); this.text=t; this.type='text'; nodeMap.set(this.__key,this);} getKey(){return this.__key;} selectEnd(){} }
      class MockMention { constructor(j){ this.__key='m'+(seq++); this.json=j; this.type='contextScopeItemMention'; nodeMap.set(this.__key,this);} static importJSON(j){return new MockMention(j);} getKey(){return this.__key;} }
      class MockParagraph { constructor(){ this.__key='p'+(seq++); this.children=[]; this.type='paragraph'; nodeMap.set(this.__key,this);} getWritable(){return this;} getChildren(){return this.children;} append(...n){this.children.push(...n);} }
      const rootNode = { children:[new MockParagraph()], getWritable(){return this;}, getChildren(){return this.children;}, append(p){this.children.push(p);} };
      nodeMap.set('root', rootNode);
      function render() {
        ed.textContent = '';
        for (const p of rootNode.children) {
          const d = document.createElement('div'); d.className = 'lex-para';
          for (const ch of p.children) {
            if (ch.type === 'contextScopeItemMention') {
              const payload = JSON.parse(ch.json.data.data);
              const pill = document.createElement('span'); pill.setAttribute('data-testid','quote-scope-pill');
              pill.textContent = '❝ Quote · ' + payload.textBlock.content.replace(/\\n+/g,' ').slice(0,30) + '…';
              d.appendChild(pill);
            } else d.appendChild(document.createTextNode(ch.text));
          }
          ed.appendChild(d);
        }
      }
      const state = { _nodeMap: nodeMap };
      ed.__lexicalEditor = {
        _nodes: new Map([['contextScopeItemMention',{klass:MockMention}],['text',{klass:MockText}],['paragraph',{klass:MockParagraph}]]),
        _editorState: state, getEditorState: () => state,
        update(fn){ fn(); render(); },
      };
      window.__lexMentions = () => Array.from(nodeMap.values()).filter(n => n.type==='contextScopeItemMention').map(n => JSON.parse(n.json.data.data));
    })();

    // Seed another conversation for cross-conversation search & native Quote pull
    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-yesterday': {
        conversationId: 'conv-yesterday',
        conversationTitle: '昨日压测复盘',
        updatedAt: now,
        annotations: [{
          id: 'ann_prev',
          color: 'amber',
          anchor: { exact: '订单接口 P99 超时阈值建议定为 3000ms' },
          comments: [{ id: 'c_prev', body: '已与网关组对齐', author: 'user', createdAt: now, updatedAt: now }],
          resolved: false,
          createdAt: now,
          updatedAt: now,
        }],
      },
      'conv-v14-cur': {
        conversationId: 'conv-v14-cur',
        conversationTitle: 'API 超时改造评审',
        updatedAt: now,
        annotations: [{
          id: 'ann_cur1',
          color: 'sage',
          anchor: { exact: '上线前需要给下游订单接口补齐 3 秒超时与降级兜底' },
          comments: [{ id: 'c_cur1', body: '已确认纳入本次发布清单', author: 'user', createdAt: now, updatedAt: now }],
          resolved: true,
          createdAt: now,
          updatedAt: now,
        }],
      },
    }));

    ${bundle}

    (async function run() {
      await new Promise(r => setTimeout(r, 80));
      // Switch to manual toolbar mode to test bare key "4" on selection
      window.__agChatAnnotator.updateSettings({ autoHighlight: false });

      // 1. Streaming O(1) stability check: append 15 rapid token chunks while existing highlight is alive
      const runsBeforeStream = window.__agChatAnnotator.getState().reanchorRuns;
      const streamBox = document.getElementById('stream-box');
      for (let i = 0; i < 15; i++) {
        const sp = document.createElement('span');
        sp.textContent = '流式输出片段' + i + ' ';
        streamBox.appendChild(sp);
      }
      await new Promise(r => setTimeout(r, 500));
      const runsAfterStream = window.__agChatAnnotator.getState().reanchorRuns;

      // 2. Developer workflow: select inside <pre><code class="language-ts"> and press bare key "4" (coral/问题)!
      const codeNode = document.getElementById('code-block').firstChild;
      const rCode = document.createRange();
      const idx = codeNode.nodeValue.indexOf('const res');
      rCode.setStart(codeNode, idx);
      rCode.setEnd(codeNode, idx + 44);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rCode);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 80));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '4', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 80));

      // Verify code annotation was captured and sent as fenced ts code inside native Quote pill!
      window.__agChatAnnotator.toggleDrawer(true);
      await new Promise(r => setTimeout(r, 60));
      const sendButtons = document.querySelectorAll('.ag-ann-card .ag-ann-icon-btn[title*="Quote"]');
      if (sendButtons[1]) sendButtons[1].click();
      await new Promise(r => setTimeout(r, 60));

      // 3. Test Clear Resolved + 6s Undo Toast!
      const clearBtn = document.querySelector('.ag-ann-clear-btn');
      const hadClearBtn = Boolean(clearBtn);
      clearBtn?.click();
      await new Promise(r => setTimeout(r, 60));
      const countAfterClear = window.__agChatAnnotator.getState().count;
      const undoBtn = document.querySelector('.ag-ann-toast-undo');
      const hadUndoBtn = Boolean(undoBtn);
      undoBtn?.click();
      await new Promise(r => setTimeout(r, 60));
      const countAfterUndo = window.__agChatAnnotator.getState().count;

      // 4. Switch scope to "全部项目" and pull yesterday's highlight into today's composer!
      const scopeBtns = document.querySelectorAll('.ag-ann-scope-btn');
      scopeBtns[2]?.click(); // 全部项目
      await new Promise(r => setTimeout(r, 100));
      const globalPull = document.querySelector('.ag-ann-card .ag-ann-icon-btn[title*="当前输入框"]');
      globalPull?.click();
      await new Promise(r => setTimeout(r, 60));

      // Switch back to 当前会话 + test zero-click hover preview directly over highlighted prose text
      scopeBtns[0]?.click();
      await new Promise(r => setTimeout(r, 80));
      const pSum = document.getElementById('p-summary');
      const pRect = pSum.getBoundingClientRect();
      pSum.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: pRect.left + 40, clientY: pRect.top + 10 }));
      await new Promise(r => setTimeout(r, 320));

      const mentions = window.__lexMentions();
      const composerText = document.getElementById('lex-editor').textContent || '';
      const report = {
        streamingSkippedFullReanchor: runsAfterStream === runsBeforeStream,
        hotkeyCreatedCodeCard: Boolean(document.querySelector('.ag-ann-card-quote[data-code="1"]')),
        codeQuoteHasRawCode: mentions.some(m => m.textBlock.content.includes("const res = await fetch('/api/orders/' + id)")),
        crossConvQuotePulled:
          mentions.some(m => m.textBlock.content.includes('订单接口 P99 超时阈值建议定为 3000ms')) &&
          composerText.includes('[昨日压测复盘]'),
        hadClearBtn,
        countAfterClear,
        hadUndoBtn,
        countAfterUndo,
        hoverTipVisible: Boolean(document.querySelector('.ag-ann-hover-tip')),
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      };
      document.title = 'V14_OK:' + JSON.stringify(report);
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');

  const dumpOut = await new Promise((resolve, reject) => {
    const c = spawn(chrome, ['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    c.stdout.on('data', (d) => (out += String(d)));
    c.on('error', reject);
    c.on('close', () => resolve(out));
  });

  await new Promise((resolve, reject) => {
    const c = spawn(chrome, ['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngPath}`, toFileUrl(htmlPath)], { stdio: ['ignore', 'pipe', 'pipe'] });
    c.on('error', reject);
    c.on('close', () => resolve());
  });

  const m = dumpOut.match(/<title>V14_OK:([^<]+)<\/title>/);
  assert.ok(m, 'v1.4.0 headless Chrome test should emit V14_OK report');
  const report = JSON.parse(m[1]);
  assert.equal(report.streamingSkippedFullReanchor, true, 'streaming mutations must not trigger full DOM re-anchor when ranges stay live');
  assert.equal(report.hotkeyCreatedCodeCard, true, 'pressing bare key 4 on code selection should create monospace code card');
  assert.equal(report.codeQuoteHasRawCode, true, 'code highlight quoted to native Quote pill must preserve pure raw code for accurate jumping');
  assert.equal(report.crossConvQuotePulled, true, 'cross-conversation Quote pull must keep pure quote in pill and tag source conv in trailing text');
  assert.equal(report.hadClearBtn, true);
  assert.equal(report.countAfterClear, 1);
  assert.equal(report.hadUndoBtn, true);
  assert.equal(report.countAfterUndo, 2);
  assert.equal(report.hoverTipVisible, true);
  assert.equal(report.docOverflowX, 0);
});
