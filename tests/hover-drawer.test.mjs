import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

const CHROME = findChromeExecutable();

const SCRATCH = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'ag-ann-v25-test');

function runHeadless(htmlPath, { screenshotPath = '', timeout = 25000 } = {}) {
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1360,840',
    '--force-device-scale-factor=2',
    '--virtual-time-budget=8000',
  ];
  if (screenshotPath) {
    args.push(`--screenshot=${screenshotPath}`, toFileUrl(htmlPath));
  } else {
    args.push('--dump-dom', toFileUrl(htmlPath));
  }
  return execFileSync(CHROME, args, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'] });
}

test('Chromium E2E + visual QA: FAB hover-expand & leave-collapse Drawer with smooth GPU transition, input guard, mid-close re-enter, anti-bounce close, and click-to-pin', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();

  const seedDb = {
    'conv-hover-1': {
      conversationId: 'conv-hover-1',
      conversationTitle: '悬停动效验收会话',
      projectId: 'proj-hover',
      projectName: 'HoverLab',
      archived: false,
      hostStatus: 'active',
      updatedAt: '2026-12-24T09:00:00.000Z',
      annotations: [
        {
          id: 'ann_h1',
          color: 'amber',
          style: 'marker',
          anchor: { exact: '右上角悬浮按钮悬停自动展开抽屉', prefix: '核心体验：', suffix: '，鼠标移走后丝滑收起', textOffset: 5 },
          comments: [{ id: 'c1', body: '动效丝滑不卡顿', author: 'user', createdAt: '2026-12-24T09:01:00.000Z' }],
          resolved: false,
          createdAt: '2026-12-24T09:00:00.000Z',
        },
        {
          id: 'ann_h2',
          color: 'cobalt',
          style: 'marker',
          anchor: { exact: '鼠标移走后丝滑收起', prefix: '自动展开抽屉，', suffix: '。', textOffset: 22 },
          comments: [],
          resolved: false,
          createdAt: '2026-12-24T09:02:00.000Z',
        },
      ],
    },
  };

  function makePage({ theme = 'light', interactive = true } = {}) {
    const isDark = theme === 'dark';
    return `<!doctype html>
<html class="${isDark ? 'dark' : ''}">
<head><meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: ${isDark ? '#14161c' : '#ffffff'}; color: ${isDark ? '#f3f4f6' : '#18181b'}; }
  .shell { display: flex; height: 100vh; }
  aside.sb { width: 220px; border-right: 1px solid ${isDark ? '#272a34' : '#e5e7eb'}; padding: 14px; font-size: 13px; }
  [data-testid="conversation-view"] { flex: 1; padding: 56px 56px; overflow-y: auto; }
</style>
</head>
<body class="${isDark ? 'dark' : ''}">
<div class="shell">
  <aside class="sb">
    <div data-testid="conversation-row-sidebar" data-cascade-id="conv-hover-1" data-active="true">悬停动效验收会话</div>
  </aside>
  <main data-testid="conversation-view" data-cascade-id="conv-hover-1">
    <h2>抽屉悬停交互验收</h2>
    <p>核心体验：右上角悬浮按钮悬停自动展开抽屉，鼠标移走后丝滑收起。</p>
  </main>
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
    await wait(120);

    const fab = document.querySelector('.ag-ann-fab');
    const fr = fab.getBoundingClientRect();

    ${
      interactive
        ? `
    // 1. Quick brush past FAB (<85ms) MUST NOT open drawer
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 10, clientY: fr.top + 10 }));
    await wait(35);
    fab.dispatchEvent(new MouseEvent('mouseleave', { clientX: fr.left - 80, clientY: fr.top + 10 }));
    await wait(90);
    const brushStayedClosed = !window.__agChatAnnotator.getState().drawerOpen;

    // 2. Genuine hover on FAB (>=85ms) expands drawer smoothly in hover mode + yields FAB
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(130);
    const stHoverOpen = window.__agChatAnnotator.getState();
    const drawer = document.querySelector('.ag-ann-drawer');
    const hoverOpened = stHoverOpen.drawerOpen && stHoverOpen.drawerHoverMode === true;
    const drawerOpenAttr = drawer?.getAttribute('data-open') === '1';
    const fabYielded = fab.getAttribute('data-drawer-open') === '1';
    const hasGpuTransition = getComputedStyle(drawer).transitionProperty.includes('transform');

    // 3. Focusing search input guards against mouseleave auto-collapse
    const dr = drawer.getBoundingClientRect();
    drawer.dispatchEvent(new MouseEvent('mouseenter', { clientX: dr.left + 40, clientY: dr.top + 40 }));
    await wait(32);
    const searchInput = drawer.querySelector('.ag-ann-search');
    searchInput.focus();
    const focusDebug = {
      activeTag: document.activeElement?.tagName || '',
      activeClass: document.activeElement?.className || '',
      searchVis: searchInput ? getComputedStyle(searchInput).visibility : '',
      drawerVis: drawer ? getComputedStyle(drawer).visibility : '',
      hasFocus: document.hasFocus(),
    };
    drawer.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 120, clientY: dr.top + 40 }));
    await wait(320);
    const stayedOpenWhileTyping = window.__agChatAnnotator.getState().drawerOpen === true;

    // 4. Blurring search input while mouse is outside collapses drawer smoothly
    searchInput.blur();
    drawer.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await wait(340);
    const collapsedAfterBlur = window.__agChatAnnotator.getState().drawerOpen === false && drawer.getAttribute('data-open') === '0';
    const fabRestored = fab.getAttribute('data-drawer-open') === '0';

    // 5. Re-hovering FAB opens again, and moving mouse off drawer smoothly collapses after 240ms
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(130);
    const reopenedByHover = window.__agChatAnnotator.getState().drawerOpen === true;
    drawer.dispatchEvent(new MouseEvent('mouseenter', { clientX: dr.left + 50, clientY: dr.top + 50 }));
    drawer.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 140, clientY: dr.top + 50 }));
    await wait(110);
    // Mid-grace re-enter keeps it open!
    drawer.dispatchEvent(new MouseEvent('mouseenter', { clientX: dr.left + 50, clientY: dr.top + 50 }));
    await wait(240);
    const graceReenterKeptOpen = window.__agChatAnnotator.getState().drawerOpen === true;
    // Now actually leave and let it collapse + settle
    drawer.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 140, clientY: dr.top + 50 }));
    await wait(320);
    const collapsedOnLeave = window.__agChatAnnotator.getState().drawerOpen === false && drawer.getAttribute('data-open') === '0';
    await wait(280);
    const settledAfterCollapse = drawer.getAttribute('data-settled') === '1';

    // 6. Clicking × closes with 550ms anti-bounce cooldown so FAB under cursor does NOT bounce back open
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(130);
    const closeBtn = drawer.querySelector('.ag-ann-drawer-head-acts button[title*="Esc"]');
    closeBtn.click();
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(140);
    const closeAntiBounceOk = window.__agChatAnnotator.getState().drawerOpen === false;

    // 7. Direct click on FAB opens in auto-collapse mode (drawerHoverMode === true) and collapses on leave
    fab.click();
    await wait(80);
    const stClicked = window.__agChatAnnotator.getState();
    const clickAutoCollapseMode = stClicked.drawerOpen === true && stClicked.drawerHoverMode === true;
    drawer.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 140, clientY: dr.top + 50 }));
    await wait(340);
    const clickedCollapsedOnLeave = window.__agChatAnnotator.getState().drawerOpen === false;

    // 8. Hover-open (drag bridge armed) + gentle click on FAB disarms bridge and still auto-collapses on leave
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(130);
    const bridgeWasArmed = window.__agChatAnnotator.getState().fabDragBridgeActive === true;
    fab.click();
    await wait(60);
    const stAfterBridgeClick = window.__agChatAnnotator.getState();
    const bridgeClickDisarmedAndAuto =
      stAfterBridgeClick.drawerOpen === true &&
      stAfterBridgeClick.fabDragBridgeActive === false &&
      stAfterBridgeClick.drawerHoverMode === true;
    drawer.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 140, clientY: dr.top + 50 }));
    await wait(340);
    const bridgeClickCollapsedOnLeave = window.__agChatAnnotator.getState().drawerOpen === false;

    // 9. Leaving FAB directly outside drawer (without entering drawer) collapses smoothly
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(130);
    fab.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 140, clientY: fr.top + 12 }));
    await wait(340);
    const fabDirectLeaveCollapsed = window.__agChatAnnotator.getState().drawerOpen === false;

    // 10. Clicking outside drawer (main chat area) collapses drawer immediately
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(130);
    document.querySelector('[data-testid="conversation-view"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 300, clientY: 300 }));
    await wait(60);
    const outsideClickCollapsed = window.__agChatAnnotator.getState().drawerOpen === false;

    // 11. Focusing <select> inside drawer does NOT permanently trap drawer open once mouse moves outside
    fab.click();
    await wait(80);
    const scopeBtns = drawer.querySelectorAll('.ag-ann-scope-btn');
    scopeBtns[1]?.click(); // Project scope shows <select>
    await wait(140);
    const selEl = drawer.querySelector('select.ag-ann-select');
    selEl?.focus();
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 280, clientY: 280, bubbles: true }));
    await wait(340);
    const selectBlurredAndCollapsed =
      Boolean(selEl) &&
      document.activeElement !== selEl &&
      window.__agChatAnnotator.getState().drawerOpen === false;

    const docOverflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    document.getElementById('result').textContent = JSON.stringify({
      brushStayedClosed,
      hoverOpened,
      drawerOpenAttr,
      fabYielded,
      hasGpuTransition,
      focusDebug,
      stayedOpenWhileTyping,
      collapsedAfterBlur,
      fabRestored,
      reopenedByHover,
      graceReenterKeptOpen,
      collapsedOnLeave,
      settledAfterCollapse,
      closeAntiBounceOk,
      clickAutoCollapseMode,
      clickedCollapsedOnLeave,
      bridgeWasArmed,
      bridgeClickDisarmedAndAuto,
      bridgeClickCollapsedOnLeave,
      fabDirectLeaveCollapsed,
      outsideClickCollapsed,
      selectBlurredAndCollapsed,
      docOverflowX,
      errors,
    });
    `
        : `
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(800);
    `
    }
  })();
</script>
</body>
</html>`;
  }

  const e2ePath = path.join(SCRATCH, 'v25-hover-e2e.html');
  fs.writeFileSync(e2ePath, makePage({ theme: 'light', interactive: true }));
  const dom = runHeadless(e2ePath);
  const m = dom.match(/<pre id="result">([\s\S]*?)<\/pre>/);
  assert.ok(m, 'must output JSON result');
  const res = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));

  assert.deepEqual(res.errors, []);
  assert.equal(res.brushStayedClosed, true, 'quick brush past FAB must not trigger accidental open');
  assert.equal(res.hoverOpened, true, 'hovering FAB >=85ms must open drawer in hover mode');
  assert.equal(res.drawerOpenAttr, true, 'drawer must set data-open=1');
  assert.equal(res.fabYielded, true, 'FAB must smoothly yield via data-drawer-open=1');
  assert.equal(res.hasGpuTransition, true, 'drawer must use GPU transform transition');
  assert.equal(res.stayedOpenWhileTyping, true, `search input focus must block auto-collapse (focusDebug=${JSON.stringify(res.focusDebug)})`);
  assert.equal(res.collapsedAfterBlur, true, 'blurring input with cursor outside must smoothly collapse');
  assert.equal(res.fabRestored, true, 'FAB must glide back when drawer collapses');
  assert.equal(res.reopenedByHover, true, 're-hovering FAB must open drawer again');
  assert.equal(res.graceReenterKeptOpen, true, 're-entering drawer during 240ms grace must cancel collapse');
  assert.equal(res.collapsedOnLeave, true, 'leaving drawer must smoothly collapse after grace');
  assert.equal(res.settledAfterCollapse, true, 'collapsed drawer must settle to zero-GPU backdrop-filter none');
  assert.equal(res.closeAntiBounceOk, true, 'clicking close button must suppress immediate FAB hover bounce-back');
  assert.equal(res.clickAutoCollapseMode, true, 'clicking FAB must open in auto-collapse mode');
  assert.equal(res.clickedCollapsedOnLeave, true, 'click-opened drawer must collapse when cursor leaves');
  assert.equal(res.bridgeWasArmed, true, 'hover-open must arm drag bridge');
  assert.equal(res.bridgeClickDisarmedAndAuto, true, 'clicking drag-bridge FAB must disarm bridge and stay in auto-collapse mode');
  assert.equal(res.bridgeClickCollapsedOnLeave, true, 'drawer after drag-bridge click must collapse on leave');
  assert.equal(res.fabDirectLeaveCollapsed, true, 'leaving FAB directly outside drawer must collapse drawer');
  assert.equal(res.outsideClickCollapsed, true, 'clicking outside drawer must collapse drawer immediately');
  assert.equal(res.selectBlurredAndCollapsed, true, 'moving mouse outside drawer must blur focused <select> and auto-collapse');
  assert.equal(res.docOverflowX, 0, 'zero horizontal overflow');

  // Light & Dark visual QA screenshots (hover-expanded drawer)
  for (const theme of ['light', 'dark']) {
    const p = path.join(SCRATCH, `v25-hover-${theme}.html`);
    const shot = path.join(SCRATCH, `v25-hover-drawer-${theme}.png`);
    fs.writeFileSync(p, makePage({ theme, interactive: false }));
    runHeadless(p, { screenshotPath: shot });
    assert.ok(fs.existsSync(shot) && fs.statSync(shot).size > 12000, `${theme} visual QA screenshot must be generated`);
  }
});

test('Chromium E2E + visual QA: split-pane Drawer anchors strictly inside active Left / Narrow / Vertical split pane and adapts width without overflowing into neighbor pane', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();

  const splitDb = {
    'conv-left': {
      conversationId: 'conv-left',
      conversationTitle: '左分屏对话',
      projectId: 'proj-split',
      projectName: 'SplitLab',
      archived: false,
      hostStatus: 'active',
      updatedAt: '2026-12-24T09:20:00.000Z',
      annotations: [
        {
          id: 'ann_l1',
          color: 'coral',
          style: 'marker',
          anchor: { exact: '左分屏核心结论', prefix: '', suffix: '', textOffset: 0 },
          comments: [{ id: 'cl1', body: '左分屏评论', author: 'user', createdAt: '2026-12-24T09:21:00.000Z' }],
          resolved: false,
          createdAt: '2026-12-24T09:20:00.000Z',
        },
      ],
    },
    'conv-right': {
      conversationId: 'conv-right',
      conversationTitle: '右分屏对话',
      projectId: 'proj-split',
      projectName: 'SplitLab',
      archived: false,
      hostStatus: 'active',
      updatedAt: '2026-12-24T09:22:00.000Z',
      annotations: [
        {
          id: 'ann_r1',
          color: 'cobalt',
          style: 'marker',
          anchor: { exact: '右分屏核心结论', prefix: '', suffix: '', textOffset: 0 },
          comments: [],
          resolved: false,
          createdAt: '2026-12-24T09:22:00.000Z',
        },
      ],
    },
  };

  function makeSplitPage({ leftWidth = 520, vertical = false, theme = 'light', interactive = true } = {}) {
    const isDark = theme === 'dark';
    return `<!doctype html>
<html class="${isDark ? 'dark' : ''}">
<head><meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: ${isDark ? '#14161c' : '#ffffff'}; color: ${isDark ? '#f3f4f6' : '#18181b'}; }
  .shell { display: flex; height: 100vh; }
  aside.sb { width: 220px; flex-shrink: 0; border-right: 1px solid ${isDark ? '#272a34' : '#e5e7eb'}; padding: 14px; font-size: 13px; }
  [data-split-root] { flex: 1; display: flex; flex-direction: ${vertical ? 'column' : 'row'}; min-width: 0; min-height: 0; }
  .pane-a { ${vertical ? 'height: 410px; flex-shrink: 0; border-bottom: 1px solid ' + (isDark ? '#272a34' : '#e5e7eb') + ';' : `width: ${leftWidth}px; flex-shrink: 0; border-right: 1px solid ` + (isDark ? '#272a34' : '#e5e7eb') + ';'} display: flex; }
  .pane-b { flex: 1; display: flex; min-width: 0; min-height: 0; }
  [data-testid="conversation-view"] { flex: 1; padding: 54px 28px; overflow-y: auto; min-width: 0; }
</style>
</head>
<body class="${isDark ? 'dark' : ''}">
<div class="shell">
  <aside class="sb">
    <div data-testid="conversation-row-sidebar" data-cascade-id="conv-left">左分屏对话</div>
    <div data-testid="conversation-row-sidebar" data-cascade-id="conv-right">右分屏对话</div>
  </aside>
  <div data-split-root>
    <div data-tiling-pane data-focused="true" class="pane-a">
      <main data-testid="conversation-view" data-cascade-id="conv-left">
        <h3>左分屏对话</h3>
        <p>左分屏核心结论：抽屉应当就地展开在左分屏范围内。</p>
      </main>
    </div>
    <div data-tiling-pane data-focused="false" class="pane-b">
      <main data-testid="conversation-view" data-cascade-id="conv-right">
        <h3>右分屏对话</h3>
        <p>右分屏核心结论：不能被左分屏的抽屉越界盖住。</p>
      </main>
    </div>
  </div>
</div>
<pre id="result"></pre>
<script>
  localStorage.clear();
  localStorage.setItem('ag_chat_annotator_fallback_v1', ${JSON.stringify(JSON.stringify(splitDb))});
  ${bundle}
  (async function run() {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(140);
    const leftConv = document.querySelector('[data-cascade-id="conv-left"][data-testid="conversation-view"]');
    const rightConv = document.querySelector('[data-cascade-id="conv-right"][data-testid="conversation-view"]');
    const fab = document.querySelector('.ag-ann-fab');
    const fr = fab.getBoundingClientRect();

    // Hover FAB in Left/Top active pane
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: fr.left + 12, clientY: fr.top + 12 }));
    await wait(${interactive ? 600 : 800});
    const drawer = document.querySelector('.ag-ann-drawer');
    const lr = leftConv.getBoundingClientRect();
    const rr = rightConv.getBoundingClientRect();
    const drA = drawer.getBoundingClientRect();
    const compactA = drawer.getAttribute('data-compact');
    const drawerInsidePaneA =
      drA.left >= lr.left &&
      drA.right <= lr.right + 1 &&
      drA.top >= lr.top &&
      drA.bottom <= lr.bottom + 1;
    const fabInsideDrawerA =
      fr.left >= drA.left && fr.right <= drA.right + 4 && fr.top >= drA.top && fr.bottom <= drA.bottom;

    ${
      interactive
        ? `
    // Switch active pane to Right/Bottom pane by mousedown + hover FAB -> drawer must move into Right/Bottom pane!
    window.__agChatAnnotator.toggleDrawer(false);
    await wait(60);
    rightConv.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: rr.left + 40, clientY: rr.top + 80 }));
    await wait(80);
    const frB = fab.getBoundingClientRect();
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: frB.left + 12, clientY: frB.top + 12 }));
    await wait(600);
    const drB = drawer.getBoundingClientRect();
    const drawerInsidePaneB =
      drB.left >= rr.left &&
      drB.right <= rr.right + 1 &&
      drB.top >= rr.top &&
      drB.bottom <= rr.bottom + 1;
    const docOverflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    document.getElementById('result').textContent = JSON.stringify({
      drawerInsidePaneA,
      fabInsideDrawerA,
      drawerInsidePaneB,
      compactA,
      widthA: Math.round(drA.width),
      widthB: Math.round(drB.width),
      docOverflowX,
    });
    `
        : ''
    }
  })();
</script>
</body>
</html>`;
  }

  // 1. Horizontal Split (medium 520px Left Pane + 620px Right Pane)
  const hPath = path.join(SCRATCH, 'v253-split-horiz.html');
  fs.writeFileSync(hPath, makeSplitPage({ leftWidth: 520, vertical: false, theme: 'light', interactive: true }));
  const hRes = JSON.parse(runHeadless(hPath).match(/<pre id="result">([\s\S]*?)<\/pre>/)[1].replace(/&quot;/g, '"'));
  assert.equal(hRes.drawerInsidePaneA, true, 'Drawer must unfold strictly inside active Left Pane');
  assert.equal(hRes.fabInsideDrawerA, true, 'Left Pane FAB must sit inside unfolded Left Pane Drawer');
  assert.equal(hRes.drawerInsidePaneB, true, 'Switching to Right Pane must unfold Drawer inside Right Pane');
  assert.ok(hRes.widthA <= 332 && hRes.widthA >= 288, `medium 520px pane should adapt drawer width smoothly (got ${hRes.widthA})`);
  assert.equal(hRes.compactA, '1', 'narrow/medium <=332px adapted drawer should enable compact mode');
  assert.equal(hRes.docOverflowX, 0, 'zero horizontal overflow');

  // 2. Narrow 340px Left Split Pane (adaptive compact width)
  const nPath = path.join(SCRATCH, 'v253-split-narrow.html');
  fs.writeFileSync(nPath, makeSplitPage({ leftWidth: 340, vertical: false, theme: 'light', interactive: true }));
  const nRes = JSON.parse(runHeadless(nPath).match(/<pre id="result">([\s\S]*?)<\/pre>/)[1].replace(/&quot;/g, '"'));
  assert.equal(nRes.drawerInsidePaneA, true, 'Drawer must stay strictly inside 340px narrow Left Pane');
  assert.ok(nRes.widthA <= 320 && nRes.widthA >= 260, `340px pane drawer width should adapt cleanly (got ${nRes.widthA})`);
  assert.equal(nRes.compactA, '1');
  assert.equal(nRes.docOverflowX, 0);

  // 3. Vertical Split (410px Top Pane + 430px Bottom Pane)
  const vPath = path.join(SCRATCH, 'v253-split-vert.html');
  fs.writeFileSync(vPath, makeSplitPage({ vertical: true, theme: 'light', interactive: true }));
  const vRes = JSON.parse(runHeadless(vPath).match(/<pre id="result">([\s\S]*?)<\/pre>/)[1].replace(/&quot;/g, '"'));
  assert.equal(vRes.drawerInsidePaneA, true, 'Vertical split Top Pane Drawer must stay inside Top Pane');
  assert.equal(vRes.drawerInsidePaneB, true, 'Vertical split Bottom Pane Drawer must stay inside Bottom Pane');
  assert.equal(vRes.docOverflowX, 0);

  // 4. Visual QA screenshots (Left Pane hovered open in Light & Dark split screen)
  for (const theme of ['light', 'dark']) {
    const p = path.join(SCRATCH, `v253-split-${theme}.html`);
    const shot = path.join(SCRATCH, `v253-split-drawer-${theme}.png`);
    fs.writeFileSync(p, makeSplitPage({ leftWidth: 520, vertical: false, theme, interactive: false }));
    runHeadless(p, { screenshotPath: shot });
    assert.ok(fs.existsSync(shot) && fs.statSync(shot).size > 12000, `${theme} split-pane visual QA screenshot must be generated`);
  }
});

test('Chromium E2E: Plan B hover-open drag bridge, 16px unlock for close button, 3-edge magnetic snap (right/left/top), and dynamic unknown Find-bar height auto-dodge', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();

  const html = `<!doctype html>
<html class="light">
<head><meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #fff; color: #18181b; }
  .shell { display: flex; height: 100vh; }
  aside.sb { width: 220px; border-right: 1px solid #e5e7eb; padding: 14px; font-size: 13px; }
  [data-testid="conversation-view"] { flex: 1; padding: 56px 56px; overflow-y: auto; position: relative; }
  .mock-find {
    position: fixed;
    top: 48px;
    right: 14px;
    width: 340px;
    height: 44px;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid rgba(15,23,42,0.14);
    box-shadow: 0 6px 18px rgba(15,23,42,0.12);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
    z-index: 9000;
  }
</style>
</head>
<body>
<div class="shell">
  <aside class="sb">
    <div data-testid="conversation-row-sidebar" data-cascade-id="conv-dock-1" data-active="true">磁吸与动态避让验收</div>
  </aside>
  <main data-testid="conversation-view" data-cascade-id="conv-dock-1">
    <h2>方案 B 拖拽桥 + 三边磁吸 + 动态避让搜索栏</h2>
    <p>测试悬停原位拖动、位移超过 16px 解锁关闭按钮、三边磁吸和任意高度搜索栏动态避让。</p>
  </main>
</div>
<pre id="result"></pre>
<script>
  localStorage.clear();
  ${bundle}
  (async function run() {
    const errors = [];
    window.addEventListener('error', (e) => errors.push(String(e.message)));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(140);

    const fab = document.querySelector('.ag-ann-fab');
    const conv = document.querySelector('[data-testid="conversation-view"]');
    const cr = conv.getBoundingClientRect();

    // 1. Hover FAB -> Drawer opens AND Plan B drag bridge is armed right at hover origin!
    const f0 = fab.getBoundingClientRect();
    const ox = f0.left + 14;
    const oy = f0.top + 14;
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: ox, clientY: oy }));
    await wait(130);
    const bridgeArmedOnHover =
      window.__agChatAnnotator.getState().drawerOpen === true &&
      window.__agChatAnnotator.getState().fabDragBridgeActive === true &&
      fab.getAttribute('data-drag-bridge') === '1';

    // 2. Small jitter (<= 16px) keeps bridge armed; moving > 16px disarms bridge so Drawer × is unlocked!
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: ox - 8, clientY: oy + 4, bubbles: true }));
    const stayedArmedUnder16 = window.__agChatAnnotator.getState().fabDragBridgeActive === true;
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: ox - 28, clientY: oy + 6, bubbles: true }));
    const disarmedOver16 =
      window.__agChatAnnotator.getState().fabDragBridgeActive === false &&
      fab.getAttribute('data-drag-bridge') === '0';
    // Close drawer cleanly
    document.querySelector('.ag-ann-drawer-head-acts button[title*="Esc"]').click();
    await wait(600);

    // 3. Re-hover to open drawer with drag bridge armed, then press & drag > 4px toward LEFT edge -> closes drawer, shows preview, snaps to LEFT!
    const f1 = fab.getBoundingClientRect();
    fab.dispatchEvent(new MouseEvent('mouseenter', { clientX: f1.left + 12, clientY: f1.top + 12 }));
    await wait(130);
    const armedBeforeDrag = window.__agChatAnnotator.getState().fabDragBridgeActive === true;
    fab.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: f1.left + 12, clientY: f1.top + 12, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: cr.left + 40, clientY: cr.top + 260, bubbles: true }));
    await wait(30);
    const drawerClosedOnDragStart = window.__agChatAnnotator.getState().drawerOpen === false;
    const previewShownDuringDrag = Boolean(document.querySelector('.ag-ann-dock-preview'));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: cr.left + 40, clientY: cr.top + 260, bubbles: true }));
    await wait(300);
    const dockAfterLeft = window.__agChatAnnotator.getState().fabDock;
    const fabRectLeft = fab.getBoundingClientRect();
    const previewGoneAfterDrop = !document.querySelector('.ag-ann-dock-preview');
    // Open drawer while docked LEFT -> drawer must anchor to LEFT edge and spring from left (never right +10px)!
    window.__agChatAnnotator.toggleDrawer(true);
    await wait(380);
    const drawerElLeft = document.querySelector('.ag-ann-drawer');
    const drawerRectLeft = drawerElLeft.getBoundingClientRect();
    const drawerAnchoredLeft =
      drawerElLeft.getAttribute('data-dock-edge') === 'left' &&
      drawerElLeft.getAttribute('data-open') === '1' &&
      Math.abs(parseFloat(drawerElLeft.style.left) - (cr.left + 12)) <= 2 &&
      drawerElLeft.style.transformOrigin.startsWith('20px') &&
      drawerRectLeft.left >= cr.left &&
      drawerRectLeft.left <= cr.left + 15;
    window.__agChatAnnotator.toggleDrawer(false);
    await wait(300);

    // 4. Drag to TOP center -> snaps to TOP edge!
    const f2 = fab.getBoundingClientRect();
    fab.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: f2.left + 12, clientY: f2.top + 12, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: cr.left + cr.width * 0.5, clientY: cr.top + 22, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: cr.left + cr.width * 0.5, clientY: cr.top + 22, bubbles: true }));
    await wait(90);
    const dockAfterTop = window.__agChatAnnotator.getState().fabDock;

    // 5. Drag to bottom-center (forbidden bottom!) -> MUST magnetically snap to left/right/top (never bottom!)
    const f3 = fab.getBoundingClientRect();
    fab.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: f3.left + 12, clientY: f3.top + 12, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: cr.right - 60, clientY: cr.bottom - 30, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: cr.right - 60, clientY: cr.bottom - 30, bubbles: true }));
    await wait(90);
    const dockAfterBottomRight = window.__agChatAnnotator.getState().fabDock;

    // Reset to default top-right for Find-bar auto-dodge tests
    window.__agChatAnnotator.updateSettings({ fabDock: { edge: 'right', ratio: 0 } });
    await wait(320);
    const baseFabTop = Math.round(fab.getBoundingClientRect().top);

    // 6. Future-proof dynamic Find-bar auto-dodge: mount UNKNOWN floating search bar (NO data-testid!) with custom 76px height
    const findBar = document.createElement('div');
    findBar.className = 'mock-find';
    findBar.style.height = '76px';
    const findInput = document.createElement('input');
    findInput.type = 'text';
    findInput.placeholder = 'Search anything';
    findBar.appendChild(findInput);
    document.body.appendChild(findBar);
    findInput.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', metaKey: true, bubbles: true }));
    await wait(360);
    const findRect76 = findBar.getBoundingClientRect();
    const fabTopDodge76 = Math.round(fab.getBoundingClientRect().top);
    const dodged76Cleanly =
      window.__agChatAnnotator.getState().fabDodging === true &&
      fabTopDodge76 >= Math.ceil(findRect76.bottom) + 8;
    const savedDockUnchanged =
      window.__agChatAnnotator.getState().fabDock.edge === 'right' &&
      window.__agChatAnnotator.getState().fabDock.ratio === 0;

    // Dynamically grow Find bar height from 76px -> 118px (e.g. expanded Replace row or future platform redesign) -> ResizeObserver must re-dodge!
    findBar.style.height = '118px';
    await wait(320);
    const findRect118 = findBar.getBoundingClientRect();
    const fabTopDodge118 = Math.round(fab.getBoundingClientRect().top);
    const dodged118Dynamically = fabTopDodge118 >= Math.ceil(findRect118.bottom) + 8;

    // Close Find bar -> FAB glides right back to exact original top-right position!
    findBar.remove();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(360);
    const fabTopRestored = Math.round(fab.getBoundingClientRect().top);
    const restoredAfterClose =
      window.__agChatAnnotator.getState().fabDodging === false &&
      Math.abs(fabTopRestored - baseFabTop) <= 1;

    document.getElementById('result').textContent = JSON.stringify({
      errors,
      bridgeArmedOnHover,
      stayedArmedUnder16,
      disarmedOver16,
      armedBeforeDrag,
      drawerClosedOnDragStart,
      previewShownDuringDrag,
      previewGoneAfterDrop,
      dockAfterLeft,
      fabLeftSnappedNearPaneLeft: Math.abs(fabRectLeft.left - (cr.left + 24)) <= 4,
      drawerAnchoredLeft,
      dockAfterTop,
      dockAfterBottomRight,
      baseFabTop,
      fabTopDodge76,
      dodged76Cleanly,
      savedDockUnchanged,
      fabTopDodge118,
      dodged118Dynamically,
      fabTopRestored,
      restoredAfterClose,
    });
  })();
</script>
</body>
</html>`;

  const p = path.join(SCRATCH, 'v265-drag-dodge-e2e.html');
  fs.writeFileSync(p, html);
  const dom = runHeadless(p);
  const m = dom.match(/<pre id="result">([\s\S]*?)<\/pre>/);
  assert.ok(m, 'v2.6.5 drag/dodge E2E result missing');
  const r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));

  assert.deepEqual(r.errors, []);
  assert.equal(r.bridgeArmedOnHover, true, 'hovering FAB must open drawer and arm Plan B in-place drag bridge');
  assert.equal(r.stayedArmedUnder16, true, 'cursor movement <= 16px must keep drag bridge armed');
  assert.equal(r.disarmedOver16, true, 'cursor movement > 16px must disarm drag bridge and unlock Drawer controls');
  assert.equal(r.armedBeforeDrag, true, 're-hovering FAB must re-arm drag bridge');
  assert.equal(r.drawerClosedOnDragStart, true, 'dragging > 4px from armed bridge must collapse drawer immediately');
  assert.equal(r.previewShownDuringDrag, true, 'magnetic dock preview must render while dragging');
  assert.equal(r.previewGoneAfterDrop, true, 'dock preview must vanish on release');
  assert.equal(r.dockAfterLeft.edge, 'left', 'releasing near left edge must snap to left');
  assert.equal(r.fabLeftSnappedNearPaneLeft, true, 'left-snapped FAB must sit cleanly beside left rail');
  assert.equal(r.drawerAnchoredLeft, true, 'Drawer must anchor to left edge when FAB is docked left');
  assert.equal(r.dockAfterTop.edge, 'top', 'releasing near top edge must snap to top');
  assert.equal(r.dockAfterBottomRight.edge, 'right', 'forbidden bottom drag must magnetically snap to nearest allowed edge (right)');
  assert.equal(r.dodged76Cleanly, true, `FAB must dodge unknown 76px Find bar dynamically (base=${r.baseFabTop}, dodge=${r.fabTopDodge76})`);
  assert.equal(r.savedDockUnchanged, true, 'Find-bar auto-dodge must never mutate saved fabDock preference');
  assert.equal(r.dodged118Dynamically, true, `ResizeObserver must re-dodge when Find bar grows to 118px (got ${r.fabTopDodge118})`);
  assert.equal(r.restoredAfterClose, true, `FAB must return to saved position after Find bar closes (base=${r.baseFabTop}, restored=${r.fabTopRestored})`);
});
