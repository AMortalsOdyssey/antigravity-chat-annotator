import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

const CHROME = findChromeExecutable();
const SCRATCH = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');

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

test('v1.7.0 functional acceptance: marker default, refined watercolor, hover emphasis + tiny × quick-delete + D/Backspace shortcut, zero-jitter Drawer/Hub & Quote jump fix', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'v17-functional.html');

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>v1.7.0 Functional Test</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #ffffff; color: #18181b; display: flex; height: 100vh; overflow: hidden; }
  aside.sidebar { width: 220px; border-right: 1px solid rgba(15,23,42,0.08); background: #f8fafc; padding: 14px 10px; }
  main.main { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; height: 100vh; }
  [data-testid="conversation-view"] { flex: 1; display: flex; flex-direction: column; min-height: 0; }
  [data-testid="autoscroll-viewport"] { flex: 1; overflow-y: auto; padding: 48px 88px 180px; line-height: 1.85; font-size: 15px; }
  .math-tall { display: inline-block; font-size: 19px; line-height: 1.1; font-style: italic; vertical-align: middle; padding: 2px 3px; }
  .spacer { height: 1200px; display: flex; align-items: center; color: #94a3b8; font-size: 13px; }
  .sent-msg { margin-top: 24px; padding: 12px 14px; border-radius: 12px; background: #f1f5f9; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  [data-testid="quote-scope-pill"] { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 6px; background: rgba(56,130,246,0.12); border: 1px solid rgba(56,130,246,0.28); color: #2563eb; font-size: 12px; cursor: pointer; }
  [data-testid="agent-input-box"] { position: fixed; left: 220px; right: 0; bottom: 18px; display: flex; justify-content: center; pointer-events: none; }
  .composer-inner { pointer-events: auto; width: min(640px, calc(100% - 48px)); border-radius: 14px; padding: 10px 14px; background: #fff; border: 1px solid rgba(15,23,42,0.14); }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-v17">v1.7 淡彩与速删验收</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-v17" data-project-id="proj-demo" data-project-name="DemoApp">
      <div data-testid="autoscroll-viewport" id="scroller">
        <h3>一、核心产品决策</h3>
        <p id="p-top">新客冷启走 L1 通道，老客热聊走 L5 通道，避免两套策略互相抵消。</p>
        <p id="p-auto">鼠标划过文字后默认呈现柔和背景色，右上角立刻悬停迷你删除按钮，按 D 键可瞬删。</p>
        <p id="p-math">最优配比为 <strong>对照：单个实验组</strong> = <span class="math-tall">√m</span> : 1，混合公式与加粗时水彩笔应合并为一条平整淡彩带。</p>
        <p id="p-third">第三段用来测试悬停后按 D 快捷键快速删除的交互闭环。</p>
        <div class="spacer">—— 历史对话长内容占位区域（1200px）——</div>
        <div class="sent-msg">
          <span data-testid="quote-scope-pill" id="pill-plugin" data-quote-content="新客冷启走 L1 通道，老客热聊走 L5 通道">❝ Quote · 新客冷启走 L1…</span>
          <span data-testid="quote-scope-pill" id="pill-legacy" data-quote-content="[重点]&#10;新客冷启走 L1 通道，老客热聊走 L5 通道">❝ Quote · 旧版带标签…</span>
          <span data-testid="quote-scope-pill" id="pill-native" data-quote-content="新客冷启走 L1 通道，老客热聊走 L5 通道">❝ Quote · 原生已滚动…</span>
        </div>
        <div class="selection-quote-popup" data-ag-ann-ignore="1">
          <button type="button" data-testid="selection-quote-button" id="btn-native-quote">Quote ⌘L</button>
          <button type="button" data-testid="selection-btw-button" id="btn-native-side">Side Question ⌘E</button>
          <div id="div-spaced-quote"><span>Quote</span> <span>⌘</span> <span>L</span></div>
        </div>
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
    const origMatchMedia = window.matchMedia?.bind(window);
    window.matchMedia = (q) => (String(q).includes('reduced-motion') ? { matches: true, media: q } : origMatchMedia(q));
    document.getElementById('pill-native').addEventListener('click', () => {
      document.getElementById('scroller').scrollTop = 555;
    });

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 80));

      const scroller = document.getElementById('scroller');
      const pAuto = document.getElementById('p-auto');
      const pMath = document.getElementById('p-math');
      const pThird = document.getElementById('p-third');
      const originalTextNode = pAuto.firstChild;

      // 1. Default mode MUST be Quick-Mark (autoHighlight=false), brush='marker', syncNativeQuote=false!
      const initialAutoHighlight = window.__agChatAnnotator.getState().settings.autoHighlight;
      const initialDefaultStyle = window.__agChatAnnotator.getState().settings.defaultStyle;
      const initialSyncNativeQuote = window.__agChatAnnotator.getState().settings.syncNativeQuote;

      const sel = window.getSelection();
      // 1a. In default Quick-Mark mode, selecting text must NOT auto-highlight; only floats enlarged 26×26px .ag-ann-quick-mark pill!
      const rDefault = document.createRange();
      rDefault.setStart(pThird.firstChild, 0);
      rDefault.setEnd(pThird.firstChild, 12);
      sel.removeAllRanges();
      sel.addRange(rDefault);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const countAfterDefaultDrag = window.__agChatAnnotator.getState().count;
      const qmEl = document.querySelector('.ag-ann-quick-mark');
      const quickMarkWidth = qmEl ? qmEl.offsetWidth : 0;

      // Copying (⌘C) must silently dismiss Quick-Mark pill with zero highlight!
      document.dispatchEvent(new Event('copy', { bubbles: true }));
      await new Promise(r => setTimeout(r, 40));
      const quickMarkGoneAfterCopy = !document.querySelector('.ag-ann-quick-mark');

      // Re-select and click Quick-Mark pill -> immediately highlights AND shows enlarged 26×26px × delete pill!
      sel.removeAllRanges();
      sel.addRange(rDefault);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('.ag-ann-quick-mark')?.click();
      await new Promise(r => setTimeout(r, 120));
      const countAfterQuickMarkClick = window.__agChatAnnotator.getState().count;
      const qdAfterMark = document.querySelector('.ag-ann-quick-del');
      const quickDelWidth = qdAfterMark ? qdAfterMark.offsetWidth : 0;
      qdAfterMark?.click();
      await new Promise(r => setTimeout(r, 90));
      const countAfterQuickMarkUndoDel = window.__agChatAnnotator.getState().count;

      // Switch to opt-in "划过即高亮" mode to verify drag auto-highlight, double-click safety, and native Quote/Side auto-cancel!
      window.__agChatAnnotator.updateSettings({ autoHighlight: true });

      // Double-click (detail >= 2) must NEVER auto-highlight even when autoHighlight=true!
      sel.removeAllRanges();
      sel.addRange(rDefault);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, detail: 2 }));
      await new Promise(r => setTimeout(r, 120));
      const countAfterDblClickInAuto = window.__agChatAnnotator.getState().count;
      const quickMarkOnDblClick = Boolean(document.querySelector('.ag-ann-quick-mark'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise(r => setTimeout(r, 40));

      // 1b. Clicking native Quote ⌘L or Side Question ⌘E (or pressing ⌘E) MUST auto-cancel freshly auto-created highlight!
      const rQuote = document.createRange();
      rQuote.setStart(pThird.firstChild, 0);
      rQuote.setEnd(pThird.firstChild, 12);
      sel.removeAllRanges();
      sel.addRange(rQuote);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));
      const countBeforeNativeQuote = window.__agChatAnnotator.getState().count;
      document.getElementById('btn-native-quote').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      const countAfterNativeQuote = window.__agChatAnnotator.getState().count;

      sel.removeAllRanges();
      sel.addRange(rQuote);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));
      document.getElementById('btn-native-side').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      const countAfterNativeSide = window.__agChatAnnotator.getState().count;

      sel.removeAllRanges();
      sel.addRange(rQuote);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', metaKey: true, bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      const countAfterCmdE = window.__agChatAnnotator.getState().count;

      // Layer 1b: Non-button <div> with spaced "Quote ⌘ L" on pointerdown!
      sel.removeAllRanges();
      sel.addRange(rQuote);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));
      document.getElementById('div-spaced-quote').firstChild.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      const countAfterDivSpacedQuote = window.__agChatAnnotator.getState().count;

      // Layer 2a: Pure DOM outcome observer (native Quote pill inserted in composer with NO button click!)
      sel.removeAllRanges();
      sel.addRange(rQuote);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));
      const mockPill = document.createElement('span');
      mockPill.setAttribute('data-testid', 'quote-scope-pill');
      mockPill.textContent = 'Quote';
      document.getElementById('lex-editor').appendChild(mockPill);
      await new Promise(r => setTimeout(r, 140));
      const countAfterDomQuotePill = window.__agChatAnnotator.getState().count;
      const cancelReasonDomQuote = window.__agChatAnnotator.getState().lastCancelReason;
      mockPill.remove();

      // Layer 2b: Pure DOM outcome observer (native Side Question panel opens with NO button click!)
      sel.removeAllRanges();
      sel.addRange(rQuote);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));
      const mockSide = document.createElement('div');
      mockSide.setAttribute('data-testid', 'side-question-panel');
      mockSide.style.cssText = 'position:fixed;right:0;top:0;width:320px;height:400px;';
      document.body.appendChild(mockSide);
      await new Promise(r => setTimeout(r, 140));
      const countAfterDomSidePanel = window.__agChatAnnotator.getState().count;
      const cancelReasonDomSide = window.__agChatAnnotator.getState().lastCancelReason;
      mockSide.remove();

      const r1 = document.createRange();
      r1.setStart(originalTextNode, 0);
      r1.setEnd(originalTextNode, 20);
      sel.removeAllRanges();
      sel.addRange(r1);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));

      const countAfterDrag = window.__agChatAnnotator.getState().count;
      const toolbarNotOpened = !document.querySelector('.ag-ann-toolbar');
      const defaultMarkerActive = CSS.highlights.has('ag-ann-hl-marker-amber');
      const domIntact = pAuto.childNodes.length === 1 && pAuto.firstChild === originalTextNode;

      // 2. Immediately after auto-highlight drag, tiny top-right × delete button MUST appear + hover highlight active!
      const quickDelAppearedAfterDrag = Boolean(document.querySelector('.ag-ann-quick-del'));
      const hoverHighlightAfterDrag = CSS.highlights.has('ag-ann-hl-hover');

      // Click the tiny × button -> immediately deletes the highlight, and Undo Toast restores it!
      document.querySelector('.ag-ann-quick-del')?.click();
      await new Promise(r => setTimeout(r, 90));
      const countAfterQuickDelClick = window.__agChatAnnotator.getState().count;
      const undoBtn = document.querySelector('.ag-ann-toast-undo');
      undoBtn?.click();
      await new Promise(r => setTimeout(r, 90));
      const countAfterUndo = window.__agChatAnnotator.getState().count;

      // 3. Test hover highlight + bare 'd' keyboard shortcut instant delete (and verify 'd' inside input does NOT delete!)
      const r3 = document.createRange();
      r3.setStart(pThird.firstChild, 0);
      r3.setEnd(pThird.firstChild, 18);
      sel.removeAllRanges();
      sel.addRange(r3);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));

      // Move pointer over pThird to trigger hover highlight + tiny ×
      const rect3 = r3.getBoundingClientRect();
      pThird.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: rect3.left + 20, clientY: rect3.top + 8 }));
      await new Promise(r => setTimeout(r, 90));
      const hoverOnThirdActive = CSS.highlights.has('ag-ann-hl-hover') && Boolean(document.querySelector('.ag-ann-quick-del'));

      // Typing bare 'd' inside composer editor must NEVER delete the hovered highlight!
      const lexEd = document.getElementById('lex-editor');
      lexEd.textContent = '继续写方案';
      lexEd.focus();
      lexEd.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 50));
      const safeWhenTypingDInEditor = window.__agChatAnnotator.getState().count === 2;

      // IME composition Option+D inside composer must NOT delete hovered highlight!
      const imeOptDEv = new KeyboardEvent('keydown', { key: '∂', code: 'KeyD', altKey: true, isComposing: true, bubbles: true, cancelable: true });
      lexEd.dispatchEvent(imeOptDEv);
      await new Promise(r => setTimeout(r, 50));
      const safeWhenComposingOptD = window.__agChatAnnotator.getState().count === 2 && !imeOptDEv.defaultPrevented;

      // Pressing Option+D (macOS key='∂', code='KeyD') while composer is focused AND hovering highlight MUST delete it with zero editor pollution!
      const optDEv = new KeyboardEvent('keydown', { key: '∂', code: 'KeyD', altKey: true, bubbles: true, cancelable: true });
      lexEd.dispatchEvent(optDEv);
      await new Promise(r => setTimeout(r, 90));
      const countAfterOptDInEditor = window.__agChatAnnotator.getState().count;
      const optDPreventedInEditor = optDEv.defaultPrevented;
      const editorUnpollutedAfterOptD = lexEd.textContent === '继续写方案';
      const editorKeptFocusAfterOptD = document.activeElement === lexEd;

      // Non-hovered Option+D inside composer must pass through untouched!
      const passEv = new KeyboardEvent('keydown', { key: '∂', code: 'KeyD', altKey: true, bubbles: true, cancelable: true });
      lexEd.dispatchEvent(passEv);
      await new Promise(r => setTimeout(r, 40));
      const optDPassesThroughWhenNotHovered = !passEv.defaultPrevented;

      // Restore via Undo toast, then test Option+Click instant delete without opening Popover!
      document.querySelector('.ag-ann-toast-undo')?.click();
      await new Promise(r => setTimeout(r, 90));
      const countAfterOptDUndo = window.__agChatAnnotator.getState().count;

      pThird.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, altKey: true, clientX: rect3.left + 20, clientY: rect3.top + 8 }));
      await new Promise(r => setTimeout(r, 90));
      const countAfterOptClick = window.__agChatAnnotator.getState().count;
      const popoverAfterOptClick = Boolean(document.querySelector('.ag-ann-popover'));

      // Restore via Undo toast, re-hover, and verify bare 'd' on page (outside composer) still deletes!
      document.querySelector('.ag-ann-toast-undo')?.click();
      await new Promise(r => setTimeout(r, 90));
      lexEd.blur();
      pThird.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: rect3.left + 20, clientY: rect3.top + 8 }));
      await new Promise(r => setTimeout(r, 90));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 90));
      const countAfterKeyD = window.__agChatAnnotator.getState().count;

      // 4. Test refined single-wash watercolor across bold + tall math span (merged into ONE smooth stroke!)
      window.__agChatAnnotator.updateSettings({ defaultStyle: 'watercolor' });
      const rMath = document.createRange();
      rMath.setStart(pMath.firstChild, 0);
      rMath.setEnd(pMath.childNodes[4], 6); // covers "最优配比为 对照：单个实验组 = √m : 1"
      sel.removeAllRanges();
      sel.addRange(rMath);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 140));

      const wcPathsForMathLine = document.querySelectorAll('#ag-chat-annotator-paint-layer svg path').length;
      const wcTextTintActive = CSS.highlights.has('ag-ann-hl-watercolor-amber');
      const paintIsDirectBodyChild = document.getElementById('ag-chat-annotator-paint-layer')?.parentElement === document.body;

      // 5. Click pAuto highlight -> Popover opens -> open brush dropdown (▾) -> switch current to underline & default to wavy!
      const rect1 = r1.getBoundingClientRect();
      pAuto.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: rect1.left + 20, clientY: rect1.top + 8 }));
      await new Promise(r => setTimeout(r, 80));
      const popoverOpenedOnClick = Boolean(document.querySelector('.ag-ann-popover'));

      document.querySelector('.ag-ann-brush-trigger')?.click();
      await new Promise(r => setTimeout(r, 40));
      const brushMenuOpened = Boolean(document.querySelector('.ag-ann-brush-menu'));
      const menuRows = document.querySelectorAll('.ag-ann-brush-menu .ag-ann-menu-row');
      menuRows[2]?.click(); // Switch current highlight to underline
      await new Promise(r => setTimeout(r, 80));
      const underlineBucketActive = CSS.highlights.has('ag-ann-hl-underline-amber');

      document.querySelector('.ag-ann-brush-trigger')?.click();
      await new Promise(r => setTimeout(r, 40));
      document.querySelectorAll('.ag-ann-brush-menu .ag-ann-menu-row')[7]?.click(); // Switch default to wavy
      await new Promise(r => setTimeout(r, 80));
      const defaultSwitchedToWavy = window.__agChatAnnotator.getState().settings.defaultStyle === 'wavy';
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise(r => setTimeout(r, 40));

      // 6. Zero-Jitter Drawer shell persistence + Settings (⚙) + Apply Default To All
      window.__agChatAnnotator.toggleDrawer(true);
      await new Promise(r => setTimeout(r, 120));
      const drawerRef = document.querySelector('.ag-ann-drawer');
      drawerRef.classList.remove('ag-ann-enter');
      const searchRef = document.querySelector('.ag-ann-drawer .ag-ann-search');
      const tabs = document.querySelectorAll('.ag-ann-drawer .ag-ann-tab');
      tabs[1]?.click();
      tabs[2]?.click();
      tabs[0]?.click();
      await new Promise(r => setTimeout(r, 60));
      const drawerSameDomNode = document.querySelector('.ag-ann-drawer') === drawerRef;
      const drawerNoReanimate = !drawerRef.classList.contains('ag-ann-enter');
      const searchSameDomNode = document.querySelector('.ag-ann-drawer .ag-ann-search') === searchRef;

      document.querySelector('.ag-ann-drawer-head-acts button[title*="设置"]')?.click();
      await new Promise(r => setTimeout(r, 50));
      const settingsOpened = Boolean(document.querySelector('.ag-ann-settings') && getComputedStyle(document.querySelector('.ag-ann-settings')).display !== 'none');
      const applyAllBtn = Array.from(document.querySelectorAll('.ag-ann-settings button')).find(b => b.textContent.includes('全部设为'));
      applyAllBtn?.click();
      await new Promise(r => setTimeout(r, 100));
      const wavyBucketAfterApplyAll = CSS.highlights.has('ag-ann-hl-wavy-amber');
      const paintClearedAfterApplyAll = document.querySelectorAll('#ag-chat-annotator-paint-layer svg path').length === 0;
      window.__agChatAnnotator.toggleDrawer(false);

      // 7. Zero-Jitter Wide Hub shell persistence
      await window.__agChatAnnotator.openWideHub('all');
      await new Promise(r => setTimeout(r, 120));
      const hubRef = document.querySelector('.ag-ann-hub-backdrop');
      hubRef.classList.remove('ag-ann-enter');
      document.querySelectorAll('.ag-ann-hub .ag-ann-tab')[2]?.click();
      await new Promise(r => setTimeout(r, 80));
      const hubSameDomNode = document.querySelector('.ag-ann-hub-backdrop') === hubRef;
      const hubNoReanimate = !hubRef.classList.contains('ag-ann-enter');
      window.__agChatAnnotator.closeWideHub();

      // 8. Quote pill jump fix + legacy pill jump + ZERO native interference!
      scroller.scrollTop = 1150;
      await new Promise(r => setTimeout(r, 40));
      document.getElementById('pill-plugin').click();
      await new Promise(r => setTimeout(r, 450));
      const scrollAfterPluginPill = scroller.scrollTop;
      const flashAfterPluginPill = CSS.highlights.has('ag-ann-hl-flash');

      scroller.scrollTop = 1150;
      await new Promise(r => setTimeout(r, 40));
      document.getElementById('pill-legacy').click();
      await new Promise(r => setTimeout(r, 450));
      const scrollAfterLegacyPill = scroller.scrollTop;

      scroller.scrollTop = 1150;
      await new Promise(r => setTimeout(r, 40));
      document.getElementById('pill-native').click();
      await new Promise(r => setTimeout(r, 400));
      const scrollAfterNativePill = scroller.scrollTop;

      document.title = 'V17_FUNC_OK:' + JSON.stringify({
        errors,
        initialAutoHighlight,
        initialDefaultStyle,
        initialSyncNativeQuote,
        countAfterDefaultDrag,
        quickMarkWidth,
        quickMarkGoneAfterCopy,
        countAfterQuickMarkClick,
        quickDelWidth,
        countAfterQuickMarkUndoDel,
        countAfterDblClickInAuto,
        quickMarkOnDblClick,
        countBeforeNativeQuote,
        countAfterNativeQuote,
        countAfterNativeSide,
        countAfterCmdE,
        countAfterDivSpacedQuote,
        countAfterDomQuotePill,
        cancelReasonDomQuote,
        countAfterDomSidePanel,
        cancelReasonDomSide,
        countAfterDrag,
        toolbarNotOpened,
        defaultMarkerActive,
        domIntact,
        quickDelAppearedAfterDrag,
        hoverHighlightAfterDrag,
        countAfterQuickDelClick,
        countAfterUndo,
        hoverOnThirdActive,
        safeWhenTypingDInEditor,
        safeWhenComposingOptD,
        countAfterOptDInEditor,
        optDPreventedInEditor,
        editorUnpollutedAfterOptD,
        editorKeptFocusAfterOptD,
        optDPassesThroughWhenNotHovered,
        countAfterOptDUndo,
        countAfterOptClick,
        popoverAfterOptClick,
        countAfterKeyD,
        wcPathsForMathLine,
        wcTextTintActive,
        paintIsDirectBodyChild,
        popoverOpenedOnClick,
        brushMenuOpened,
        underlineBucketActive,
        defaultSwitchedToWavy,
        drawerSameDomNode,
        drawerNoReanimate,
        searchSameDomNode,
        settingsOpened,
        wavyBucketAfterApplyAll,
        paintClearedAfterApplyAll,
        hubSameDomNode,
        hubNoReanimate,
        scrollAfterPluginPill,
        flashAfterPluginPill,
        scrollAfterLegacyPill,
        scrollAfterNativePill,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');
  const dump = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=8500', '--dump-dom', toFileUrl(htmlPath)]);
  const m = dump.stdout.match(/<title>V17_FUNC_OK:([^<]+)<\/title>/);
  assert.ok(m, 'v1.7.0 functional report missing');
  const r = JSON.parse(m[1]);

  assert.deepEqual(r.errors, []);
  assert.equal(r.initialAutoHighlight, false, 'default mode must be non-intrusive Quick-Mark (autoHighlight=false)');
  assert.equal(r.initialDefaultStyle, 'marker', 'default brush must be calm background marker');
  assert.equal(r.initialSyncNativeQuote, false, 'syncNativeQuote must default to false so native Quote leaves no unwanted highlight');
  assert.equal(r.countAfterDefaultDrag, 0, 'dragging in default Quick-Mark mode must NOT auto-highlight');
  assert.ok(r.quickMarkWidth >= 26, `Quick-Mark pill must be >= 26px wide (got ${r.quickMarkWidth})`);
  assert.equal(r.quickMarkGoneAfterCopy, true, 'copying text must silently dismiss Quick-Mark pill');
  assert.equal(r.countAfterQuickMarkClick, 1, 'clicking Quick-Mark pill must immediately create highlight');
  assert.ok(r.quickDelWidth >= 26, `Quick-Delete × pill must be >= 26px wide (got ${r.quickDelWidth})`);
  assert.equal(r.countAfterQuickMarkUndoDel, 0, 'clicking enlarged × right after Quick-Mark must delete highlight');
  assert.equal(r.countAfterDblClickInAuto, 0, 'double-clicking must NOT auto-highlight even in autoHighlight mode');
  assert.equal(r.quickMarkOnDblClick, true, 'double-clicking should offer subtle Quick-Mark pill instead of accidental highlight');
  assert.equal(r.countBeforeNativeQuote, 1, 'drag in opt-in autoHighlight mode should auto-highlight initially');
  assert.equal(r.countAfterNativeQuote, 0, 'clicking native Quote ⌘L must auto-cancel the fresh auto-highlight');
  assert.equal(r.countAfterNativeSide, 0, 'clicking native Side Question ⌘E must auto-cancel the fresh auto-highlight');
  assert.equal(r.countAfterCmdE, 0, 'pressing ⌘E (Side Question) must auto-cancel the fresh auto-highlight');
  assert.equal(r.countAfterDivSpacedQuote, 0, 'Layer 1 pointerdown on non-button spaced "Quote ⌘ L" must auto-cancel');
  assert.equal(r.countAfterDomQuotePill, 0, 'Layer 2 DOM observer must auto-cancel when composer receives native quote-scope-pill');
  assert.equal(r.cancelReasonDomQuote, 'dom-quote-pill');
  assert.equal(r.countAfterDomSidePanel, 0, 'Layer 2 DOM observer must auto-cancel when native side-question-panel opens');
  assert.equal(r.cancelReasonDomSide, 'dom-side-question');
  assert.equal(r.countAfterDrag, 1, 'auto-highlight drag must immediately create 1 annotation');
  assert.equal(r.toolbarNotOpened, true, 'auto-highlight drag must not pop toolbar');
  assert.equal(r.defaultMarkerActive, true, 'default drag must use marker highlight bucket');
  assert.equal(r.domIntact, true, 'host DOM text node must stay completely untouched');
  assert.equal(r.quickDelAppearedAfterDrag, true, 'tiny top-right × quick-delete button must appear immediately after drag');
  assert.equal(r.hoverHighlightAfterDrag, true, 'newly highlighted span must receive active hover emphasis for D-key / × quick delete');
  assert.equal(r.countAfterQuickDelClick, 0, 'clicking tiny × must immediately delete highlight');
  assert.equal(r.countAfterUndo, 1, 'undo toast must restore quick-deleted highlight');
  assert.equal(r.hoverOnThirdActive, true, 'hovering an existing highlight must show hover highlight + tiny × button');
  assert.equal(r.safeWhenTypingDInEditor, true, 'pressing D while typing in composer must never delete hovered highlight');
  assert.equal(r.safeWhenComposingOptD, true, 'pressing Option+D during IME composition must never delete hovered highlight');
  assert.equal(r.countAfterOptDInEditor, 1, 'pressing Option+D while composer is focused and hovering highlight must delete it immediately');
  assert.equal(r.optDPreventedInEditor, true, 'Option+D capture handler must preventDefault so composer stays clean');
  assert.equal(r.editorUnpollutedAfterOptD, true, 'composer text must stay untouched after Option+D hover delete');
  assert.equal(r.editorKeptFocusAfterOptD, true, 'Option+D hover delete must NOT steal focus away from composer');
  assert.equal(r.optDPassesThroughWhenNotHovered, true, 'Option+D must pass through untouched when not hovering a highlight');
  assert.equal(r.countAfterOptDUndo, 2, 'undo toast must restore Option+D deleted highlight');
  assert.equal(r.countAfterOptClick, 1, 'Option+Click on highlight must immediately delete it');
  assert.equal(r.popoverAfterOptClick, false, 'Option+Click instant delete must not open edit Popover');
  assert.equal(r.countAfterKeyD, 1, 'pressing bare D while hovering highlight must immediately delete it');
  assert.equal(r.wcPathsForMathLine, 1, `mixed bold+math line must merge into 1 calm single-wash watercolor path (got ${r.wcPathsForMathLine})`);
  assert.equal(r.wcTextTintActive, true, 'watercolor brush must register paired text-color highlight bucket');
  assert.equal(r.paintIsDirectBodyChild, true, 'paint layer must be direct body child for real mix-blend-mode blending');
  assert.equal(r.popoverOpenedOnClick, true, 'clicking highlighted text must open Popover');
  assert.equal(r.brushMenuOpened, true, 'clicking ▾ trigger must open brush dropdown menu');
  assert.equal(r.underlineBucketActive, true, 'switching current highlight to underline must activate underline highlight bucket');
  assert.equal(r.defaultSwitchedToWavy, true, 'switching default brush in dropdown must persist wavy');
  assert.equal(r.drawerSameDomNode, true, 'Drawer shell must NEVER unmount/remount on tab/filter clicks');
  assert.equal(r.drawerNoReanimate, true, 'Drawer must NOT re-trigger slide-in animation on updates');
  assert.equal(r.searchSameDomNode, true, 'Drawer search input must stay mounted persistently');
  assert.equal(r.settingsOpened, true, 'Drawer ⚙ Settings panel must open inline');
  assert.equal(r.wavyBucketAfterApplyAll, true, 'Apply default to all must update all highlights to wavy');
  assert.equal(r.paintClearedAfterApplyAll, true, 'Watercolor paint layer must clear when all highlights switch away');
  assert.equal(r.hubSameDomNode, true, 'Wide Hub shell must NEVER remount on tab clicks');
  assert.equal(r.hubNoReanimate, true, 'Wide Hub must NOT re-trigger pop animation on updates');
  assert.ok(r.scrollAfterPluginPill < 400, `Plugin Quote pill fallback jump must scroll up to target (got ${r.scrollAfterPluginPill})`);
  assert.equal(r.flashAfterPluginPill, true, 'Quote pill jump must flash target range');
  assert.ok(r.scrollAfterLegacyPill < 400, `Legacy [重点] Quote pill must also strip tag and jump (got ${r.scrollAfterLegacyPill})`);
  assert.equal(r.scrollAfterNativePill, 555, 'Native Quote pill that scrolled itself must NOT be overridden by fallback');
  assert.equal(r.docOverflowX, 0);
});

test('v1.7.0 visual QA screenshots: Light mode (soft unified watercolor across bold+math + hovered tiny × delete pill) & Dark mode (soft watercolor + Drawer ⚙ Settings with marker default)', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'v17-visual.html');
  const pngLight = path.join(SCRATCH, 'v17-watercolor-hover-light.png');
  const pngDark = path.join(SCRATCH, 'v17-settings-dark.png');

  function makeVisualPage(theme, openMode) {
    const isDark = theme === 'dark';
    return `<!doctype html>
<html lang="zh-CN" data-theme="${theme}" class="${theme}">
<head>
<meta charset="utf-8" />
<title>v1.7 Visual QA</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif; background: ${isDark ? '#0e0e11' : '#ffffff'}; color: ${isDark ? '#f1f5f9' : '#18181b'}; display: flex; height: 100vh; overflow: hidden; }
  aside.sidebar { width: 224px; border-right: 1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}; background: ${isDark ? '#09090b' : '#f8fafc'}; padding: 16px 12px; font-size: 12.5px; color: #64748b; }
  .sb-row { padding: 7px 10px; border-radius: 8px; background: ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)'}; color: ${isDark ? '#f8fafc' : '#0f172a'}; font-weight: 600; margin-top: 8px; }
  main.main { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 52px 96px 160px; max-width: 920px; margin: 0 auto; line-height: 1.9; font-size: 15.5px; }
  h2 { font-size: 19px; margin: 0 0 18px; letter-spacing: -0.01em; }
  p { margin: 0 0 16px; }
  code { font-family: ui-monospace, Menlo, monospace; font-size: 13px; padding: 2px 6px; border-radius: 5px; background: ${isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.06)'}; }
  .math-tall { display: inline-block; font-size: 19px; line-height: 1.1; font-style: italic; vertical-align: middle; padding: 1px 3px; }
  [data-testid="agent-input-box"] { position: fixed; left: 224px; right: 0; bottom: 18px; display: flex; justify-content: center; pointer-events: none; }
  .composer-inner { pointer-events: auto; width: min(640px, calc(100% - 48px)); border-radius: 14px; padding: 12px 14px; background: ${isDark ? '#16181e' : '#ffffff'}; border: 1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.14)'}; color: #94a3b8; font-size: 13px; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div>Projects · DemoApp</div>
    <div class="sb-row" data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-vis17">柔和淡彩与悬停速删验收</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-vis17" data-project-id="proj-demo" data-project-name="DemoApp">
      <h2>对照组最优配比与实验复盘（v1.7 柔和笔刷与速删对照）</h2>
      <p id="p1">1. <strong>默认背景色（悬停态 + 右上角 × 速删）</strong>：固定总流量下给对照组分更高比例可显著降低整体方差。</p>
      <p id="p2">2. <strong>柔和水彩笔（琥珀 · 跨加粗与公式不断层）</strong>：最优配比为 <strong>对照：单个实验组</strong> = <span class="math-tall">√m</span> : 1（例如 1 对照 + 3 实验组约为 36.6%）。</p>
      <p id="p3">3. <strong>柔和水彩笔（青绿）</strong>：老客里只开 <code>L5</code> 全面第一，无任何大单水分，比基线 <code>0.96</code> 稳定高出 <code>+26%</code>。</p>
      <p id="p4">4. <strong>柔和水彩笔（钴蓝）</strong>：组数越多，随机波动最大的那一组越容易被高估，因此需配合贝叶斯最优概率 <code>P(最优)</code> 判断。</p>
      <p id="p5">5. <strong>柔和水彩笔（珊瑚）</strong>：跨组 SRM 自由度为 <span class="math-tall">k - 1</span>，多组里只要有一组偏流就必须按目标非零组做卡方校验。</p>
    </div>
    <div data-testid="agent-input-box"><div class="composer-inner">悬停高亮即可按 D / Backspace 或点击右上角迷你 × 瞬间删除…</div></div>
  </main>
  <script>
    localStorage.clear();
    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-vis17': {
        conversationId: 'conv-vis17', conversationTitle: '柔和淡彩与悬停速删验收', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'v1', color: 'amber', style: 'marker', anchor: { exact: '固定总流量下给对照组分更高比例可显著降低整体方差' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
          { id: 'v2', color: 'amber', style: 'watercolor', anchor: { exact: '最优配比为 对照：单个实验组 = √m : 1' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
          { id: 'v3', color: 'sage', style: 'watercolor', anchor: { exact: '老客里只开 L5 全面第一，无任何大单水分，比基线 0.96 稳定高出 +26%' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
          { id: 'v4', color: 'cobalt', style: 'watercolor', anchor: { exact: '随机波动最大的那一组越容易被高估，因此需配合贝叶斯最优概率 P(最优) 判断' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
          { id: 'v5', color: 'coral', style: 'watercolor', anchor: { exact: '跨组 SRM 自由度为 k - 1，多组里只要有一组偏流就必须按目标非零组做卡方校验' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
    }));

    ${bundle}

    (async function run() {
      await new Promise(r => setTimeout(r, 140));
      if ('${openMode}' === 'hover-del') {
        const p1 = document.getElementById('p1');
        const r = p1.getBoundingClientRect();
        // Hover over p1's marker highlight to display hover emphasis + enlarged 26×26px top-right × pill!
        p1.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r.left + 320, clientY: r.top + 12 }));
        await new Promise(r => setTimeout(r, 100));
      } else if ('${openMode}' === 'quick-mark') {
        const p1 = document.getElementById('p1');
        const textNode = p1.lastChild;
        const range = document.createRange();
        range.setStart(textNode, 1);
        range.setEnd(textNode, 18);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(range);
        p1.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await new Promise(r => setTimeout(r, 120));
      } else if ('${openMode}' === 'settings-en') {
        window.__agChatAnnotator.updateSettings({ language: 'en' });
        window.__agChatAnnotator.toggleDrawer(true);
        await new Promise(r => setTimeout(r, 60));
        document.querySelector('.ag-ann-drawer-head-acts button[title*="Settings"]')?.click();
        await new Promise(r => setTimeout(r, 80));
      } else {
        window.__agChatAnnotator.toggleDrawer(true);
        await new Promise(r => setTimeout(r, 60));
        document.querySelector('.ag-ann-drawer-head-acts button[title*="设置"]')?.click();
        await new Promise(r => setTimeout(r, 80));
      }
      document.title = 'VIS17_OK:' + JSON.stringify({
        paintPaths: document.querySelectorAll('#ag-chat-annotator-paint-layer svg path').length,
        quickDelVisible: Boolean(document.querySelector('.ag-ann-quick-del')),
        quickMarkVisible: Boolean(document.querySelector('.ag-ann-quick-mark')),
        hoverHlActive: CSS.highlights.has('ag-ann-hl-hover'),
        settingsOpen: Boolean(document.querySelector('.ag-ann-settings') && getComputedStyle(document.querySelector('.ag-ann-settings')).display !== 'none'),
        lang: window.__agChatAnnotator.getState().language,
        drawerTitle: document.querySelector('.ag-ann-drawer-title')?.textContent?.trim() || '',
        fabText: document.querySelector('.ag-ann-fab')?.textContent?.trim() || '',
        updateMode: window.__agChatAnnotator.getState().settings.updateMode,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;
  }

  const pngQuickMark = path.join(SCRATCH, 'v19-quick-mark-light.png');
  fs.writeFileSync(htmlPath, makeVisualPage('light', 'quick-mark'), 'utf8');
  const d0 = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngQuickMark}`, toFileUrl(htmlPath)]);
  const m0 = d0.stdout.match(/<title>VIS17_OK:([^<]+)<\/title>/);
  assert.ok(m0, 'Quick-Mark visual QA report missing');
  const r0 = JSON.parse(m0[1]);
  assert.equal(r0.quickMarkVisible, true, 'Light visual screenshot must capture enlarged 26×26px Quick-Mark pen pill');
  assert.equal(r0.docOverflowX, 0);

  fs.writeFileSync(htmlPath, makeVisualPage('light', 'hover-del'), 'utf8');
  const d1 = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngLight}`, toFileUrl(htmlPath)]);
  const m1 = d1.stdout.match(/<title>VIS17_OK:([^<]+)<\/title>/);
  assert.ok(m1, 'Light visual QA report missing');
  const r1 = JSON.parse(m1[1]);
  assert.ok(r1.paintPaths >= 4);
  assert.equal(r1.quickDelVisible, true, 'Light visual screenshot must capture tiny top-right × button');
  assert.equal(r1.hoverHlActive, true);
  assert.equal(r1.docOverflowX, 0);

  fs.writeFileSync(htmlPath, makeVisualPage('dark', 'settings'), 'utf8');
  const d2 = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngDark}`, toFileUrl(htmlPath)]);
  const m2 = d2.stdout.match(/<title>VIS17_OK:([^<]+)<\/title>/);
  assert.ok(m2, 'Dark visual QA report missing');
  const r2 = JSON.parse(m2[1]);
  assert.ok(r2.paintPaths >= 4);
  assert.equal(r2.settingsOpen, true);
  assert.equal(r2.updateMode, 'auto', 'default updateMode in Settings must be auto');
  assert.equal(r2.docOverflowX, 0);

  // v2.0.0 English i18n Settings verification & visual QA screenshot
  const pngEnDark = path.join(SCRATCH, 'v20-settings-en-dark.png');
  fs.writeFileSync(htmlPath, makeVisualPage('dark', 'settings-en'), 'utf8');
  const d3 = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngEnDark}`, toFileUrl(htmlPath)]);
  const m3 = d3.stdout.match(/<title>VIS17_OK:([^<]+)<\/title>/);
  assert.ok(m3, 'English Settings visual QA report missing');
  const r3 = JSON.parse(m3[1]);
  assert.equal(r3.lang, 'en');
  assert.equal(r3.settingsOpen, true);
  assert.equal(r3.drawerTitle, 'Settings');
  assert.ok(r3.fabText.includes('Notes'), `FAB should translate to Notes in EN mode (got ${r3.fabText})`);
  assert.equal(r3.docOverflowX, 0);
});

test('v1.7.3 Drawer button reliability acceptance: clears 42px titlebar, elementFromPoint hits every button edge-to-edge, persistent Settings/Footer/Subbar DOM nodes, and full-row switch', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'v173-drawer-hit.html');
  const pngDrawerList = path.join(SCRATCH, 'v173-drawer-list-light.png');

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>v1.7.3 Drawer Hit Test</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #fff; color: #18181b; display: flex; height: 100vh; overflow: hidden; }
  [data-testid="title-menu-bar"] { position: fixed; top: 0; left: 0; right: 0; height: 42px; background: #f8fafc; border-bottom: 1px solid rgba(15,23,42,0.08); z-index: 9999; display: flex; align-items: center; padding: 0 16px; font-size: 12.5px; color: #64748b; }
  aside.sidebar { width: 220px; padding: 56px 12px 16px; border-right: 1px solid rgba(15,23,42,0.08); background: #f8fafc; }
  main.main { flex: 1; padding-top: 42px; display: flex; flex-direction: column; min-width: 0; }
  [data-testid="conversation-view"] { flex: 1; padding: 28px 80px; max-width: 860px; margin: 0 auto; line-height: 1.85; font-size: 15px; }
</style>
</head>
<body>
  <header data-testid="title-menu-bar">Antigravity 顶栏拖拽区（42px, z-index 9999）</header>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-hit">抽屉按钮命中验收</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-hit" data-project-id="proj-demo" data-project-name="DemoApp">
      <p id="p1">第一条高亮用于测试抽屉内全部按钮的边缘点击命中与热区尺寸。</p>
      <p id="p2">第二条已解决高亮用于测试次栏清理已解决按钮与状态切换。</p>
    </div>
  </main>
  <script>
    localStorage.clear();
    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-hit': {
        conversationId: 'conv-hit', conversationTitle: '抽屉按钮命中验收', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'h1', color: 'amber', style: 'marker', anchor: { exact: '第一条高亮用于测试抽屉内全部按钮的边缘点击命中' }, comments: [{ id: 'c1', body: '按钮命中率必须 100%', author: 'user', createdAt: now }], resolved: false, createdAt: now, updatedAt: now },
          { id: 'h2', color: 'sage', style: 'marker', anchor: { exact: '第二条已解决高亮用于测试次栏清理已解决按钮' }, comments: [], resolved: true, createdAt: now, updatedAt: now },
        ],
      },
    }));

    ${bundle}

    (async function run() {
      await new Promise(r => setTimeout(r, 80));
      window.__agChatAnnotator.toggleDrawer(true);
      await new Promise(r => setTimeout(r, 80));

      const drawer = document.querySelector('.ag-ann-drawer');
      const titlebar = document.querySelector('[data-testid="title-menu-bar"]');
      const drawerClearsTitlebar = drawer.getBoundingClientRect().top >= titlebar.getBoundingClientRect().bottom;

      // Helper: verify left-edge, center, and right-edge elementFromPoint ALL hit the exact <button> (zero child interception, zero z-index block!)
      function checkButtonHit(btn) {
        btn.scrollIntoView?.({ block: 'center', inline: 'nearest' });
        const r = btn.getBoundingClientRect();
        const cy = r.top + r.height / 2;
        const pts = [
          [r.left + Math.min(5, r.width / 4), cy],
          [r.left + r.width / 2, cy],
          [r.right - Math.min(5, r.width / 4), cy],
        ];
        const allHit = pts.every(([x, y]) => document.elementFromPoint(x, y) === btn);
        return { allHit, w: Math.round(r.width), h: Math.round(r.height) };
      }

      const listButtons = Array.from(drawer.querySelectorAll('button')).filter(b => getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0);
      const listHitResults = listButtons.map(b => ({ cls: b.className, title: b.title || b.textContent.trim().slice(0, 12), ...checkButtonHit(b) }));
      const allListButtonsHit = listHitResults.every(x => x.allHit);
      const minListBtnHeight = Math.min(...listHitResults.map(x => x.h));

      // Verify persistent subbar & footer DOM nodes never detach across tab/chip clicks
      const penPillRef = drawer.querySelector('.ag-ann-pen-pill');
      const clearBtnRef = drawer.querySelector('.ag-ann-clear-btn');
      const batchBtnRef = drawer.querySelector('.ag-ann-drawer-foot .ag-ann-btn-primary');
      const expBtnRef = drawer.querySelectorAll('.ag-ann-drawer-foot .ag-ann-btn')[1];

      // Rapidly click scope + tabs + color chips -> instant active feedback without waiting!
      const scopeBtns = drawer.querySelectorAll('.ag-ann-scope-btn');
      scopeBtns[1].click();
      const instantScopeActive = scopeBtns[1].getAttribute('data-active') === '1';
      scopeBtns[0].click();
      drawer.querySelectorAll('.ag-ann-tab')[1].click();
      drawer.querySelectorAll('.ag-ann-tab')[0].click();
      drawer.querySelectorAll('.ag-ann-chip')[1].click();
      drawer.querySelectorAll('.ag-ann-chip')[0].click();
      await new Promise(r => setTimeout(r, 60));

      const subbarFooterPersistent =
        drawer.querySelector('.ag-ann-pen-pill') === penPillRef &&
        drawer.querySelector('.ag-ann-clear-btn') === clearBtnRef &&
        drawer.querySelector('.ag-ann-drawer-foot .ag-ann-btn-primary') === batchBtnRef &&
        drawer.querySelectorAll('.ag-ann-drawer-foot .ag-ann-btn')[1] === expBtnRef;

      // Open Settings via persistent penPill click!
      penPillRef.click();
      await new Promise(r => setTimeout(r, 50));
      const settingsButtons = Array.from(drawer.querySelectorAll('.ag-ann-settings button')).filter(b => getComputedStyle(b).display !== 'none');
      const settingsHitResults = settingsButtons.map(b => ({ cls: b.className, ...checkButtonHit(b) }));
      const allSettingsButtonsHit = settingsHitResults.every(x => x.allHit);
      const minSettingsBtnHeight = Math.min(...settingsHitResults.map(x => x.h));

      // Test persistent Settings controls + full-row switch toggle!
      const quoteRowRef = drawer.querySelector('.ag-ann-set-row');
      const brushCardRef = drawer.querySelectorAll('.ag-ann-brush-card')[1];
      brushCardRef.click();
      quoteRowRef.click();
      await new Promise(r => setTimeout(r, 40));
      const settingsNodesPersistent =
        drawer.querySelector('.ag-ann-set-row') === quoteRowRef &&
        drawer.querySelectorAll('.ag-ann-brush-card')[1] === brushCardRef;
      const fullRowSwitchToggled = window.__agChatAnnotator.getState().settings.syncNativeQuote === true;

      // Return to list view via back button for clean screenshot
      drawer.querySelector('button[title="返回标记列表"]').click();
      await new Promise(r => setTimeout(r, 50));
      const backReturnedToList = window.__agChatAnnotator.getState().drawerSettingsOpen === false;

      document.title = 'V173_HIT_OK:' + JSON.stringify({
        drawerClearsTitlebar,
        listBtnCount: listButtons.length,
        allListButtonsHit,
        minListBtnHeight,
        instantScopeActive,
        subbarFooterPersistent,
        settingsBtnCount: settingsButtons.length,
        allSettingsButtonsHit,
        minSettingsBtnHeight,
        settingsNodesPersistent,
        fullRowSwitchToggled,
        backReturnedToList,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');
  const dump = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4000', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4000', `--screenshot=${pngDrawerList}`, toFileUrl(htmlPath)]);
  const m = dump.stdout.match(/<title>V173_HIT_OK:([^<]+)<\/title>/);
  assert.ok(m, 'v1.7.3 Drawer hit test report missing');
  const r = JSON.parse(m[1]);

  assert.equal(r.drawerClearsTitlebar, true, 'Drawer must sit strictly below 42px host titlebar');
  assert.ok(r.listBtnCount >= 20, `should inspect all visible list buttons (got ${r.listBtnCount})`);
  assert.equal(r.allListButtonsHit, true, 'every Drawer list button must hit edge-to-edge via elementFromPoint');
  assert.ok(r.minListBtnHeight >= 28, `every Drawer list button must be >= 28px tall (got ${r.minListBtnHeight})`);
  assert.equal(r.instantScopeActive, true, 'scope button must activate synchronously on click');
  assert.equal(r.subbarFooterPersistent, true, 'subbar & footer buttons must stay persistent across clicks');
  assert.ok(r.settingsBtnCount >= 12);
  assert.equal(r.allSettingsButtonsHit, true, 'every Settings button must hit edge-to-edge via elementFromPoint');
  assert.ok(r.minSettingsBtnHeight >= 34, `every Settings button must be >= 34px tall (got ${r.minSettingsBtnHeight})`);
  assert.equal(r.settingsNodesPersistent, true, 'Settings controls must stay mounted persistently on click');
  assert.equal(r.fullRowSwitchToggled, true, 'clicking anywhere on the Quote sync row must toggle the switch');
  assert.equal(r.backReturnedToList, true, 'back button must cleanly return to list view');
  assert.equal(r.docOverflowX, 0);
});
