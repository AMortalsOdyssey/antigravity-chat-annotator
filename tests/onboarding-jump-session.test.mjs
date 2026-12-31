import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createAnnotationStore } from '../src/store.mjs';
import { buildClientBundle } from '../src/injector.mjs';
import {
  CDP_FLAG,
  MAC_WRAPPER_NAME,
  LINUX_DESKTOP_NAME,
  setupHostLauncher,
  removeHostLauncher,
  isObsidianPrismDaemonActive,
  maybePromptBareHostRelaunch,
  getCdpDiagnostics,
} from '../src/host-bootstrap.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function findChromeBinary() {
  const candidates =
    process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      : process.platform === 'win32'
        ? [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

test('standalone cold-start onboarding: macOS/Linux/Windows launcher lifecycle, Obsidian Prism coexistence guard, and one-time bare-host prompt', () => {
  const tmpHome = mkTmp('chat-ann-home-');
  const tmpData = mkTmp('chat-ann-data-');
  try {
    // 1. macOS non-invasive wrapper launcher setup + cleanup
    const macSetup = setupHostLauncher({ dataDir: tmpData, homeDir: tmpHome, platform: 'darwin' });
    assert.equal(macSetup.ok, true);
    assert.equal(macSetup.kind, 'macos-wrapper');
    const macLaunch = path.join(tmpHome, 'Applications', MAC_WRAPPER_NAME, 'Contents', 'MacOS', 'launch');
    const macPlist = path.join(tmpHome, 'Applications', MAC_WRAPPER_NAME, 'Contents', 'Info.plist');
    assert.equal(fs.existsSync(macLaunch), true);
    assert.equal(fs.existsSync(macPlist), true);
    const launchBody = fs.readFileSync(macLaunch, 'utf8');
    assert.ok(launchBody.includes(CDP_FLAG), 'macOS launcher must pass --remote-debugging-port=0');
    assert.ok(launchBody.includes('unset ELECTRON_RUN_AS_NODE'), 'macOS launcher must strip ELECTRON_RUN_AS_NODE');

    const diagMac = getCdpDiagnostics({
      dataDir: tmpData,
      homeDir: tmpHome,
      platform: 'darwin',
      cdpPort: null,
      detectHostFn: () => ({ running: true, pid: 12345, hasCdpFlag: false, exePath: '/Applications/Antigravity.app' }),
    });
    assert.equal(diagMac.launcherConfigured, true);
    assert.equal(diagMac.bareHostRunning, true);
    assert.ok(diagMac.cdpSetupHint.includes(CDP_FLAG));

    const macRm = removeHostLauncher({ dataDir: tmpData, homeDir: tmpHome, platform: 'darwin' });
    assert.equal(macRm.removed, true);
    assert.equal(fs.existsSync(path.join(tmpHome, 'Applications', MAC_WRAPPER_NAME)), false);

    // 2. Linux .desktop setup + cleanup
    const linSetup = setupHostLauncher({ dataDir: tmpData, homeDir: tmpHome, platform: 'linux' });
    assert.equal(linSetup.ok, true);
    const desktopFile = path.join(tmpHome, '.local', 'share', 'applications', LINUX_DESKTOP_NAME);
    assert.equal(fs.existsSync(desktopFile), true);
    assert.ok(fs.readFileSync(desktopFile, 'utf8').includes(CDP_FLAG));
    assert.equal(removeHostLauncher({ dataDir: tmpData, homeDir: tmpHome, platform: 'linux' }).removed, true);
    assert.equal(fs.existsSync(desktopFile), false);

    // 3. Windows shortcut patching + cleanup (mocked PowerShell command)
    const winCalls = [];
    const winSetup = setupHostLauncher({
      dataDir: tmpData,
      homeDir: tmpHome,
      platform: 'win32',
      runCmd: (file, args) => {
        winCalls.push({ file, args });
        return JSON.stringify(['C:\\Users\\Public\\Desktop\\Antigravity.lnk']);
      },
    });
    assert.equal(winSetup.ok, true);
    assert.equal(winSetup.patchedShortcuts.length, 1);
    assert.equal(winCalls[0].file, 'powershell.exe');
    assert.ok(winCalls[0].args.includes('-EncodedCommand'));
    const winRm = removeHostLauncher({
      dataDir: tmpData,
      homeDir: tmpHome,
      platform: 'win32',
      runCmd: (file, args) => {
        winCalls.push({ file, args });
        return '';
      },
    });
    assert.equal(winRm.removed, true);
    assert.equal(winCalls.length, 2);

    // 4. Obsidian Prism coexistence guard — never double-prompt when Prism daemon is alive
    const prismDir = path.join(tmpHome, '.gemini', 'config', 'plugins', 'obsidian-prism');
    fs.mkdirSync(prismDir, { recursive: true });
    fs.writeFileSync(path.join(prismDir, '.daemon.pid'), JSON.stringify({ pid: process.pid }), 'utf8');
    assert.equal(isObsidianPrismDaemonActive({ homeDir: tmpHome }), true);

    let promptCount = 0;
    let relaunchCount = 0;
    const skippedByPrism = maybePromptBareHostRelaunch({
      dataDir: tmpData,
      homeDir: tmpHome,
      env: {},
      cdpPortReader: () => null,
      detectHostFn: () => ({ running: true, pid: 42424, hasCdpFlag: false, exePath: '/Applications/Antigravity.app' }),
      promptFn: () => {
        promptCount += 1;
        return true;
      },
      relaunchFn: () => {
        relaunchCount += 1;
      },
    });
    assert.equal(skippedByPrism.prompted, false);
    assert.equal(skippedByPrism.reason, 'obsidian-prism-active');
    assert.equal(promptCount, 0);

    // 5. Standalone user (no Prism) with bare host -> prompts ONCE per host PID, never loops
    fs.rmSync(prismDir, { recursive: true, force: true });
    const first = maybePromptBareHostRelaunch({
      dataDir: tmpData,
      homeDir: tmpHome,
      env: {},
      cdpPortReader: () => null,
      detectHostFn: () => ({ running: true, pid: 42424, hasCdpFlag: false, exePath: '/Applications/Antigravity.app' }),
      promptFn: () => {
        promptCount += 1;
        return true;
      },
      relaunchFn: () => {
        relaunchCount += 1;
      },
    });
    assert.equal(first.prompted, true);
    assert.equal(first.relaunched, true);
    assert.equal(promptCount, 1);
    assert.equal(relaunchCount, 1);

    const repeat = maybePromptBareHostRelaunch({
      dataDir: tmpData,
      homeDir: tmpHome,
      env: {},
      cdpPortReader: () => null,
      detectHostFn: () => ({ running: true, pid: 42424, hasCdpFlag: false, exePath: '/Applications/Antigravity.app' }),
      promptFn: () => {
        promptCount += 1;
        return true;
      },
      relaunchFn: () => {
        relaunchCount += 1;
      },
    });
    assert.equal(repeat.prompted, false);
    assert.equal(repeat.reason, 'already-prompted-for-pid');
    assert.equal(promptCount, 1);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test('store preserves turnIndex/sectionTitle/insideCollapsible anchors and heals UUID projectName to friendly name', () => {
  const dir = mkTmp('chat-ann-meta-');
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const created = store.createAnnotation({
      conversationId: 'conv-long-1',
      conversationTitle: 'Merge And Refine Feishu Documents',
      projectId: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
      projectName: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
      color: 'amber',
      anchor: {
        exact: '接口：?channel=facebook&userStage=new_24h',
        turnIndex: 78,
        stepIndex: 5295,
        turnTotal: 96,
        sectionTitle: '三、下一步',
        insideCollapsible: true,
      },
    });
    assert.equal(created.annotation.anchor.turnIndex, 78);
    assert.equal(created.annotation.anchor.stepIndex, 5295);
    assert.equal(created.annotation.anchor.turnTotal, 96);
    assert.equal(created.annotation.anchor.sectionTitle, '三、下一步');
    assert.equal(created.annotation.anchor.insideCollapsible, true);

    // Backfill anchorPatch via updateAnnotation without touching exact/prefix
    const legacy = store.createAnnotation({
      conversationId: 'conv-long-1',
      color: 'cobalt',
      anchor: { exact: '老标记初始没有 turnIndex' },
    });
    assert.equal(legacy.annotation.anchor.turnIndex, undefined);
    const patched = store.updateAnnotation({
      conversationId: 'conv-long-1',
      annotationId: legacy.annotation.id,
      anchorPatch: { turnIndex: 88, stepIndex: 5763, turnTotal: 96, sectionTitle: '四、回填验证' },
    });
    assert.equal(patched.annotation.anchor.turnIndex, 88);
    assert.equal(patched.annotation.anchor.stepIndex, 5763);
    assert.equal(patched.annotation.anchor.exact, '老标记初始没有 turnIndex');

    // Healing UUID projectName -> friendly 'kizuna'
    const healed = store.syncConversationMeta({
      conversationId: 'conv-long-1',
      conversationTitle: 'Merge And Refine Feishu Documents',
      projectId: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
      projectName: 'kizuna',
    });
    assert.equal(healed.updated, true);
    assert.equal(healed.state.projectName, 'kizuna');

    // Subsequent UUID fallback must NEVER clobber friendly 'kizuna'
    const guarded = store.syncConversationMeta({
      conversationId: 'conv-long-1',
      projectId: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
      projectName: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
    });
    assert.equal(guarded.updated, false);
    assert.equal(guarded.state.projectName, 'kizuna');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Chromium E2E + visual QA: long paginated conversation auto-load jump, closed <details> reveal, Session Name on every card & popover, and breadcrumb projectName', async (t) => {
  const chrome = findChromeBinary();
  if (!chrome) {
    t.skip('Chrome/Chromium binary not available');
    return;
  }

  const bundle = buildClientBundle();
  const tmpDir = mkTmp('chat-ann-jump-e2e-');
  const shotDir = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || '';
  const seedDb = {
    '0f508d6d-0970-4214-8976-e80c5ebe806b': {
      conversationId: '0f508d6d-0970-4214-8976-e80c5ebe806b',
      conversationTitle: 'Merge And Refine Feishu Documents',
      projectId: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
      projectName: 'c9e1e9f8-46d1-45ab-81fc-28cb8f559edc',
      archived: false,
      hostStatus: 'active',
      updatedAt: '2026-12-24T09:53:19.517Z',
      annotations: [
        {
          id: 'ann_old_paginated',
          color: 'amber',
          style: 'marker',
          anchor: { exact: '接口：?channel=facebook&userStage=new_24h&timezone=America/New_York 均返回 HTTP 200。' },
          comments: [],
          resolved: false,
          createdAt: '2026-12-24T04:28:33.216Z',
          updatedAt: '2026-12-24T04:28:33.216Z',
        },
        {
          id: 'ann_closed_details',
          color: 'cobalt',
          style: 'marker',
          anchor: { exact: '20261224-DETAILS-PROBE-TARGET 已通过幂等检查。' },
          comments: [{ id: 'c_det', body: '验证展开后可定位', author: 'user', createdAt: '2026-12-24T08:05:00.000Z' }],
          resolved: false,
          createdAt: '2026-12-24T08:00:00.000Z',
          updatedAt: '2026-12-24T08:00:00.000Z',
        },
        {
          id: 'ann_native_navigate_to',
          color: 'cobalt',
          style: 'marker',
          anchor: {
            exact: '原生 navigateTo(320) 聚合竖线直达目标：无需展开 23 轮悬浮列表',
            turnIndex: 14,
            stepIndex: 410,
            turnTotal: 96,
          },
          comments: [],
          resolved: false,
          createdAt: '2026-12-23T09:00:00.000Z',
          updatedAt: '2026-12-23T09:00:00.000Z',
        },
        {
          id: 'ann_chapter_turn_jump',
          color: 'sage',
          style: 'marker',
          anchor: {
            exact: '第 13 轮章节直达目标：O(1) 经左侧导航跳过 Load older messages',
            turnIndex: 12,
            stepIndex: 320,
            turnTotal: 96,
          },
          comments: [],
          resolved: false,
          createdAt: '2026-12-23T08:00:00.000Z',
          updatedAt: '2026-12-23T08:00:00.000Z',
        },
        {
          id: 'ann_missing_compacted',
          color: 'coral',
          style: 'marker',
          anchor: { exact: '这段已经被服务器彻底压缩裁剪掉的历史原文不存在于任何批次' },
          comments: [],
          resolved: false,
          createdAt: '2026-12-24T02:00:00.000Z',
          updatedAt: '2026-12-24T02:00:00.000Z',
        },
      ],
    },
  };

  function makePage({ theme = 'light', mode = 'test' } = {}) {
    const isDark = theme === 'dark';
    return `<!doctype html>
<html lang="zh-CN" class="${isDark ? 'dark' : ''}">
<head>
<meta charset="utf-8" />
<title>Merge And Refine Feishu Documents - kizuna - Antigravity</title>
<style>
  html, body { margin: 0; padding: 0; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: ${isDark ? '#14161c' : '#ffffff'}; color: ${isDark ? '#f3f4f6' : '#18181b'}; }
  .shell { display: flex; flex-direction: column; height: 100vh; }
  .topbar { height: 40px; border-bottom: 1px solid ${isDark ? '#272a34' : '#e4e4e7'}; display: flex; align-items: center; gap: 8px; padding: 0 16px; font-size: 13px; }
  .body { display: flex; flex: 1; min-height: 0; }
  aside { width: 220px; border-right: 1px solid ${isDark ? '#272a34' : '#e4e4e7'}; padding: 12px; font-size: 13px; }
  [data-testid="conversation-view"] { flex: 1; display: flex; position: relative; min-height: 0; }
  [data-testid="conversation-navigator"] { width: 28px; display: flex; flex-direction: column; gap: 4px; padding: 8px 0; }
  [data-testid="autoscroll-viewport"] { flex: 1; overflow-y: auto; padding: 20px 44px; }
  .turn { padding: 18px 0; border-bottom: 1px solid ${isDark ? '#232630' : '#f4f4f5'}; }
  .turn h3 { margin: 0 0 8px; font-size: 15px; }
</style>
</head>
<body class="${isDark ? 'dark' : ''}">
<div class="shell">
  <header class="topbar">
    <span data-testid="breadcrumb-segment">kizuna</span>
    <span>/</span>
    <span data-testid="breadcrumb-segment">Merge And Refine Feishu Documents</span>
  </header>
  <div class="body">
    <aside>
      <div class="proj-wrap">
        <div data-testid="project-header" data-project-label="kizuna">kizuna</div>
        <div data-testid="conversation-row-sidebar" data-cascade-id="0f508d6d-0970-4214-8976-e80c5ebe806b" data-selected="true">Merge And Refine Feishu Documents\n⌘1</div>
      </div>
    </aside>
    <div data-testid="conversation-view" data-cascade-id="0f508d6d-0970-4214-8976-e80c5ebe806b">
      <nav data-testid="conversation-navigator">
        <button type="button" data-testid="conversation-navigator-group" data-group-key="chapter:0" aria-label="12月23日周三, 0:31 – 20:58, 20 turns"></button>
        <button type="button" data-testid="conversation-navigator-turn" data-turn-index="93" aria-label="Turn 94 of 96"></button>
        <button type="button" data-testid="conversation-navigator-turn" data-turn-index="94" aria-label="Turn 95 of 96"></button>
        <button type="button" data-testid="conversation-navigator-turn" data-turn-index="95" aria-label="Turn 96 of 96"></button>
      </nav>
      <div data-testid="autoscroll-viewport" class="chat-scroll">
        <button type="button" data-testid="load-older-messages-button" aria-label="Load older messages, showing 300 of 1200">Load older messages</button>
        <div class="flex flex-col gap-y-3" id="turn-list">
          <div class="turn">
            <div data-testid="user-message">Turn 95 user question</div>
            <h3>二、隐藏明细</h3>
            <details id="closed-det">
              <summary>展开技术验证明细</summary>
              <p>隐藏详情中的关键校验句：20261224-DETAILS-PROBE-TARGET 已通过幂等检查。</p>
            </details>
          </div>
          <div class="turn">
            <div data-testid="user-message">Turn 96 user question</div>
            <h3>三、下一步（需你确认后执行海外正式上线）</h3>
            <p>23 全天双开 11 组对照：付费率不低，但 ARPU 依然垫底。这是当前视口底部最新回复内容。</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
<pre id="result"></pre>
<script>
  (function () {
    // Simulate Antigravity left navigator chapter expand + turn O(1) jump!
    const nav = document.querySelector('[data-testid="conversation-navigator"]');
    const grp = nav.querySelector('[data-testid="conversation-navigator-group"]');
    const list = document.getElementById('turn-list');
    grp.addEventListener('click', () => {
      window.__chapterExpanded = true;
      if (!nav.querySelector('[data-turn-index="12"]')) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.setAttribute('data-testid', 'conversation-navigator-turn');
        tb.setAttribute('data-turn-index', '12');
        tb.setAttribute('aria-label', 'Turn 13 of 96');
        tb.addEventListener('click', () => {
          window.__navTurn12Clicked = true;
          const div = document.createElement('div');
          div.className = 'turn';
          div.setAttribute('data-turn-index', '12');
          div.innerHTML = '<div data-testid="user-message">Turn 13</div><p>第 13 轮章节直达目标：O(1) 经左侧导航跳过 Load older messages。</p>';
          list.insertBefore(div, list.firstChild);
        });
        nav.insertBefore(tb, grp.nextSibling);
      }
    });

    // Also mock Antigravity's native React fiber navigateTo(stepIndex) on <nav> for aggregated bar intermediate turn #15!
    const fakeTurns = Array.from({ length: 96 }, (_, i) => ({ startStepIndex: i * 30, startTimeMs: 1798000000000 + i * 60000 }));
    fakeTurns[14] = { startStepIndex: 410, startTimeMs: 1798000840000 };
    nav.__reactFiber$mock = {
      memoizedProps: {
        turns: fakeTurns,
        navigateTo: (stepIdx) => {
          window.__nativeNavigateToCalls = window.__nativeNavigateToCalls || [];
          window.__nativeNavigateToCalls.push(stepIdx);
          if (stepIdx === 410) {
            const div = document.createElement('div');
            div.className = 'turn';
            div.setAttribute('data-turn-index', '14');
            div.innerHTML = '<div data-testid="user-message">Turn 15</div><p>原生 navigateTo(320) 聚合竖线直达目标：无需展开 23 轮悬浮列表。</p>';
            list.insertBefore(div, list.firstChild);
          } else if (stepIdx === 360 || stepIdx === 320) {
            const div = document.createElement('div');
            div.className = 'turn';
            div.setAttribute('data-turn-index', '12');
            div.innerHTML = '<div data-testid="user-message">Turn 13</div><p>第 13 轮章节直达目标：O(1) 经左侧导航跳过 Load older messages。</p>';
            list.insertBefore(div, list.firstChild);
          }
        },
      },
      return: null,
    };

    let clicks = 0;
    const btn = document.querySelector('[data-testid="load-older-messages-button"]');
    btn.addEventListener('click', () => {
      clicks += 1;
      window.__loadOlderClicks = clicks;
      const div = document.createElement('div');
      div.className = 'turn';
      if (clicks === 1) {
        div.innerHTML = '<div data-testid="user-message">Turn 90</div><p>第 1 批较早历史消息内容，不含目标片段。</p>';
        btn.setAttribute('aria-label', 'Load older messages, showing 600 of 1200');
      } else if (clicks === 2) {
        div.innerHTML = '<div data-testid="user-message">Turn 85</div><p>第 2 批较早历史消息内容，继续向上翻页。</p>';
        btn.setAttribute('aria-label', 'Load older messages, showing 900 of 1200');
      } else if (clicks === 3) {
        div.innerHTML = '<div data-testid="user-message">Turn 80</div><h3>一、接口联调验收</h3><p>实测嵌套与单实验接口：?channel=facebook&amp;userStage=new_24h&amp;timezone=America/New_York 均返回 HTTP 200。</p>';
        btn.setAttribute('aria-label', 'Load older messages, showing 1200 of 1200');
        btn.disabled = true;
        btn.remove();
      }
      list.insertBefore(div, list.firstChild);
    });
  })();
  localStorage.clear();
  localStorage.setItem('ag_chat_annotator_fallback_v1', ${JSON.stringify(JSON.stringify(seedDb))});
  ${bundle}
  (async function run() {
    const errors = [];
    window.addEventListener('error', (e) => errors.push(String(e.message)));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(160);
    const fab = document.querySelector('.ag-ann-fab');
    fab.click();
    await wait(200);

    ${
      mode === 'shot'
        ? `
    const oldCard = Array.from(document.querySelectorAll('.ag-ann-card')).find((c) => c.textContent.includes('channel=facebook'));
    oldCard.querySelector('.ag-ann-card-quote').click();
    await wait(1200);
    `
        : `
    const sessionRows = Array.from(document.querySelectorAll('.ag-ann-card-session-name')).map((n) => n.textContent.trim());
    const turnPills = Array.from(document.querySelectorAll('.ag-ann-turn-pill')).map((n) => n.textContent.trim());
    const navDotCount = document.querySelectorAll('.ag-ann-nav-dot').length;
    const navGroupTickCount = document.querySelectorAll('.ag-ann-nav-dot[data-kind="group"]').length;
    const drawer = document.querySelector('.ag-ann-drawer');
    const drawerOverflow = drawer ? drawer.scrollWidth - drawer.clientWidth : -1;
    const cardOverflows = Array.from(document.querySelectorAll('.ag-ann-card')).filter((c) => c.scrollWidth > c.clientWidth + 1).length;

    // 0a. Click intermediate turn #15 inside aggregated vertical bar -> locate & flash only (no popover!)
    const nativeNavCard = Array.from(document.querySelectorAll('.ag-ann-card')).find((c) => c.textContent.includes('聚合竖线直达目标'));
    nativeNavCard.querySelector('.ag-ann-card-quote').click();
    await wait(550);
    const nativeNavCallsAfter15 = (window.__nativeNavigateToCalls || []).slice();
    const popOpenAfter15Quote = Boolean(document.querySelector('.ag-ann-popover'));
    const flashAfter15Quote = CSS.highlights.has('ag-ann-hl-flash');
    nativeNavCard.querySelector('.ag-ann-card-acts .ag-ann-icon-btn[data-act="comment"]').click();
    await wait(400);
    const popTurnPillAfter15 = document.querySelector('.ag-ann-popover .ag-ann-turn-pill')?.textContent?.trim() || '';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(100);

    // 0b. Click turnIndex=12 inside aggregated chapter -> locate & flash directly with ZERO Load older clicks and NO popover!
    const chapterCard = Array.from(document.querySelectorAll('.ag-ann-card')).find((c) => c.textContent.includes('第 13 轮章节直达'));
    chapterCard.querySelector('.ag-ann-card-quote').click();
    await wait(650);
    const chapterExpanded = Boolean(window.__chapterExpanded) || (window.__nativeNavigateToCalls || []).includes(360);
    const navTurn12Clicked = Boolean(window.__navTurn12Clicked) || (window.__nativeNavigateToCalls || []).includes(360);
    const loadClicksDuringTurnJump = window.__loadOlderClicks || 0;
    const popOpenAfterTurnQuote = Boolean(document.querySelector('.ag-ann-popover'));
    const flashAfterTurnQuote = CSS.highlights.has('ag-ann-hl-flash');
    chapterCard.querySelector('.ag-ann-card-acts .ag-ann-icon-btn[data-act="comment"]').click();
    await wait(400);
    const popTurnPillAfterTurnJump = document.querySelector('.ag-ann-popover .ag-ann-turn-pill')?.textContent?.trim() || '';

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(120);

    const cards = Array.from(document.querySelectorAll('.ag-ann-card'));
    const detailsCard = cards.find((c) => c.textContent.includes('20261224-DETAILS-PROBE-TARGET'));
    detailsCard.querySelector('.ag-ann-card-quote').click();
    await wait(420);
    const detailsOpened = Boolean(document.getElementById('closed-det')?.open);
    const popOpenAfterDetailsQuote = Boolean(document.querySelector('.ag-ann-popover'));
    const flashAfterDetailsQuote = CSS.highlights.has('ag-ann-hl-flash');
    detailsCard.querySelector('.ag-ann-card-acts .ag-ann-icon-btn[data-act="comment"]').click();
    await wait(400);
    const popSessionAfterDetails = document.querySelector('.ag-ann-pop-session .ag-ann-card-session-name')?.textContent?.trim() || '';

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(120);

    const oldCard = Array.from(document.querySelectorAll('.ag-ann-card')).find((c) => c.textContent.includes('channel=facebook'));
    oldCard.querySelector('.ag-ann-card-quote').click();
    await wait(1300);
    const loadClicksAfterOld = window.__loadOlderClicks || 0;
    const popOpenAfterOldQuote = Boolean(document.querySelector('.ag-ann-popover'));
    const flashAfterOldQuote = CSS.highlights.has('ag-ann-hl-flash');
    oldCard.querySelector('.ag-ann-card-acts .ag-ann-icon-btn[data-act="comment"]').click();
    await wait(400);
    const popQuoteAfterOld = document.querySelector('.ag-ann-pop-quote')?.textContent?.trim() || '';
    const popSessionAfterOld = document.querySelector('.ag-ann-pop-session .ag-ann-card-session-name')?.textContent?.trim() || '';

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(120);

    const missingCard = Array.from(document.querySelectorAll('.ag-ann-card')).find((c) => c.textContent.includes('彻底压缩裁剪'));
    missingCard.querySelector('.ag-ann-card-quote').click();
    await wait(320);
    const missingToast = document.querySelector('.ag-ann-toast')?.textContent?.trim() || '';

    const st = window.__agChatAnnotator?.getState?.() || {};
    const savedRaw = JSON.parse(localStorage.getItem('ag_chat_annotator_fallback_v1') || '{}');
    const savedDetailsAnn = savedRaw['0f508d6d-0970-4214-8976-e80c5ebe806b']?.annotations?.find((a) => a.id === 'ann_closed_details');
    document.getElementById('result').textContent = JSON.stringify({
      errors,
      sessionRows,
      turnPills,
      navDotCount,
      navGroupTickCount,
      nativeNavCallsAfter15,
      popOpenAfter15Quote,
      flashAfter15Quote,
      popTurnPillAfter15,
      chapterExpanded,
      navTurn12Clicked,
      loadClicksDuringTurnJump,
      popOpenAfterTurnQuote,
      flashAfterTurnQuote,
      popTurnPillAfterTurnJump,
      backfilledDetailsTurnIndex: savedDetailsAnn?.anchor?.turnIndex ?? -1,
      drawerOverflow,
      cardOverflows,
      detailsOpened,
      popOpenAfterDetailsQuote,
      flashAfterDetailsQuote,
      popSessionAfterDetails,
      loadClicksAfterOld,
      popOpenAfterOldQuote,
      flashAfterOldQuote,
      popQuoteAfterOld,
      popSessionAfterOld,
      missingToast,
      projectName: st.projectName || '',
    });
    `
    }
  })();
</script>
</body>
</html>`;
  }

  try {
    const htmlPath = path.join(tmpDir, 'harness.html');
    fs.writeFileSync(htmlPath, makePage({ theme: 'light', mode: 'test' }), 'utf8');
    const domOut = execFileSync(
      chrome,
      ['--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=8000', '--dump-dom', `file://${htmlPath}`],
      { encoding: 'utf8', timeout: 25_000, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const m = domOut.match(/<pre id="result">([\s\S]*?)<\/pre>/);
    assert.ok(m?.[1], 'E2E harness must produce JSON result');
    const decoded = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const res = JSON.parse(decoded);

    assert.deepEqual(res.errors, [], `zero runtime JS errors expected (got ${JSON.stringify(res.errors)})`);
    assert.equal(res.sessionRows.length, 5, 'all 5 drawer cards must display a Session Name row');
    for (const s of res.sessionRows) {
      assert.equal(s, 'Merge And Refine Feishu Documents');
    }
    assert.ok(res.turnPills.includes('#13') && res.turnPills.includes('#15'), `drawer must show #13 and #15 turn pills (got ${JSON.stringify(res.turnPills)})`);
    assert.ok(res.navDotCount >= 1, `left navigator rail must render colored highlight indicator (got ${res.navDotCount})`);
    assert.equal(res.navGroupTickCount, 1, 'multiple highlights inside one aggregated vertical bar must deduplicate into 1 sleek vertical group tick');
    assert.ok(res.nativeNavCallsAfter15.includes(410), `must invoke native navigateTo(410) for intermediate turn #15 inside aggregated bar (got ${JSON.stringify(res.nativeNavCallsAfter15)})`);
    assert.equal(res.popOpenAfter15Quote, false, 'clicking card quote must locate only without opening popover');
    assert.equal(res.flashAfter15Quote, true, 'clicking card quote must flash located highlight');
    assert.equal(res.popTurnPillAfter15, '#15', 'clicking comment button must open popover with #15 turn pill');
    assert.equal(res.chapterExpanded, true, 'turnIndex=12 inside collapsed chapter must expand chapter group');
    assert.equal(res.navTurn12Clicked, true, 'turnIndex=12 must click exact navigator turn button');
    assert.equal(res.loadClicksDuringTurnJump, 0, 'O(1) navigator turn jump must not require Load older messages');
    assert.equal(res.popOpenAfterTurnQuote, false, 'clicking chapter card quote must locate only without opening popover');
    assert.equal(res.flashAfterTurnQuote, true, 'clicking chapter card quote must flash located highlight');
    assert.equal(res.popTurnPillAfterTurnJump, '#13', 'clicking comment button must open popover with #13 turn pill');
    assert.ok(res.backfilledDetailsTurnIndex >= 0, `resolved legacy annotation must auto-backfill turnIndex (got ${res.backfilledDetailsTurnIndex})`);
    assert.ok(res.drawerOverflow <= 1, `drawer must not overflow horizontally (got ${res.drawerOverflow})`);
    assert.equal(res.cardOverflows, 0, 'cards must not overflow horizontally');
    assert.equal(res.detailsOpened, true, 'clicking annotation inside closed <details> must auto-open it');
    assert.equal(res.popOpenAfterDetailsQuote, false, 'clicking details card quote must locate only without opening popover');
    assert.equal(res.flashAfterDetailsQuote, true, 'clicking details card quote must flash located highlight');
    assert.equal(res.popSessionAfterDetails, 'Merge And Refine Feishu Documents');
    assert.equal(res.loadClicksAfterOld, 3, 'clicking older paginated annotation must auto-click Load older messages until found');
    assert.equal(res.popOpenAfterOldQuote, false, 'clicking paginated card quote must locate only without opening popover');
    assert.equal(res.flashAfterOldQuote, true, 'clicking paginated card quote must flash located highlight');
    assert.ok(res.popQuoteAfterOld.includes('channel=facebook&userStage=new_24h'), 'clicking comment button must open popover on located paginated quote');
    assert.equal(res.popSessionAfterOld, 'Merge And Refine Feishu Documents');
    assert.ok(
      res.missingToast.includes('未') || res.missingToast.includes('not'),
      `genuinely missing annotation must show honest fallback toast (got: ${res.missingToast})`
    );
    assert.equal(res.projectName, 'kizuna', 'breadcrumb projectName must override raw UUID');

    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      for (const theme of ['light', 'dark']) {
        const sp = path.join(tmpDir, `shot-${theme}.html`);
        fs.writeFileSync(sp, makePage({ theme, mode: 'shot' }), 'utf8');
        execFileSync(
          chrome,
          [
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--window-size=1440,900',
            '--force-device-scale-factor=2',
            '--virtual-time-budget=6000',
            `--screenshot=${path.join(shotDir, `qa-jump-session-${theme}.png`)}`,
            `file://${sp}`,
          ],
          { encoding: 'utf8', timeout: 25_000, stdio: ['ignore', 'pipe', 'ignore'] }
        );
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('layering regression: nav dots, margin badges & watercolor paint stay strictly under fullscreen table/chart modals (z-index 5000)', async (t) => {
  const chrome = findChromeBinary();
  if (!chrome) {
    t.skip('Chrome/Chromium binary not available');
    return;
  }

  const bundle = buildClientBundle();
  const tmpDir = mkTmp('chat-ann-zindex-e2e-');
  const now = new Date().toISOString();
  const seedDb = {
    'conv-z1': {
      conversationId: 'conv-z1',
      conversationTitle: '层叠验收会话',
      projectId: 'proj-z',
      projectName: 'kizuna',
      archived: false,
      hostStatus: 'active',
      updatedAt: now,
      annotations: [
        {
          id: 'ann_z1',
          color: 'coral',
          style: 'watercolor',
          anchor: {
            exact: '被全屏图表弹窗盖住的带评论高亮文本',
            turnIndex: 0,
            stepIndex: 1,
            turnTotal: 1,
          },
          comments: [{ id: 'c_z1', body: '验证正常态可点、弹窗态被盖住', author: 'user', createdAt: now }],
          resolved: false,
          createdAt: now,
          updatedAt: now,
        },
      ],
    },
  };

  const html = `<!doctype html>
<html lang="zh-CN" class="dark">
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; height: 100%; background: #14161c; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
  [data-testid="conversation-view"] { position: relative; z-index: 1; isolation: isolate; width: 100vw; height: 100vh; display: flex; }
  [data-testid="conversation-navigator"] { position: absolute; left: 0; top: 0; bottom: 0; width: 28px; z-index: 10; display: flex; flex-direction: column; align-items: center; padding-top: 120px; }
  [data-testid="conversation-navigator-turn"] { width: 16px; height: 16px; border: none; background: #64748b; border-radius: 50%; }
  [data-testid="autoscroll-viewport"] { flex: 1; padding: 110px 80px; }
</style>
</head>
<body class="dark">
  <div data-testid="conversation-view" data-cascade-id="conv-z1">
    <nav data-testid="conversation-navigator">
      <button type="button" data-testid="conversation-navigator-turn" data-turn-index="0" aria-label="Turn 1 of 1"></button>
    </nav>
    <div data-testid="autoscroll-viewport">
      <p>前导文字：被全屏图表弹窗盖住的带评论高亮文本，结束。</p>
    </div>
  </div>
  <pre id="result"></pre>
  <script>
    localStorage.clear();
    localStorage.setItem('ag_chat_annotator_fallback_v1', ${JSON.stringify(JSON.stringify(seedDb))});
    ${bundle}
    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(240);

      const portal = document.getElementById('ag-chat-annotator-portal');
      const marginLayer = document.getElementById('ag-chat-annotator-margin-layer');
      const paintLayer = document.getElementById('ag-chat-annotator-paint-layer');
      const navDot = document.querySelector('.ag-ann-nav-dot');
      const badge = document.querySelector('.ag-ann-margin-badge');

      const marginDirectBody = marginLayer?.parentElement === document.body;
      const marginNotInPortal = Boolean(portal && marginLayer && !portal.contains(marginLayer));
      const marginTheme = marginLayer?.getAttribute('data-theme') || '';
      const marginZ = Number(getComputedStyle(marginLayer).zIndex);
      const paintZ = Number(getComputedStyle(paintLayer).zIndex);
      const navDotZ = Number(getComputedStyle(navDot).zIndex);

      const badgeRect = badge.getBoundingClientRect();
      const dotRect = navDot.getBoundingClientRect();
      const badgeCenterHit = document.elementFromPoint(badgeRect.left + badgeRect.width / 2, badgeRect.top + badgeRect.height / 2);
      const badgeHitOk = badgeCenterHit === badge || badge.contains(badgeCenterHit);

      // Clicking badge in normal reading view opens popover (must not be misclassified as outside click!)
      badge.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: badgeRect.left + 6, clientY: badgeRect.top + 6 }));
      badge.click();
      await wait(120);
      const popoverOpened = Boolean(document.querySelector('.ag-ann-popover'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await wait(80);

      // Mount fullscreen Antigravity table/chart modal at z-index: 5000 covering nav dot & badge
      const backdrop = document.createElement('div');
      backdrop.setAttribute('data-testid', 'modal-backdrop');
      backdrop.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:5000;';
      const modalWrap = document.createElement('div');
      modalWrap.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:5000;';
      const modal = document.createElement('div');
      modal.setAttribute('data-testid', 'markdown-table-modal');
      modal.setAttribute('role', 'dialog');
      modal.style.cssText = 'width:100vw;height:100vh;background:#fff;color:#111;';
      modal.textContent = 'Fullscreen table/chart modal';
      modalWrap.appendChild(modal);
      document.body.appendChild(backdrop);
      document.body.appendChild(modalWrap);
      await wait(60);

      const modalZ = Number(getComputedStyle(modalWrap).zIndex);
      const hitAtDotUnderModal = document.elementFromPoint(dotRect.left + 2, dotRect.top + 2);
      const hitAtBadgeUnderModal = document.elementFromPoint(badgeRect.left + badgeRect.width / 2, badgeRect.top + badgeRect.height / 2);

      document.getElementById('result').textContent = JSON.stringify({
        errors,
        marginDirectBody,
        marginNotInPortal,
        marginTheme,
        marginZ,
        paintZ,
        navDotZ,
        modalZ,
        badgeHitOk,
        popoverOpened,
        dotCoveredByModal: Boolean(hitAtDotUnderModal && (hitAtDotUnderModal === modal || modal.contains(hitAtDotUnderModal))),
        badgeCoveredByModal: Boolean(hitAtBadgeUnderModal && (hitAtBadgeUnderModal === modal || modal.contains(hitAtBadgeUnderModal))),
      });
    })();
  </script>
</body>
</html>`;

  try {
    const htmlPath = path.join(tmpDir, 'zindex-harness.html');
    fs.writeFileSync(htmlPath, html, 'utf8');
    const domOut = execFileSync(
      chrome,
      ['--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1280,820', '--virtual-time-budget=6000', '--dump-dom', `file://${htmlPath}`],
      { encoding: 'utf8', timeout: 25_000, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const m = domOut.match(/<pre id="result">([\s\S]*?)<\/pre>/);
    assert.ok(m?.[1], 'z-index regression harness must produce JSON result');
    const res = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));

    assert.deepEqual(res.errors, []);
    assert.equal(res.marginDirectBody, true, '#ag-chat-annotator-margin-layer must be mounted directly on document.body');
    assert.equal(res.marginNotInPortal, true, '#ag-chat-annotator-margin-layer must be decoupled from top-level portal');
    assert.equal(res.marginTheme, 'dark', 'margin-layer must sync dark data-theme');
    assert.equal(res.marginZ, 16, 'margin-layer z-index must sit at 16 (above nav z-10, below sidebar z-20 & modal z-5000)');
    assert.equal(res.paintZ, 15, 'paint-layer z-index must sit at 15 (below margin-layer & modal z-5000)');
    assert.equal(res.navDotZ, 1, 'nav-dot z-index must sit at 1 inside margin-layer');
    assert.ok(res.modalZ > res.marginZ && res.modalZ > res.paintZ, 'fullscreen modal z-index must strictly exceed margin & paint layers');
    assert.equal(res.badgeHitOk, true, 'margin badge must remain clickable in normal reading view');
    assert.equal(res.popoverOpened, true, 'clicking margin badge must open detail popover');
    assert.equal(res.dotCoveredByModal, true, 'nav dot must stay strictly underneath fullscreen modal');
    assert.equal(res.badgeCoveredByModal, true, 'margin badge must stay strictly underneath fullscreen modal');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
