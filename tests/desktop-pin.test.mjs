import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { buildPinCardHtml, normalizePinPayload, createDesktopPinManager } from '../src/desktop-pin.mjs';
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
  assert.equal(winSpawned[0].cmd, 'powershell.exe');
  assert.ok(winSpawned[0].args.some((a) => String(a).endsWith('pin-windows.ps1')));
  const winPayloadPath = winSpawned[0].args[winSpawned[0].args.length - 1];
  const winParsed = JSON.parse(fs.readFileSync(winPayloadPath, 'utf8'));
  assert.equal(winParsed.hasContext, true);
  assert.equal(winParsed.blocks.length, 1);
  try { fs.unlinkSync(winPayloadPath); } catch {}

  // 4. Linux graceful in-page fallback
  const linMgr = createDesktopPinManager({ platform: 'linux' });
  const lr = linMgr.pin({ text: 'linux pin', width: 360, height: 110 });
  assert.equal(lr.mode, 'inpage-fallback');
  assert.equal(lr.payload.text, 'linux pin');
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
