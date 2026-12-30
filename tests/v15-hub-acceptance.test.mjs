import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CHROME = findChromeExecutable();
const SCRATCH = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');
const HUB_HTML_PATH = path.resolve(__dirname, '..', 'src', 'mcp-app', 'hub.html');

function runChrome(args) {
  return new Promise((resolve, reject) => {
    const c = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    c.stdout.on('data', (d) => (stdout += String(d)));
    c.stderr.on('data', (d) => (stderr += String(d)));
    c.on('error', reject);
    c.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

test('v1.5.0 Plan A acceptance: Drawer current-conv P0, project/conv filters, Wide Hub, and cross-conv soft jump', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'v15-plan-a.html');
  const pngHub = path.join(SCRATCH, 'v15-hub-dark-1440.png');
  const pngDrawer = path.join(SCRATCH, 'v15-drawer-light-1440.png');

  function makePage(theme, mode) {
    const isDark = theme === 'dark';
    return `<!doctype html>
<html lang="zh-CN" data-theme="${theme}" class="${theme}">
<head>
<meta charset="utf-8" />
<title>v1.5.0 Plan A Acceptance</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: ${isDark ? '#0e0e11' : '#ffffff'}; color: ${isDark ? '#f1f5f9' : '#18181b'}; display: flex; height: 100vh; overflow: hidden; }
  aside.sidebar { width: 240px; border-right: 1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}; background: ${isDark ? '#09090b' : '#f8fafc'}; padding: 14px 10px; display: flex; flex-direction: column; gap: 6px; }
  .proj-hd { font-size: 11px; font-weight: 600; color: #64748b; padding: 6px 8px 2px; }
  .row { padding: 7px 10px; border-radius: 8px; font-size: 12.5px; cursor: pointer; }
  .row[data-selected="true"] { background: ${isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.07)'}; font-weight: 600; }
  main.main { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 48px 92px 150px; max-width: 920px; margin: 0 auto; line-height: 1.75; font-size: 15px; }
  pre { background: ${isDark ? '#16181f' : '#f4f6fa'}; border-radius: 10px; padding: 12px 14px; font-family: ui-monospace, Menlo, monospace; font-size: 13px; }
  [data-testid="agent-input-box"] { position: fixed; left: 240px; right: 0; bottom: 18px; display: flex; justify-content: center; pointer-events: none; }
  .composer-inner { pointer-events: auto; width: min(680px, calc(100% - 48px)); border-radius: 14px; padding: 12px 14px; background: ${isDark ? '#16181e' : '#ffffff'}; border: 1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.14)'}; }
  [contenteditable="true"] { min-height: 32px; outline: none; font-size: 13px; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-project-id="proj-demo" data-project-name="DemoApp">
      <div class="proj-hd">DemoApp</div>
      <div class="row" data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-k1">L1/L5 实验复盘</div>
      <div class="row" data-testid="conversation-row-sidebar" data-selected="false" data-cascade-id="conv-k2">创角延迟排查</div>
    </div>
    <div data-project-id="proj-tools" data-project-name="个人效率工具">
      <div class="proj-hd">个人效率工具</div>
      <div class="row" data-testid="conversation-row-sidebar" data-selected="false" data-cascade-id="conv-t1">Antigravity 批注插件</div>
    </div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-k1" data-project-id="proj-demo" data-project-name="DemoApp">
      <h3 id="conv-heading">L1/L5 实验复盘</h3>
      <p id="conv-body">新客/冷启走 L1，有热聊历史的老客走 L5，不再让两套打分同时叠在同一个人身上。单开 L1 付费率 12.82% 全面领先。</p>
    </div>
    <div data-testid="agent-input-box"><div class="composer-inner"><div contenteditable="true" id="mock-ed"></div></div></div>
  </main>
  <script>
    localStorage.clear();
    // Simulate Antigravity sidebar row click switching the active conversation view!
    const convContents = {
      'conv-k1': { title: 'L1/L5 实验复盘', pid: 'proj-demo', pname: 'DemoApp', body: '新客/冷启走 L1，有热聊历史的老客走 L5，不再让两套打分同时叠在同一个人身上。单开 L1 付费率 12.82% 全面领先。' },
      'conv-k2': { title: '创角延迟排查', pid: 'proj-demo', pname: 'DemoApp', body: '定位到头像上传串行等待导致 P95 增加 1.8 秒，改为并发上传后恢复正常。' },
      'conv-t1': { title: 'Antigravity 批注插件', pid: 'proj-tools', pname: '个人效率工具', body: '使用 CSS.highlights 零 DOM 侵入方案，并通过原生 Quote 胶囊闭环反馈。' },
    };
    document.querySelectorAll('[data-testid="conversation-row-sidebar"]').forEach((row) => {
      row.addEventListener('click', () => {
        const cid = row.getAttribute('data-cascade-id');
        document.querySelectorAll('[data-testid="conversation-row-sidebar"]').forEach((r) => r.setAttribute('data-selected', r === row ? 'true' : 'false'));
        const cv = document.querySelector('[data-testid="conversation-view"]');
        const meta = convContents[cid];
        cv.setAttribute('data-cascade-id', cid);
        cv.setAttribute('data-project-id', meta.pid);
        cv.setAttribute('data-project-name', meta.pname);
        document.getElementById('conv-heading').textContent = meta.title;
        document.getElementById('conv-body').textContent = meta.body;
      });
    });

    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-k1': {
        conversationId: 'conv-k1', conversationTitle: 'L1/L5 实验复盘', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'a1', color: 'amber', anchor: { exact: '新客/冷启走 L1，有热聊历史的老客走 L5' }, comments: [{ id: 'c1', body: '48h 样本满后正式定案', author: 'user', createdAt: now, updatedAt: now }], resolved: false, createdAt: now, updatedAt: now },
          { id: 'a2', color: 'sage', anchor: { exact: '单开 L1 付费率 12.82%' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
      'conv-k2': {
        conversationId: 'conv-k2', conversationTitle: '创角延迟排查', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'a3', color: 'coral', anchor: { exact: '头像上传串行等待导致 P95 增加 1.8 秒' }, comments: [{ id: 'c3', body: '上线前补压测验证', author: 'user', createdAt: now, updatedAt: now }], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
      'conv-t1': {
        conversationId: 'conv-t1', conversationTitle: 'Antigravity 批注插件', projectId: 'proj-tools', projectName: '个人效率工具', updatedAt: now,
        annotations: [
          { id: 'a4', color: 'cobalt', anchor: { exact: 'CSS.highlights 零 DOM 侵入方案', contextType: 'code', codeLang: 'ts' }, comments: [], resolved: true, createdAt: now, updatedAt: now },
        ],
      },
    }));

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 80));

      // 1. Open drawer -> verify P0 default is current conversation (conv) with 2 annotations and NO select-row clutter!
      window.__agChatAnnotator.toggleDrawer(true);
      await new Promise(r => setTimeout(r, 60));
      const p0Scope = window.__agChatAnnotator.getState().activeScope;
      const selectRow = document.querySelector('.ag-ann-select-row');
      const p0HasSelect = Boolean(selectRow && getComputedStyle(selectRow).display !== 'none');
      const p0CardCount = document.querySelectorAll('.ag-ann-drawer .ag-ann-card').length;

      // 2. Click "仅高亮" tab -> should filter to 1 highlight-only item in current conv
      const tabs = document.querySelectorAll('.ag-ann-drawer .ag-ann-tab');
      tabs[2]?.click(); // 仅高亮
      await new Promise(r => setTimeout(r, 60));
      const highlightsOnlyCount = document.querySelectorAll('.ag-ann-drawer .ag-ann-card').length;
      tabs[0]?.click(); // back to 全部
      await new Promise(r => setTimeout(r, 60));

      // 3. Switch scope to "当前项目" -> shows DemoApp's 3 annotations across 2 conversations!
      const scopeBtns = document.querySelectorAll('.ag-ann-scope-btn');
      scopeBtns[1]?.click(); // 当前项目
      await new Promise(r => setTimeout(r, 80));
      const projCardCount = document.querySelectorAll('.ag-ann-drawer .ag-ann-card').length;
      const projGroupCount = document.querySelectorAll('.ag-ann-drawer .ag-ann-group-head').length;

      let hubNavProjects = 0;
      let softJumpSwitchedCid = '';
      if ('${mode}' === 'hub') {
        // 4. Open Centered Wide Overview Hub via expand button
        document.querySelector('.ag-ann-drawer-head-acts button[title*="宽屏总览"]')?.click();
        await new Promise(r => setTimeout(r, 120));
        hubNavProjects = document.querySelectorAll('.ag-ann-hub-nav .ag-ann-nav-item').length;
      } else {
        // Test cross-conversation soft jump from Drawer: click conv-k2's external jump button!
        const extBtns = document.querySelectorAll('.ag-ann-drawer .ag-ann-icon-btn[title*="跳去原会话"]');
        extBtns[0]?.click();
        await new Promise(r => setTimeout(r, 260));
        softJumpSwitchedCid = window.__agChatAnnotator.getState().conversationId;
      }

      document.title = 'PLANA_OK:' + JSON.stringify({
        errors,
        p0Scope,
        p0HasSelect,
        p0CardCount,
        highlightsOnlyCount,
        projCardCount,
        projGroupCount,
        hubNavProjects,
        softJumpSwitchedCid,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;
  }

  // Case 1: Dark 1440px with Centered Wide Hub open
  fs.writeFileSync(htmlPath, makePage('dark', 'hub'), 'utf8');
  const dumpHub = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngHub}`, toFileUrl(htmlPath)]);
  const m1 = dumpHub.stdout.match(/<title>PLANA_OK:([^<]+)<\/title>/);
  assert.ok(m1, 'Plan A Hub report missing');
  const r1 = JSON.parse(m1[1]);
  assert.deepEqual(r1.errors, []);
  assert.equal(r1.p0Scope, 'conv');
  assert.equal(r1.p0HasSelect, false, 'P0 current-conv view must hide cross-conv select clutter');
  assert.equal(r1.p0CardCount, 2);
  assert.equal(r1.highlightsOnlyCount, 1);
  assert.equal(r1.projCardCount, 3);
  assert.equal(r1.projGroupCount, 2);
  assert.ok(r1.hubNavProjects >= 7, 'Hub left rail should list All + Current + 2 projects + 3 conversations');
  assert.equal(r1.docOverflowX, 0);

  // Case 2: Light 1440px Drawer + Cross-Conversation Soft Jump!
  fs.writeFileSync(htmlPath, makePage('light', 'drawer'), 'utf8');
  const dumpDr = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngDrawer}`, toFileUrl(htmlPath)]);
  const m2 = dumpDr.stdout.match(/<title>PLANA_OK:([^<]+)<\/title>/);
  assert.ok(m2, 'Plan A Drawer report missing');
  const r2 = JSON.parse(m2[1]);
  assert.deepEqual(r2.errors, []);
  assert.equal(r2.softJumpSwitchedCid, 'conv-k2', 'Clicking cross-conv soft jump must switch conversation to conv-k2');
  assert.equal(r2.docOverflowX, 0);
});

test('cross-session navigation: nested sidebar <a> link with cached async render & virtual-list TanStack Router fallback', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const now = new Date().toISOString();
  const seedDb = {
    'conv-cur': {
      conversationId: 'conv-cur',
      conversationTitle: '当前会话',
      projectId: 'proj-k',
      projectName: 'kizuna',
      updatedAt: now,
      annotations: [
        { id: 'a-cur', color: 'amber', anchor: { exact: '当前会话原文' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
      ],
    },
    'conv-link': {
      conversationId: 'conv-link',
      conversationTitle: 'AB 限流推进',
      projectId: 'proj-k',
      projectName: 'kizuna',
      updatedAt: now,
      annotations: [
        { id: 'a-link', color: 'coral', anchor: { exact: 'r.refillBlocked 是内部自动熔断器' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
      ],
    },
    'conv-virtual': {
      conversationId: 'conv-virtual',
      conversationTitle: '虚拟滚动会话',
      projectId: 'proj-k',
      projectName: 'kizuna',
      updatedAt: now,
      annotations: [
        { id: 'a-virt', color: 'cobalt', anchor: { exact: 'TanStack Router 兜底定位成功' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
      ],
    },
  };

  function makeNavPage(mode) {
    return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>Cross-Session Nav E2E</title></head>
<body>
  <aside>
    <div data-testid="conversation-list-sidebar">
      <div data-testid="conversation-row-sidebar" data-cascade-id="conv-cur" data-selected="true">
        <a href="/c/conv-cur" id="link-cur">当前会话</a>
      </div>
      ${
        mode === 'nested-link'
          ? `<div data-testid="conversation-row-sidebar" data-cascade-id="conv-link" data-selected="false">
               <a href="/c/conv-link" id="link-target">AB 限流推进</a>
             </div>`
          : ''
      }
    </div>
  </aside>
  <main class="agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-cur" data-project-id="proj-k" data-project-name="kizuna">
      <p id="msg">当前会话原文</p>
    </div>
  </main>
  <pre id="result"></pre>
  <script>
    localStorage.clear();
    localStorage.setItem('ag_chat_annotator_fallback_v1', ${JSON.stringify(JSON.stringify(seedDb))});

    const cv = document.querySelector('[data-testid="conversation-view"]');
    const msg = document.getElementById('msg');
    window.__linkClicked = false;
    window.__routerCalls = [];

    const switchTo = (cid, bodyText, delayMs) => {
      cv.setAttribute('data-cascade-id', cid);
      msg.textContent = ''; // Initially empty while messages load asynchronously
      setTimeout(() => {
        msg.textContent = bodyText;
      }, delayMs);
    };

    const linkTarget = document.getElementById('link-target');
    if (linkTarget) {
      // Simulate real Antigravity: outer div has NO click handler, only nested <a> navigates!
      linkTarget.addEventListener('click', (ev) => {
        ev.preventDefault();
        window.__linkClicked = true;
        switchTo('conv-link', '说明：r.refillBlocked 是内部自动熔断器，用于保护限流器。', 320);
      });
    }

    if (${JSON.stringify(mode)} === 'router') {
      const mockRouter = {
        routesByPath: { '/c/$cascadeId': {} },
        history: {},
        navigate: (opts) => {
          window.__routerCalls.push(opts);
          if (opts?.params?.cascadeId === 'conv-virtual') {
            switchTo('conv-virtual', '验证：TanStack Router 兜底定位成功！', 220);
          }
          return Promise.resolve();
        },
      };
      cv.__reactFiber$mock = {
        memoizedProps: {},
        return: {
          memoizedProps: { value: mockRouter },
          return: null,
        },
      };
    }

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(120);

      // Warm cache for target conversation (mirrors real LRU cache where target was visited before)
      window.__agChatAnnotator.toggleDrawer(true);
      await wait(100);
      const scopeBtns = document.querySelectorAll('.ag-ann-scope-btn');
      scopeBtns[1]?.click(); // Project scope
      await wait(140);

      const targetText = ${JSON.stringify(mode)} === 'nested-link' ? 'AB 限流推进' : '虚拟滚动会话';
      const targetCard = Array.from(document.querySelectorAll('.ag-ann-drawer .ag-ann-card')).find((c) =>
        c.textContent.includes(targetText)
      );
      const hasCard = Boolean(targetCard);
      targetCard?.querySelector('.ag-ann-card-quote')?.click();

      // Wait past initial async empty-body window so pendingJump waits and flashes once content arrives
      await wait(950);
      const toastText = document.querySelector('.ag-ann-toast')?.textContent?.trim() || '';
      const finalCid = window.__agChatAnnotator.getState().conversationId;
      const flashed = Boolean(globalThis.CSS?.highlights?.has?.('ag-ann-hl-flash'));
      const resolvedCount = window.__agChatAnnotator.getState().resolvedCount;

      document.getElementById('result').textContent = JSON.stringify({
        errors,
        hasCard,
        linkClicked: window.__linkClicked,
        routerCalls: window.__routerCalls,
        finalCid,
        toastText,
        flashed,
        resolvedCount,
      });
    })();
  </script>
</body>
</html>`;
  }

  // Case A: nested <a> link with delayed async body load
  const pathA = path.join(SCRATCH, 'v272-cross-nav-link.html');
  fs.writeFileSync(pathA, makeNavPage('nested-link'), 'utf8');
  const dumpA = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1280,820', '--virtual-time-budget=6000', '--dump-dom', toFileUrl(pathA)]);
  const mA = dumpA.stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/);
  assert.ok(mA, 'Case A result missing');
  const rA = JSON.parse(mA[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  assert.deepEqual(rA.errors, []);
  assert.equal(rA.hasCard, true);
  assert.equal(rA.linkClicked, true, 'must click nested <a> link inside sidebar row');
  assert.equal(rA.finalCid, 'conv-link', 'must switch to conv-link');
  assert.equal(rA.resolvedCount, 1, 'must resolve annotation after async message render');
  assert.equal(rA.flashed, true, 'must flash target highlight once async content renders');
  assert.equal(rA.toastText, '', `must not prematurely show missing toast (got: ${rA.toastText})`);

  // Case B: virtualized sidebar row missing -> TanStack Router fallback
  const pathB = path.join(SCRATCH, 'v272-cross-nav-router.html');
  fs.writeFileSync(pathB, makeNavPage('router'), 'utf8');
  const dumpB = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1280,820', '--virtual-time-budget=6000', '--dump-dom', toFileUrl(pathB)]);
  const mB = dumpB.stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/);
  assert.ok(mB, 'Case B result missing');
  const rB = JSON.parse(mB[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  assert.deepEqual(rB.errors, []);
  assert.equal(rB.hasCard, true);
  assert.deepEqual(rB.routerCalls, [{ to: '/c/$cascadeId', params: { cascadeId: 'conv-virtual' } }]);
  assert.equal(rB.finalCid, 'conv-virtual', 'must switch to conv-virtual via router.navigate');
  assert.equal(rB.resolvedCount, 1, 'must resolve annotation after router navigation');
  assert.equal(rB.flashed, true, 'must flash target highlight after router navigation');
  assert.equal(rB.toastText, '', `must not prematurely show missing toast (got: ${rB.toastText})`);
});

test('v1.5.0 Plan B acceptance: Official MCP App hub.html real postMessage handshake across 1440px global & 440px aux_pane', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const hubHtml = fs.readFileSync(HUB_HTML_PATH, 'utf8');
  const hostPath = path.join(SCRATCH, 'v15-mcp-app-host.html');
  const pngGlobal = path.join(SCRATCH, 'v15-mcp-app-global-1440.png');
  const pngAux = path.join(SCRATCH, 'v15-mcp-app-aux-440.png');

  function makeHost(theme, canUpdateContext, frameWidth = '100%') {
    return `<!doctype html>
<html><head><meta charset="utf-8" /><title>MCP App Host Harness</title>
<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#e2e8f0;}iframe{display:block;margin:0;padding:0;width:${frameWidth};height:100%;border:none;overflow:hidden;}</style></head>
<body>
<iframe id="app-frame"></iframe>
<script>
  const now = new Date().toISOString();
  const sampleHits = [
    { id:'a1', conversationId:'c1', conversationTitle:'L1/L5 实验复盘', projectId:'proj-demo', projectName:'DemoApp', color:'amber', anchor:{ exact:'新客/冷启走 L1，有热聊历史的老客走 L5' }, comments:[{ id:'cm1', body:'48h 后复查定案', author:'user', createdAt:now }], resolved:false, createdAt:now },
    { id:'a2', conversationId:'c2', conversationTitle:'Go 服务超时改造', projectId:'proj-demo', projectName:'DemoApp', color:'coral', anchor:{ exact:'ctx, cancel := context.WithTimeout(bg, 3*time.Second)', contextType:'code', codeLang:'go' }, comments:[{ id:'cm2', body:'改为读取动态配置', author:'user', createdAt:now }], resolved:false, createdAt:now },
    { id:'a3', conversationId:'c3', conversationTitle:'插件设计方案', projectId:'proj-tools', projectName:'个人效率工具', color:'sage', anchor:{ exact:'官方 MCP App 左侧栏全页看板零侵入' }, comments:[], resolved:true, createdAt:now },
  ];
  const sampleProjects = [
    { projectId:'proj-demo', projectName:'DemoApp', annotationCount:2, commentCount:2, unresolvedCount:2, conversationCount:2, conversations:[
      { conversationId:'c1', conversationTitle:'L1/L5 实验复盘', annotationCount:1, commentCount:1, unresolvedCount:1 },
      { conversationId:'c2', conversationTitle:'Go 服务超时改造', annotationCount:1, commentCount:1, unresolvedCount:1 },
    ]},
    { projectId:'proj-tools', projectName:'个人效率工具', annotationCount:1, commentCount:0, unresolvedCount:0, conversationCount:1, conversations:[
      { conversationId:'c3', conversationTitle:'插件设计方案', annotationCount:1, commentCount:0, unresolvedCount:0 },
    ]},
  ];
  const totals = { annotationCount:3, commentCount:2, unresolvedCount:2, conversationCount:3 };

  let initialized = false;
  let contextUpdated = false;
  const frame = document.getElementById('app-frame');

  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (!msg || msg.jsonrpc !== '2.0') return;
    if (msg.method === 'ui/initialize') {
      frame.contentWindow.postMessage({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: msg.params.protocolVersion,
          hostInfo: { name: 'Antigravity-Test', version: '2.42.0' },
          hostCapabilities: {
            serverTools: {},
            ...( ${canUpdateContext} ? { updateModelContext: {} } : {} ),
          },
          hostContext: {
            theme: '${theme}',
            styles: { variables: {} },
          },
        },
      }, '*');
    } else if (msg.method === 'ui/notifications/initialized') {
      initialized = true;
    } else if (msg.method === 'tools/call') {
      const a = msg.params.arguments || {};
      let hits = sampleHits.slice();
      if (a.projectId) hits = hits.filter((h) => h.projectId === a.projectId);
      if (a.conversationId) hits = hits.filter((h) => h.conversationId === a.conversationId);
      if (a.kind === 'comments') hits = hits.filter((h) => h.comments.length > 0);
      if (a.kind === 'highlights') hits = hits.filter((h) => h.comments.length === 0);
      if (a.onlyUnresolved) hits = hits.filter((h) => !h.resolved);
      if (a.color) hits = hits.filter((h) => h.color === a.color);
      frame.contentWindow.postMessage({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          content: [{ type: 'text', text: 'ok' }],
          structuredContent: { projects: sampleProjects, totals, count: hits.length, hits },
        },
      }, '*');
    } else if (msg.method === 'ui/update-model-context') {
      contextUpdated = true;
      frame.contentWindow.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
    }
  });

  frame.srcdoc = ${JSON.stringify(hubHtml).replace(/<\/script>/gi, '<\\/script>')};

  setTimeout(() => {
    const doc = frame.contentDocument;
    const attachBtn = doc.getElementById('btn-attach');
    const attachVisible = getComputedStyle(attachBtn).display !== 'none';
    if (attachVisible) attachBtn.click();
    setTimeout(() => {
      const vw = frame.contentWindow.innerWidth;
      const maxCardRight = Math.max(0, ...Array.from(doc.querySelectorAll('.card')).map((el) => Math.ceil(el.getBoundingClientRect().right)));
      const topbarRight = Math.ceil(doc.querySelector('.topbar').getBoundingClientRect().right);
      document.title = 'MCPAPP_OK:' + JSON.stringify({
        initialized,
        cards: doc.querySelectorAll('.card').length,
        navItems: doc.querySelectorAll('.nav-item').length,
        attachVisible,
        contextUpdated,
        iframeOverflowX: doc.documentElement.scrollWidth - vw,
        cardOverflowX: Math.max(0, maxCardRight - vw),
        topbarOverflowX: Math.max(0, topbarRight - vw),
      });
    }, 150);
  }, 500);
</script>
</body></html>`;
  }

  // Global view (1440x900, Dark, updateModelContext absent -> attach button cleanly hidden)
  fs.writeFileSync(hostPath, makeHost('dark', false), 'utf8');
  const dumpG = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(hostPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngGlobal}`, toFileUrl(hostPath)]);
  const mg = dumpG.stdout.match(/<title>MCPAPP_OK:([^<]+)<\/title>/);
  assert.ok(mg, 'Global MCP App report missing');
  const rg = JSON.parse(mg[1]);
  assert.equal(rg.initialized, true, 'Official @modelcontextprotocol/ext-apps handshake must succeed');
  assert.equal(rg.cards, 3);
  assert.equal(rg.navItems, 6);
  assert.equal(rg.attachVisible, false, 'Global view without updateModelContext capability must hide attach button');
  assert.equal(rg.iframeOverflowX, 0);

  // Aux Pane view (true 440px iframe inside 1000x820 window, Light, updateModelContext supported -> attach button visible & works!)
  fs.writeFileSync(hostPath, makeHost('light', true, '440px'), 'utf8');
  const dumpA = await runChrome(['--headless=new', '--no-sandbox', '--window-size=600,820', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(hostPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=600,820', '--virtual-time-budget=3500', `--screenshot=${pngAux}`, toFileUrl(hostPath)]);
  const ma = dumpA.stdout.match(/<title>MCPAPP_OK:([^<]+)<\/title>/);
  assert.ok(ma, 'Aux Pane MCP App report missing');
  const ra = JSON.parse(ma[1]);
  assert.equal(ra.initialized, true);
  assert.equal(ra.attachVisible, true);
  assert.equal(ra.contextUpdated, true, 'Clicking attach in aux_pane must invoke ui/update-model-context');
  assert.equal(ra.iframeOverflowX, 0);
  assert.equal(ra.cardOverflowX, 0, 'aux_pane cards must not clip past 440px viewport');
  assert.equal(ra.topbarOverflowX, 0, 'aux_pane topbar must wrap cleanly inside 440px viewport');
});
