import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { execFile, execFileSync } from 'node:child_process';
import { buildPinCardHtml, normalizePinPayload, createDesktopPinManager, rgbaToWpfArgb } from '../src/desktop-pin.mjs';
import { buildClientBundle } from '../src/injector.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

const CHROME = findChromeExecutable();
const SCRATCH = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');

function runChrome(args) {
  return new Promise((resolve, reject) => {
    execFile(CHROME, args, { maxBuffer: 12 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${err.message}\n${stderr}`));
      else resolve({ stdout, stderr });
    });
  });
}

test('desktop-pin v2.3.0 engine: pure-vector semantic blocks, XSS escaping, macOS/Windows spawn dispatch, Linux fallback, and MAX_PINNED_WINDOWS eviction', () => {
  // 1. Pure-vector payload bounds, block AST normalization, and XSS safety
  const norm = normalizePinPayload({
    width: 9999,
    height: 10,
    color: 'cobalt',
    theme: 'dark',
    lang: 'en',
    text: '<script>alert(1)</script> key phrase',
    comment: '<img onerror=alert(2)> review note',
    blocks: [
      {
        tag: 'li',
        runs: [
          { text: 'Prefix context ', hit: false },
          { text: '<script>alert(1)</script> key phrase', hit: true, bold: true },
          { text: ' suffix context.', hit: false },
        ],
      },
    ],
  });
  assert.equal(norm.width, 640);
  assert.equal(norm.height, 84);
  assert.equal(norm.hasContext, true);
  assert.equal(norm.blocks.length, 1);
  assert.equal(norm.blocks[0].tag, 'li');
  assert.equal(norm.blocks[0].runs.length, 3);

  const html = buildPinCardHtml(norm);
  assert.ok(html.includes('<span class="pin-hit"><span class="pin-b">'), 'highlighted bold run must render as continuous pure-vector highlight span');
  assert.ok(html.includes('class="pin-ctx"'), 'surrounding context must render as vector blurrable span');
  assert.ok(!html.includes('id="pin-blur"'), 'v2.3.0 must NOT use old bitmap SVG filter');
  assert.ok(!html.includes('<script>alert(1)</script>'), 'raw text must be HTML-escaped');
  assert.ok(!html.includes('<img onerror=alert(2)>'), 'comment must be HTML-escaped');
  assert.ok(html.includes('Focus') && html.includes('Original') && html.includes('Copy'), 'English labels must render when lang=en');
  assert.ok(html.includes("cmd: 'copyImage'"), 'copy button must copy image PNG, not plain text');
  assert.ok(html.includes("cmd: 'contextMenu'"), 'right-click must override Safari Reload with clean Copy Image menu');
  assert.ok(html.includes("cmd: 'zoom'"), 'wheel must perform true vector zoom, NOT opacity');
  assert.ok(!html.includes("cmd: 'opacity'"), 'wheel opacity feature must be completely removed');

  // 2. macOS spawn dispatch + maxWindows eviction (prevents process leak!)
  const spawned = [];
  const fakeSpawn = (cmd, args) => {
    const child = new EventEmitter();
    child.killed = false;
    child.kill = () => {
      child.killed = true;
    };
    child.unref = () => {};
    spawned.push({ cmd, args, child });
    return child;
  };

  const macMgr = createDesktopPinManager({ platform: 'darwin', maxWindows: 2, spawnImpl: fakeSpawn });
  const r1 = macMgr.pin({ text: 'pin 1', width: 380, height: 120 });
  const r2 = macMgr.pin({ text: 'pin 2', width: 380, height: 120 });
  assert.equal(r1.mode, 'desktop-macos');
  assert.equal(r2.mode, 'desktop-macos');
  assert.equal(macMgr.getActiveCount(), 2);
  assert.equal(spawned[0].cmd, 'osascript');
  assert.ok(spawned[0].args[2].endsWith('pin-macos.jxa'));
  const payloadFile = spawned[0].args[3];
  const parsed = JSON.parse(fs.readFileSync(payloadFile, 'utf8'));
  assert.ok(parsed.html.includes('pin 1'));

  // 3rd pin evicts oldest (pin 1) cleanly!
  macMgr.pin({ text: 'pin 3', width: 380, height: 120 });
  assert.equal(spawned[0].child.killed, true, 'oldest pin process must be terminated when maxWindows exceeded');
  assert.equal(macMgr.getActiveCount(), 2);
  macMgr.closeAll();
  assert.equal(macMgr.getActiveCount(), 0);
  for (const s of spawned) {
    try { fs.unlinkSync(s.args[3]); } catch {}
  }

  // 3. Windows PowerShell WPF dispatch
  const winSpawned = [];
  const winMgr = createDesktopPinManager({
    platform: 'win32',
    spawnImpl: (cmd, args) => {
      const c = new EventEmitter();
      c.kill = () => {};
      c.unref = () => {};
      winSpawned.push({ cmd, args });
      return c;
    },
  });
  const wr = winMgr.pin({
    text: 'win pin',
    blocks: [{ tag: 'p', runs: [{ text: 'Before ', hit: false }, { text: 'win pin', hit: true }] }],
    width: 400,
    height: 140,
    color: 'coral',
  });
  assert.equal(wr.mode, 'desktop-windows');
  assert.equal(path.basename(winSpawned[0].cmd).toLowerCase(), 'powershell.exe');
  assert.ok(winSpawned[0].args.includes('-InputFormat') && winSpawned[0].args.includes('None'), 'must pass -InputFormat None to prevent PowerShell 5.1 stdin hang');
  assert.ok(winSpawned[0].args.includes('-NonInteractive'), 'must pass -NonInteractive');
  assert.ok(!winSpawned[0].args.includes('-WindowStyle'), 'must NOT pass -WindowStyle Hidden (would suppress WPF ShowDialog)');
  assert.ok(winSpawned[0].args.some((a) => String(a).endsWith('pin-windows.ps1')));
  const winPayloadPath = winSpawned[0].args[winSpawned[0].args.length - 1];
  const winParsed = JSON.parse(fs.readFileSync(winPayloadPath, 'utf8'));
  assert.equal(winParsed.hasContext, true);
  assert.equal(winParsed.blocks.length, 1);
  assert.match(winParsed.fillColorArgb, /^#[0-9A-F]{8}$/, 'Windows payload must include WPF #AARRGGBB fillColorArgb');
  assert.match(winParsed.hitTextColor, /^#[0-9A-F]{6}$/i, 'Windows payload must include hitTextColor for 8-color parity');
  try { fs.unlinkSync(winPayloadPath); } catch {}

  // 3b. rgbaToWpfArgb conversion + pure-ASCII pin-windows.ps1 + graceful fallback when spawn throws
  assert.equal(rgbaToWpfArgb('rgba(253, 230, 138, 0.70)'), '#B3FDE68A');
  assert.equal(rgbaToWpfArgb('rgba(244, 63, 94, 0.25)'), '#40F43F5E');
  assert.equal(rgbaToWpfArgb('rgb(16, 185, 129)'), '#FF10B981');
  assert.equal(rgbaToWpfArgb('#7c2d12'), '#FF7C2D12');
  assert.equal(rgbaToWpfArgb('#80AABBCC'), '#80AABBCC');
  assert.equal(rgbaToWpfArgb('not-a-color', '#B3FDE68A'), '#B3FDE68A');

  const ps1Src = fs.readFileSync(new URL('../src/native/pin-windows.ps1', import.meta.url), 'utf8');
  assert.equal(/[^\x00-\x7F]/.test(ps1Src), false, 'pin-windows.ps1 must stay 100% pure ASCII for Chinese Windows PowerShell 5.1');
  assert.ok(ps1Src.includes('ExitAllFrames') && ps1Src.includes('$win.Hide()') && ps1Src.includes('ErrorActionPreference') && ps1Src.includes('errorLogPath'), 'pin-windows.ps1 must include double-reveal, ErrorActionPreference Stop, and error logging');
  assert.equal(ps1Src.includes('[string]::new([char[]]'), false, 'pin-windows.ps1 must avoid PS 5.1 [string]::new([char[]]) array-unpacking bug');
  assert.ok(ps1Src.includes('fillColorArgb') && ps1Src.includes('hitTextColor'), 'pin-windows.ps1 must consume 8-color dual-token colors');
  assert.ok(ps1Src.includes('$scroll.Focusable = $false'), 'pin-windows.ps1 must set $scroll.Focusable = $false so ScrollViewer does not swallow drag clicks');
  assert.ok(ps1Src.includes('Add_PreviewMouseLeftButtonDown') && ps1Src.includes('Test-IsInteractiveSource') && ps1Src.includes('FrameworkContentElement') && ps1Src.includes('Start-ManualDrag'), 'pin-windows.ps1 must wire tunneling PreviewMouseLeftButtonDown drag with FrameworkContentElement-safe interactive exclusion and manual pointer-capture fallback');
  assert.equal(ps1Src.includes('try { $win.DragMove() } catch {}'), false, 'pin-windows.ps1 must not silently swallow DragMove exceptions');
  const selfTestIdx = ps1Src.indexOf('if ($selfTestMs -gt 0 -and $selfTestOut)');
  const addTypeMemberIdx = ps1Src.indexOf('Add-Type -MemberDefinition');
  assert.ok(selfTestIdx > 0 && addTypeMemberIdx > selfTestIdx, 'Add-Type -MemberDefinition must only appear inside selfTestMs block to avoid startup csc.exe lag');

  const failLogs = [];
  const winFailMgr = createDesktopPinManager({
    platform: 'win32',
    spawnImpl: () => {
      throw new Error('EACCES policy blocked');
    },
    log: (m) => failLogs.push(m),
  });
  const wfr = winFailMgr.pin({ text: 'fallback pin', width: 380, height: 120 });
  assert.equal(wfr.mode, 'inpage-fallback', 'Windows spawn failure must fall back gracefully to in-page pin');
  assert.ok(failLogs.some((m) => m.includes('spawn failed')));

  // 4. Linux graceful in-page fallback
  const linMgr = createDesktopPinManager({ platform: 'linux' });
  const lr = linMgr.pin({ text: 'linux pin', width: 360, height: 110 });
  assert.equal(lr.mode, 'inpage-fallback');
  assert.equal(lr.payload.text, 'linux pin');

  // 5. v2.4.1 zero-ghost-window guards: parentPid injection, PID registry persistence/cleanup, and JXA crash/watchdog hardening
  const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pin-reg-'));
  let fakePid = 91001;
  const regSpawned = [];
  const regMgr = createDesktopPinManager({
    platform: 'darwin',
    dataDir: tmpDataDir,
    spawnImpl: (cmd, args) => {
      const c = new EventEmitter();
      c.pid = fakePid++;
      c.killed = false;
      c.kill = () => { c.killed = true; };
      c.unref = () => {};
      regSpawned.push({ cmd, args, child: c });
      return c;
    },
  });
  regMgr.pin({ text: 'ghost guard test', width: 360, height: 120 });
  const regPayload = JSON.parse(fs.readFileSync(regSpawned[0].args[3], 'utf8'));
  assert.equal(regPayload.parentPid, process.pid, 'macOS pin payload must include daemon parentPid for liveness watchdog');
  const pidFile = path.join(tmpDataDir, '.active-pins.json');
  assert.ok(fs.existsSync(pidFile), '.active-pins.json must persist active pin PIDs');
  const regJson = JSON.parse(fs.readFileSync(pidFile, 'utf8'));
  assert.deepEqual(regJson.pids, [91001]);
  regMgr.closeAll();
  assert.equal(fs.existsSync(pidFile), false, 'closeAll must clear .active-pins.json');
  try { fs.unlinkSync(regSpawned[0].args[3]); } catch {}
  fs.rmSync(tmpDataDir, { recursive: true, force: true });

  const jxaSrc = fs.readFileSync(new URL('../src/native/pin-macos.jxa', import.meta.url), 'utf8');
  assert.ok(jxaSrc.includes('panel.ignoresMouseEvents = true'), 'pin-macos.jxa must start click-through until rendered');
  assert.ok(jxaSrc.includes('webViewWebContentProcessDidTerminate:'), 'pin-macos.jxa must self-terminate if WebContent crashes');
  assert.ok(jxaSrc.includes('$.NSDictionary.dictionary'), 'pin-macos.jxa PNG copy must pass valid NSDictionary properties');
  assert.ok(!jxaSrc.includes('representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $())'), 'must not pass nil $() to representationUsingTypeProperties');
  assert.ok(!jxaSrc.includes('evaluateJavaScriptCompletionHandler(code, $())'), 'must pass a real JS callback to evaluateJavaScriptCompletionHandler in JXA');
  assert.ok(jxaSrc.includes('CATransform3DMakeScale') && jxaSrc.includes('commitVectorZoomNow'), 'pin-macos.jxa must use smooth GPU CATransform3D glide + crisp vector pageZoom settle');
  assert.ok(jxaSrc.includes('coverLayer = $.CALayer.layer') && html.includes('__agPinNotifyPainted'), 'macOS vector settle must use double-buffered CALayer cover + double-rAF zoomPainted handshake for zero flash');
  assert.ok(html.includes('Math.exp(step)'), 'wheel zoom must use smooth multiplicative exponential curve');
});

test('Chromium E2E + visual QA: zero-flash semantic block extraction (no half-cut letters), hover-only controls, lossless Original toggle, wheel vector zoom, and right-click Copy Image only', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();

  // Part A: Multi-bullet selection E2E (reproducing exact real-world Markdown <li><p>...</p></li> structure!)
  const e2eHtmlPath = path.join(SCRATCH, 'v23-pin-e2e.html');
  const e2eHtml = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>v2.3 Pin E2E</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #fff; color: #18181b; display: flex; height: 100vh; overflow: hidden; }
  aside.sidebar { width: 210px; border-right: 1px solid rgba(15,23,42,0.08); background: #f8fafc; padding: 14px 10px; font-size: 12.5px; color: #64748b; }
  main.main { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 52px 92px; max-width: 900px; margin: 0 auto; line-height: 1.9; font-size: 15.5px; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-pin-v23">置顶矢量验证</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-pin-v23" data-project-id="proj-demo" data-project-name="DemoApp">
      <h3>高亮清晰框出 + 周边高斯模糊（Spotlight Focus）：</h3>
      <ul>
        <li id="li1"><p>点图钉后，插件会直接提取当前选中词句所在的完整语义块，以纯矢量方式零延迟弹到桌面，彻底告别拍照闪屏。</p></li>
        <li id="li2"><p>默认以「聚焦模式」呈现：你划选的词句以<strong>100% 锐利清晰度</strong>高亮框出，周围其余无关文字做柔和的高斯模糊。</p></li>
      </ul>
      <p id="p-next">这一段不应被半截切进置顶卡片里。</p>
    </div>
  </main>
  <script>
    localStorage.clear();
    ${bundle}
    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 80));

      // Select from mid-sentence of li1 to mid-sentence of li2 (exact multi-bullet partial selection!)
      const li1Text = document.querySelector('#li1 p').firstChild;
      const li2Strong = document.querySelector('#li2 strong').firstChild;
      const range = document.createRange();
      range.setStart(li1Text, 5); // "插件会直接提取..."
      range.setEnd(li2Strong, li2Strong.length); // "...100% 锐利清晰度"
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.getElementById('li2').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 100));

      const markBtn = document.querySelector('.ag-ann-quick-mark');
      const pinBtn = document.querySelector('.ag-ann-quick-pin');
      const hasBothBtns = Boolean(markBtn && pinBtn);

      pinBtn?.click();
      await new Promise(r => setTimeout(r, 120));

      const pinCard = document.querySelector('.ag-ann-inpage-pin');
      const blkNodes = Array.from(document.querySelectorAll('.ag-ann-inpage-blk'));
      const hitNodes = Array.from(document.querySelectorAll('.ag-ann-inpage-hit'));
      const ctxNodes = Array.from(document.querySelectorAll('.ag-ann-inpage-ctx'));
      const fullCardText = pinCard ? pinCard.querySelector('.ag-ann-inpage-pin-body').textContent : '';
      const initialMode = pinCard ? pinCard.getAttribute('data-mode') : '';

      // Click Original button on fallback card and verify mode toggles cleanly
      const clearBtn = Array.from(document.querySelectorAll('.ag-ann-inpage-pin-btn')).find((b) => b.textContent === '原图');
      clearBtn?.click();
      const afterClearMode = pinCard ? pinCard.getAttribute('data-mode') : '';

      // Drag fallback card from highlighted text body
      const dragTarget = pinCard?.querySelector('.ag-ann-inpage-hit') || pinCard;
      const beforeRect = pinCard ? pinCard.getBoundingClientRect() : { left: 0, top: 0 };
      const sx = beforeRect.left + 24;
      const sy = beforeRect.top + 24;
      dragTarget?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, clientX: sx, clientY: sy, pointerId: 1, bubbles: true, cancelable: true }));
      pinCard?.dispatchEvent(new PointerEvent('pointermove', { button: 0, buttons: 1, clientX: sx + 80, clientY: sy + 55, pointerId: 1, bubbles: true, cancelable: true }));
      pinCard?.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, clientX: sx + 80, clientY: sy + 55, pointerId: 1, bubbles: true, cancelable: true }));
      const afterRect = pinCard ? pinCard.getBoundingClientRect() : { left: 0, top: 0 };
      const dragMovedX = Math.round(afterRect.left - beforeRect.left);
      const dragMovedY = Math.round(afterRect.top - beforeRect.top);

      document.title = 'V23_E2E_OK:' + JSON.stringify({
        errors,
        hasBothBtns,
        blkCount: blkNodes.length,
        liCount: blkNodes.filter((n) => n.classList.contains('ag-ann-inpage-blk-li')).length,
        hitCount: hitNodes.length,
        ctxCount: ctxNodes.length,
        hasCompleteStart: fullCardText.includes('点图钉后，'),
        hasCompleteEnd: fullCardText.includes('柔和的高斯模糊。'),
        leakedNextPara: fullCardText.includes('这一段不应被半截切进'),
        initialMode,
        afterClearMode,
        dragMovedX,
        dragMovedY,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(e2eHtmlPath, e2eHtml, 'utf8');
  const dE2e = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3000', '--dump-dom', toFileUrl(e2eHtmlPath)]);
  const mE2e = dE2e.stdout.match(/<title>V23_E2E_OK:([^<]+)<\/title>/);
  assert.ok(mE2e, 'v2.3 Pin E2E report missing');
  const rE2e = JSON.parse(mE2e[1]);
  assert.deepEqual(rE2e.errors, []);
  assert.equal(rE2e.hasBothBtns, true);
  assert.equal(rE2e.blkCount, 2, 'must extract exactly the 2 intersecting semantic blocks');
  assert.equal(rE2e.liCount, 2, 'must preserve <li> bullet tag even for <li><p>...</p></li> Markdown DOM');
  assert.ok(rE2e.hitCount >= 2, 'must contain sharp highlighted runs across both blocks');
  assert.ok(rE2e.ctxCount >= 2, 'must contain surrounding context runs for Focus Gaussian blur');
  assert.equal(rE2e.hasCompleteStart, true, 'must include complete start of first bullet (no cut letters)');
  assert.equal(rE2e.hasCompleteEnd, true, 'must include complete end of second bullet (no cut letters)');
  assert.equal(rE2e.leakedNextPara, false, 'must NOT bleed unrelated neighboring paragraphs');
  assert.equal(rE2e.initialMode, 'focus');
  assert.equal(rE2e.afterClearMode, 'clear');
  assert.ok(rE2e.dragMovedX >= 40 && rE2e.dragMovedY >= 30, `in-page fallback pin must drag cleanly from text body (got dx=${rE2e.dragMovedX}, dy=${rE2e.dragMovedY})`);

  // Part B: Standalone Pure-Vector Desktop Pin Card behavioral & visual verification (Focus, Original, Hover-Only Bar, Wheel Zoom, Right-Click Copy Image)
  const sampleBlocks = [
    {
      tag: 'li',
      runs: [
        { text: '点图钉后，插件直接提取完整语义块，', hit: false },
        { text: '以纯矢量方式零闪烁置顶到桌面，绝不把任意一个字截成两半', hit: true },
        { text: '。', hit: false },
      ],
    },
    {
      tag: 'li',
      runs: [
        { text: '默认以「聚焦模式」呈现：', hit: true },
        { text: '划选词句以 ', hit: true },
        { text: '100% 锐利清晰度', hit: true, bold: true },
        { text: ' 框出，滚轮支持 ', hit: true },
        { text: '60%–240%', hit: true, code: true },
        { text: ' 无损矢量缩放；', hit: true },
        { text: '周围其余无关文字做柔和的高斯模糊，切换「原图」零失真清晰可读。', hit: false },
      ],
    },
  ];

  // B1. Behavioral DOM test of generated card HTML (hover-only bar, Focus<->Original, right-click Copy Image only, wheel zoom, capture hide)
  const behavHtmlPath = path.join(SCRATCH, 'v23-card-behavior.html');
  const rawCardHtml = buildPinCardHtml({
    width: 500,
    height: 220,
    color: 'coral',
    theme: 'light',
    lang: 'zh',
    blocks: sampleBlocks,
    comment: '右键仅保留「复制图片」，滚轮无损矢量缩放',
  });
  const behavHook = `<style>*{transition:none !important;}</style><script>
    const posted = [];
    window.webkit = { messageHandlers: { agPin: { postMessage: (m) => posted.push(JSON.parse(m)) } } };
    window.addEventListener('load', () => setTimeout(() => {
      const shell = document.getElementById('pin-shell');
      const bar = document.getElementById('pin-bar');
      const ctx = document.querySelector('.pin-ctx');
      const hit = document.querySelector('.pin-hit');

      const unhoveredBarOpacity = getComputedStyle(bar).opacity;
      const unhoveredBarPE = getComputedStyle(bar).pointerEvents;
      const focusCtxFilter = getComputedStyle(ctx).filter;
      const focusHitFilter = getComputedStyle(hit).filter;

      // Hover via native NSTrackingArea bridge
      window.__agPinHover(true);
      const hoveredBarOpacity = getComputedStyle(bar).opacity;
      const hoveredBarPE = getComputedStyle(bar).pointerEvents;

      // Switch to Original mode
      document.getElementById('btn-clear').click();
      const clearMode = shell.getAttribute('data-mode');
      const clearCtxFilter = getComputedStyle(ctx).filter;
      const clearCtxOpacity = getComputedStyle(ctx).opacity;

      // Right-click -> must preventDefault and post contextMenu (no Reload)
      const cmEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      document.dispatchEvent(cmEv);

      // Click Copy -> must post copyImage
      document.getElementById('btn-copy').click();

      // Capturing state -> must hide toolbar immediately
      window.__agPinCapturing(true);
      const capturingBarVis = getComputedStyle(bar).visibility;
      window.__agPinCapturing(false);

      // Unhover -> must hide toolbar again cleanly
      window.__agPinHover(false);
      const unhoveredAgainOpacity = getComputedStyle(bar).opacity;

      // Wheel up -> must post zoom > 1 (NO opacity!)
      shell.dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true, cancelable: true }));
      setTimeout(() => {
        document.title = 'V23_CARD_OK:' + JSON.stringify({
          unhoveredBarOpacity,
          unhoveredBarPE,
          focusCtxFilter,
          focusHitFilter,
          hoveredBarOpacity,
          hoveredBarPE,
          unhoveredAgainOpacity,
          clearMode,
          clearCtxFilter,
          clearCtxOpacity,
          cmPrevented: cmEv.defaultPrevented,
          capturingBarVis,
          posted,
          fitHeight: posted.find((x) => x.cmd === 'fitSize')?.height || 0,
        });
      }, 60);
    }, 80));
  </script>`;
  fs.writeFileSync(behavHtmlPath, rawCardHtml.replace('</body>', `${behavHook}</body>`), 'utf8');
  const dBehav = await runChrome(['--headless=new', '--no-sandbox', '--window-size=500,260', '--virtual-time-budget=2500', '--dump-dom', toFileUrl(behavHtmlPath)]);
  const mBehav = dBehav.stdout.match(/<title>V23_CARD_OK:([^<]+)<\/title>/);
  assert.ok(mBehav, 'v2.3 card behavioral report missing');
  const rB = JSON.parse(mBehav[1]);
  assert.equal(rB.unhoveredBarOpacity, '0', 'top-right buttons MUST be hidden when mouse is NOT hovering');
  assert.equal(rB.unhoveredBarPE, 'none');
  assert.ok(rB.focusCtxFilter.includes('blur'), `Focus mode must blur .pin-ctx (got ${rB.focusCtxFilter})`);
  assert.equal(rB.focusHitFilter, 'none', 'Focus mode must keep .pin-hit razor-sharp');
  assert.equal(rB.hoveredBarOpacity, '1', 'top-right buttons MUST appear on hover');
  assert.equal(rB.hoveredBarPE, 'auto');
  assert.equal(rB.unhoveredAgainOpacity, '0', 'top-right buttons MUST disappear immediately on mouse leave');
  assert.equal(rB.clearMode, 'clear');
  assert.equal(rB.clearCtxFilter, 'none', 'Original mode must completely remove blur with zero distortion');
  assert.equal(rB.clearCtxOpacity, '1');
  assert.equal(rB.cmPrevented, true, 'contextmenu must suppress default Safari Reload menu');
  assert.equal(rB.capturingBarVis, 'hidden', 'copy-image capture must hide toolbar cleanly');
  assert.ok(rB.posted.some((p) => p.cmd === 'contextMenu' && p.label === '复制图片'), 'right-click must request clean Copy Image menu');
  assert.ok(rB.posted.some((p) => p.cmd === 'copyImage'), 'copy button must request copyImage PNG');
  assert.ok(rB.posted.some((p) => p.cmd === 'zoom' && p.scale > 1), 'wheel up must request vector zoom > 1');
  assert.ok(!rB.posted.some((p) => p.cmd === 'opacity'), 'opacity command must never be sent');
  assert.ok(rB.fitHeight >= 140 && rB.fitHeight <= 320, `fitSize height must fit content cleanly (got ${rB.fitHeight})`);

  const cardH = Math.max(180, rB.fitHeight);

  // B2. Capture Retina 2x visual QA screenshots: Focus (light & dark, unhovered), Original (light, hovered toolbar), and 200% Vector Zoom!
  async function snapCard({ theme, mode, hovered, zoomFactor, outPng }) {
    const htmlStr = buildPinCardHtml({
      width: 500,
      height: cardH,
      color: 'coral',
      theme,
      lang: 'zh',
      blocks: sampleBlocks,
      comment: '右键仅保留「复制图片」，滚轮无损矢量缩放',
    });
    const prep = `<style>*{transition:none !important;} html{zoom:${zoomFactor};}</style><script>
      window.addEventListener('load', () => {
        ${mode === 'clear' ? "document.getElementById('btn-clear')?.click();" : ''}
        ${hovered ? 'window.__agPinHover && window.__agPinHover(true);' : ''}
      });
    </script>`;
    const tmpHtml = path.join(SCRATCH, `${path.basename(outPng, '.png')}.html`);
    fs.writeFileSync(tmpHtml, htmlStr.replace('</body>', `${prep}</body>`), 'utf8');
    const winW = Math.ceil(500 * zoomFactor);
    const winH = Math.ceil(cardH * zoomFactor);
    await runChrome([
      '--headless=new',
      '--no-sandbox',
      '--force-device-scale-factor=2',
      `--window-size=${winW},${winH}`,
      '--virtual-time-budget=1500',
      `--screenshot=${outPng}`,
      toFileUrl(tmpHtml),
    ]);
    assert.ok(fs.existsSync(outPng));
  }

  await snapCard({ theme: 'light', mode: 'focus', hovered: false, zoomFactor: 1, outPng: path.join(SCRATCH, 'v23-pin-focus-light.png') });
  await snapCard({ theme: 'dark', mode: 'focus', hovered: false, zoomFactor: 1, outPng: path.join(SCRATCH, 'v23-pin-focus-dark.png') });
  await snapCard({ theme: 'light', mode: 'clear', hovered: true, zoomFactor: 1, outPng: path.join(SCRATCH, 'v23-pin-original-hover-light.png') });
  await snapCard({ theme: 'light', mode: 'focus', hovered: false, zoomFactor: 2, outPng: path.join(SCRATCH, 'v23-pin-zoom200-light.png') });
});

test('v2.3.1 regressions: zero reanchor spin on unmatched annotations, Quick-Pin survives host pointerdown selection collapse, and × quick-delete survives ev.buttons=1 mouse jitter', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const regHtmlPath = path.join(SCRATCH, 'v231-regressions.html');

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>v2.3.1 Regressions</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #fff; color: #18181b; }
  [data-testid="conversation-view"] { padding: 48px 80px; max-width: 760px; line-height: 1.9; font-size: 15px; }
</style>
</head>
<body>
  <div data-split-root="1">
    <div data-tiling-pane="1" data-focused="true">
      <div data-testid="conversation-view" data-cascade-id="conv-reg" data-project-id="proj-r" data-project-name="Reg">
        <p id="p1">不再在位图上叠 SVG 滤镜，<strong>聚焦模式直接对上下文矢量文本施加柔和羽化高斯模糊</strong>，切到原图即刻清除模糊，呈现原生矢量排版零失真。</p>
        <p id="p2">FB（12/23 首次命中 W7 实验区 238 人，32 人 D0 付费）</p>
        <div id="stream-box"></div>
      </div>
    </div>
  </div>
  <script>
    // Pre-seed 1 UNMATCHED annotation (simulating virtualized/collapsed offscreen chat message)
    localStorage.clear();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-reg': {
        conversationId: 'conv-reg',
        conversationTitle: 'Reg Test',
        projectId: 'proj-r',
        projectName: 'Reg',
        annotations: [{
          id: 'ann_offscreen',
          color: 'amber',
          style: 'marker',
          anchor: { exact: 'THIS TEXT IS COLLAPSED OFFSCREEN', prefix: '', suffix: '', textOffset: 9999 },
          comments: [],
          resolved: false,
          createdAt: '2026-12-24T00:00:00.000Z',
          updatedAt: '2026-12-24T00:00:00.000Z',
        }],
      }
    }));

    // Simulate hostile Antigravity host capture pointerdown listener that collapses selection BEFORE bubble click!
    window.addEventListener('pointerdown', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('.ag-ann-quick-pin')) {
        try { window.getSelection().removeAllRanges(); } catch {}
      }
    }, true);

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 120));

      // 1. Regression: 25 rapid DOM mutations inside pane with an unmatched annotation MUST NOT spin reanchorAll!
      const beforeRuns = window.__agChatAnnotator.getState().reanchorRuns;
      const stream = document.getElementById('stream-box');
      for (let i = 0; i < 25; i++) {
        const sp = document.createElement('span');
        sp.textContent = 'token-' + i + ' ';
        stream.appendChild(sp);
        await new Promise(r => setTimeout(r, 25));
      }
      await new Promise(r => setTimeout(r, 320));
      const afterRuns = window.__agChatAnnotator.getState().reanchorRuns;
      const reanchorDelta = afterRuns - beforeRuns;

      // 2. Regression: Quick-Pin survives hostile host capture pointerdown collapsing selection!
      const p2 = document.getElementById('p2');
      const rPin = document.createRange();
      rPin.selectNodeContents(p2.firstChild);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rPin);
      p2.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 100));
      const pinBtn = document.querySelector('.ag-ann-quick-pin');
      // Dispatch real left-button pointerdown (host capture listener collapses selection synchronously!)
      pinBtn?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 140));
      const pinMountedAfterHostCollapse = document.querySelectorAll('.ag-ann-inpage-pin').length;

      // Close fallback pin so hover-delete test is clean
      document.querySelector('.ag-ann-inpage-pin')?.remove();

      // 3. Regression: Hover × delete button survives ev.buttons=1 jitter mousemove and deletes immediately!
      const p1 = document.getElementById('p1');
      const rMark = document.createRange();
      rMark.selectNodeContents(p1.querySelector('strong').firstChild);
      sel.removeAllRanges();
      sel.addRange(rMark);
      p1.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 100));
      const markBtn = document.querySelector('.ag-ann-quick-mark');
      markBtn?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 150));

      const countBeforeDel = window.__agChatAnnotator.getState().count;
      const delBtn = document.querySelector('.ag-ann-quick-del');
      const hasDelBtn = Boolean(delBtn);
      // Simulate pressing down + 1px mouse jitter (ev.buttons=1) that previously destroyed quickDelEl BEFORE click!
      delBtn?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
      delBtn?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, buttons: 1 }));
      const delStillAliveAfterJitter = Boolean(document.querySelector('.ag-ann-quick-del'));
      delBtn?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 140));
      const countAfterDel = window.__agChatAnnotator.getState().count;

      document.title = 'V231_REG_OK:' + JSON.stringify({
        errors,
        reanchorDelta,
        pinMountedAfterHostCollapse,
        countBeforeDel,
        hasDelBtn,
        delStillAliveAfterJitter,
        countAfterDel,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(regHtmlPath, html, 'utf8');
  const dReg = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1280,860', '--virtual-time-budget=4500', '--dump-dom', toFileUrl(regHtmlPath)]);
  const mReg = dReg.stdout.match(/<title>V231_REG_OK:([^<]+)<\/title>/);
  assert.ok(mReg, 'v2.3.1 regression report missing');
  const rReg = JSON.parse(mReg[1]);
  assert.deepEqual(rReg.errors, []);
  assert.ok(rReg.reanchorDelta <= 1, `unmatched offscreen annotation MUST NOT spin reanchorAll during streaming (got delta=${rReg.reanchorDelta})`);
  assert.equal(rReg.pinMountedAfterHostCollapse, 1, 'Quick-Pin MUST still fire even when host capture pointerdown collapses selection');
  assert.equal(rReg.countBeforeDel, 2);
  assert.equal(rReg.hasDelBtn, true);
  assert.equal(rReg.delStillAliveAfterJitter, true, '× delete button MUST survive ev.buttons=1 mousemove jitter');
  assert.equal(rReg.countAfterDel, 1, 'clicking × delete button MUST delete the highlight immediately');
});

test('Windows real WPF desktop pin parses cleanly and opens a visible topmost window (win32 only)', { skip: process.platform !== 'win32' }, async () => {
  const ps1Path = path.resolve(new URL('../src/native/pin-windows.ps1', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const parseCheck = execFileSync(
    psExe,
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `$t=$null;$e=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${ps1Path.replace(/'/g, "''")}',[ref]$t,[ref]$e);if($e.Count -gt 0){$e|ForEach-Object{[Console]::Error.WriteLine($_.ToString())};exit 1};Write-Output 'PARSE_OK'`,
    ],
    { encoding: 'utf8', timeout: 15_000 }
  );
  assert.ok(parseCheck.includes('PARSE_OK'), `pin-windows.ps1 must parse with 0 errors (got ${parseCheck})`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-win-pin-test-'));
  const selfTestOut = path.join(tmpDir, 'pin-selftest.json');
  const logs = [];
  const mgr = createDesktopPinManager({ dataDir: tmpDir, log: (m) => logs.push(m) });
  try {
    const res = mgr.pin({
      text: 'Windows WPF 实测置顶',
      blocks: [
        {
          tag: 'p',
          runs: [
            { text: 'Context prefix ', hit: false },
            { text: 'Windows WPF 实测置顶', hit: true, bold: true },
            { text: ' suffix.', hit: false },
          ],
        },
      ],
      width: 420,
      height: 140,
      color: 'violet',
      theme: 'light',
      lang: 'zh',
      selfTestMs: 600,
      selfTestOut,
    });
    assert.equal(res.mode, 'desktop-windows');

    const deadline = Date.now() + 40_000;
    while (Date.now() < deadline && !fs.existsSync(selfTestOut)) {
      await new Promise((r) => setTimeout(r, 150));
    }
    const logPath = path.join(tmpDir, 'daemon.log');
    const logBody = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
    assert.ok(fs.existsSync(selfTestOut), `Windows WPF pin must write selfTestOut (daemon.log=${logBody}; logs=${logs.join(' | ')})`);
    const report = JSON.parse(fs.readFileSync(selfTestOut, 'utf8').replace(/^\uFEFF/, ''));
    assert.equal(report.isVisible, true, `WPF IsVisible must be true (got ${JSON.stringify(report)})`);
    assert.equal(report.win32Visible, true, `Win32 IsWindowVisible must be true (got ${JSON.stringify(report)})`);
    assert.equal(report.topmost, true, `WPF Topmost must be true (got ${JSON.stringify(report)})`);
    assert.equal(report.labelsOk, true, `Chinese toolbar labels must render exact lengths without PS 5.1 constructor unpacking (got ${JSON.stringify(report)})`);
    assert.equal(report.scrollFocusable, false, `ScrollViewer.Focusable must be false (got ${JSON.stringify(report)})`);
    assert.equal(report.bodyDraggable, true, `body TextBlock and Run must be draggable (got ${JSON.stringify(report)})`);
    assert.equal(report.buttonExcluded, true, `toolbar buttons must be excluded from drag (got ${JSON.stringify(report)})`);
    assert.equal(report.dragBodyTriggered, true, `PreviewMouseLeftButtonDown on body must initiate drag (got ${JSON.stringify(report)})`);
    assert.equal(report.dragButtonIgnored, true, `PreviewMouseLeftButtonDown on close button must not initiate drag (got ${JSON.stringify(report)})`);
    assert.equal(report.movedOk, true, `window Left/Top update must move Win32 HWND rect (got ${JSON.stringify(report)})`);
    assert.ok(report.width >= 300 && report.height >= 60, `window dimensions must be valid (got ${JSON.stringify(report)})`);
    assert.equal(logBody.includes('pin-windows error'), false, `daemon.log must contain zero pin-windows errors (got ${logBody})`);
  } finally {
    mgr.closeAll();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
