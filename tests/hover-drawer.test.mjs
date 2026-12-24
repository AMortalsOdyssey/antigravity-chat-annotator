import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';

const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => fs.existsSync(p));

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
    args.push(`--screenshot=${screenshotPath}`, `file://${htmlPath}`);
  } else {
    args.push('--dump-dom', `file://${htmlPath}`);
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
    const searchInput = drawer.querySelector('.ag-ann-search');
    searchInput.focus();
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

    // 7. Direct click on FAB opens in pinned mode (mouse leave does NOT auto-collapse)
    fab.click();
    await wait(80);
    const stPinned = window.__agChatAnnotator.getState();
    const clickPinned = stPinned.drawerOpen === true && stPinned.drawerHoverMode === false;
    drawer.dispatchEvent(new MouseEvent('mouseleave', { clientX: dr.left - 140, clientY: dr.top + 50 }));
    await wait(340);
    const pinnedSurvivedLeave = window.__agChatAnnotator.getState().drawerOpen === true;

    const docOverflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    document.getElementById('result').textContent = JSON.stringify({
      brushStayedClosed,
      hoverOpened,
      drawerOpenAttr,
      fabYielded,
      hasGpuTransition,
      stayedOpenWhileTyping,
      collapsedAfterBlur,
      fabRestored,
      reopenedByHover,
      graceReenterKeptOpen,
      collapsedOnLeave,
      settledAfterCollapse,
      closeAntiBounceOk,
      clickPinned,
      pinnedSurvivedLeave,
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
  assert.equal(res.stayedOpenWhileTyping, true, 'search input focus must block auto-collapse');
  assert.equal(res.collapsedAfterBlur, true, 'blurring input with cursor outside must smoothly collapse');
  assert.equal(res.fabRestored, true, 'FAB must glide back when drawer collapses');
  assert.equal(res.reopenedByHover, true, 're-hovering FAB must open drawer again');
  assert.equal(res.graceReenterKeptOpen, true, 're-entering drawer during 240ms grace must cancel collapse');
  assert.equal(res.collapsedOnLeave, true, 'leaving drawer must smoothly collapse after grace');
  assert.equal(res.settledAfterCollapse, true, 'collapsed drawer must settle to zero-GPU backdrop-filter none');
  assert.equal(res.closeAntiBounceOk, true, 'clicking close button must suppress immediate FAB hover bounce-back');
  assert.equal(res.clickPinned, true, 'clicking FAB must open in pinned mode');
  assert.equal(res.pinnedSurvivedLeave, true, 'pinned drawer must stay open when cursor leaves');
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
