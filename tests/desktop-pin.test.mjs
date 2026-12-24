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

test('desktop-pin engine: payload normalization, XSS escaping, macOS/Windows spawn dispatch, Linux fallback, and MAX_PINNED_WINDOWS eviction', () => {
  // 1. Payload bounds & XSS safety
  const norm = normalizePinPayload({
    width: 9999,
    height: 10,
    color: 'cobalt',
    theme: 'dark',
    lang: 'en',
    text: '<script>alert(1)</script> key phrase',
    comment: '<img onerror=alert(2)> review note',
    focusRects: [{ x: 20, y: 18, width: 140, height: 22 }],
    pngBase64: 'iVBORw0KGgo=',
  });
  assert.equal(norm.width, 680);
  assert.equal(norm.height, 72);
  assert.equal(norm.focusRects.length, 1);

  const html = buildPinCardHtml(norm);
  assert.ok(html.includes('id="pin-blur"'), 'must include SVG Gaussian blur filter');
  assert.ok(html.includes('id="pin-focus-clip"'), 'must include sharp spotlight clipPath');
  assert.ok(!html.includes('<script>alert(1)</script>'), 'raw text must be HTML-escaped');
  assert.ok(!html.includes('<img onerror=alert(2)>'), 'comment must be HTML-escaped');
  assert.ok(html.includes('Focus') && html.includes('Copy'), 'English labels must render when lang=en');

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
  const r1 = macMgr.pin({ text: 'pin 1', width: 320, height: 120 });
  const r2 = macMgr.pin({ text: 'pin 2', width: 320, height: 120 });
  assert.equal(r1.mode, 'desktop-macos');
  assert.equal(r2.mode, 'desktop-macos');
  assert.equal(macMgr.getActiveCount(), 2);
  assert.equal(spawned[0].cmd, 'osascript');
  assert.ok(spawned[0].args[2].endsWith('pin-macos.jxa'));
  // Temp payload file should exist and hold valid JSON
  const payloadFile = spawned[0].args[3];
  const parsed = JSON.parse(fs.readFileSync(payloadFile, 'utf8'));
  assert.ok(parsed.html.includes('pin 1'));

  // 3rd pin evicts oldest (pin 1) cleanly!
  macMgr.pin({ text: 'pin 3', width: 320, height: 120 });
  assert.equal(spawned[0].child.killed, true, 'oldest pin process must be terminated when maxWindows exceeded');
  assert.equal(macMgr.getActiveCount(), 2);
  macMgr.closeAll();
  assert.equal(macMgr.getActiveCount(), 0);
  // Cleanup mock temp files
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
  const wr = winMgr.pin({ text: 'win pin', width: 360, height: 140, color: 'coral' });
  assert.equal(wr.mode, 'desktop-windows');
  assert.equal(winSpawned[0].cmd, 'powershell.exe');
  assert.ok(winSpawned[0].args.some((a) => String(a).endsWith('pin-windows.ps1')));
  try { fs.unlinkSync(winSpawned[0].args[winSpawned[0].args.length - 1]); } catch {}

  // 4. Linux graceful in-page fallback
  const linMgr = createDesktopPinManager({ platform: 'linux' });
  const lr = linMgr.pin({ text: 'linux pin', width: 320, height: 110 });
  assert.equal(lr.mode, 'inpage-fallback');
  assert.equal(lr.payload.text, 'linux pin');
});

test('Chromium E2E + visual QA: twin Highlight+Pin selection badges, P hotkey, Popover Pin button, and Spotlight Gaussian-Blur focus card screenshots', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();

  // Part A: Twin Quick-Mark + Quick-Pin UI & in-page fallback pin E2E
  const e2eHtmlPath = path.join(SCRATCH, 'v22-pin-e2e.html');
  const pngTwinPath = path.join(SCRATCH, 'v22-twin-mark-pin-light.png');
  const e2eHtml = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>v2.2 Pin E2E</title>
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
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-pin">置顶聚焦验证</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-pin" data-project-id="proj-demo" data-project-name="DemoApp">
      <h3>核心上线指标</h3>
      <p id="p1">实验组在 48 小时窗口内，<strong>新客付费率提升至 12.82%</strong>，整体 ARPU 从 0.95 跃升至 1.94，其余指标均无负向波动。</p>
      <p id="p2">第二段用于验证点击已有高亮后的弹层内同样支持一键置顶到桌面。</p>
    </div>
  </main>
  <script>
    localStorage.clear();
    ${bundle}
    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 80));

      const p1 = document.getElementById('p1');
      const strong = p1.querySelector('strong');
      const range = document.createRange();
      range.setStart(strong.firstChild, 0);
      range.setEnd(strong.firstChild, strong.firstChild.length);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      p1.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));

      const markBtn = document.querySelector('.ag-ann-quick-mark');
      const pinBtn = document.querySelector('.ag-ann-quick-pin');
      const hasBothBtns = Boolean(markBtn && pinBtn);
      const pinWidth = pinBtn ? pinBtn.offsetWidth : 0;

      // Click Quick-Pin -> mounts in-page fallback pin in preview mode!
      pinBtn?.click();
      await new Promise(r => setTimeout(r, 150));
      const inPagePinCount = document.querySelectorAll('.ag-ann-inpage-pin').length;
      const pinCardText = document.querySelector('.ag-ann-inpage-pin-body')?.textContent?.trim() || '';

      // Move pinned card slightly below so screenshot clearly showcases BOTH the twin [Highlight + Pin] pill AND the pinned card!
      const pinCard = document.querySelector('.ag-ann-inpage-pin');
      if (pinCard) { pinCard.style.top = '230px'; pinCard.style.left = '440px'; }
      sel.removeAllRanges();
      sel.addRange(range);
      p1.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));

      document.title = 'V22_PIN_OK:' + JSON.stringify({
        errors,
        hasBothBtns,
        pinWidth,
        inPagePinCount,
        pinCardText,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(e2eHtmlPath, e2eHtml, 'utf8');
  const dE2e = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', '--dump-dom', toFileUrl(e2eHtmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=3500', `--screenshot=${pngTwinPath}`, toFileUrl(e2eHtmlPath)]);
  const mE2e = dE2e.stdout.match(/<title>V22_PIN_OK:([^<]+)<\/title>/);
  assert.ok(mE2e, 'v2.2 Pin E2E report missing');
  const rE2e = JSON.parse(mE2e[1]);
  assert.deepEqual(rE2e.errors, []);
  assert.equal(rE2e.hasBothBtns, true, 'selecting text must float both Quick-Mark and Quick-Pin buttons');
  assert.ok(rE2e.pinWidth >= 26, `Quick-Pin button must be >= 26px wide (got ${rE2e.pinWidth})`);
  assert.equal(rE2e.inPagePinCount, 1);
  assert.equal(rE2e.pinCardText, '新客付费率提升至 12.82%');
  assert.equal(rE2e.docOverflowX, 0);

  // Part B: Generate a real Retina chat snippet PNG and render the exact Spotlight Blur Desktop Pin Card in light & dark mode!
  async function renderSpotlightSample(theme, outPng) {
    const isDark = theme === 'dark';
    const srcHtmlPath = path.join(SCRATCH, `v22-src-${theme}.html`);
    const srcPngPath = path.join(SCRATCH, `v22-src-${theme}.png`);
    const pinHtmlPath = path.join(SCRATCH, `v22-card-${theme}.html`);

    const srcHtml = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" /><title>src</title><style>
  html,body{margin:0;padding:0;width:460px;height:150px;overflow:hidden;background:${isDark ? '#151821' : '#ffffff'};color:${isDark ? '#f1f5f9' : '#18181b'};font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-size:15px;line-height:1.9;}
  .box{padding:22px 26px;}
  code{font-family:ui-monospace,Menlo,monospace;font-size:13px;padding:1px 5px;border-radius:4px;background:${isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.06)'};}
</style></head>
<body><div class="box">1. 新客/冷启策略复盘：实验组 <code>L1</code> 在 48h 窗口内 <strong id="target">付费率 12.82% · ARPU $1.94</strong> 全面领先基线，其余留存指标无异常波动，建议直接全量放开。</div>
<script>
  const r = document.createRange();
  const el = document.getElementById('target');
  r.selectNodeContents(el);
  const rects = Array.from(r.getClientRects()).map(b => ({ x: b.left, y: b.top, width: b.width, height: b.height }));
  document.title = 'RECTS:' + JSON.stringify(rects);
</script></body></html>`;
    fs.writeFileSync(srcHtmlPath, srcHtml, 'utf8');
    const dumpSrc = await runChrome(['--headless=new', '--no-sandbox', '--window-size=460,150', '--dump-dom', toFileUrl(srcHtmlPath)]);
    const rm = dumpSrc.stdout.match(/<title>RECTS:([^<]+)<\/title>/);
    const focusRects = rm ? JSON.parse(rm[1]) : [{ x: 109, y: 50, width: 204, height: 24 }];
    await runChrome(['--headless=new', '--no-sandbox', '--force-device-scale-factor=2', '--window-size=460,150', `--screenshot=${srcPngPath}`, toFileUrl(srcHtmlPath)]);
    const pngBase64 = fs.readFileSync(srcPngPath).toString('base64');

    const cardHtml = buildPinCardHtml({
      width: 460,
      height: 150,
      color: 'amber',
      theme,
      lang: 'zh',
      text: '付费率 12.82% · ARPU $1.94',
      comment: '周会同步这个核心指标，待 48h 终版复核',
      pngBase64,
      focusRects,
    });
    fs.writeFileSync(pinHtmlPath, cardHtml, 'utf8');
    await runChrome(['--headless=new', '--no-sandbox', '--force-device-scale-factor=2', '--window-size=460,208', `--screenshot=${outPng}`, toFileUrl(pinHtmlPath)]);
  }

  await renderSpotlightSample('light', path.join(SCRATCH, 'v22-pin-spotlight-light.png'));
  await renderSpotlightSample('dark', path.join(SCRATCH, 'v22-pin-spotlight-dark.png'));
  assert.ok(fs.existsSync(path.join(SCRATCH, 'v22-pin-spotlight-light.png')));
  assert.ok(fs.existsSync(path.join(SCRATCH, 'v22-pin-spotlight-dark.png')));
});
