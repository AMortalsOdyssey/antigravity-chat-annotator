import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { buildClientBundle } from '../src/injector.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCRATCH = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');

function runChrome(args) {
  return new Promise((resolve, reject) => {
    execFile(CHROME, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${err.message}\n${stderr}`));
      else resolve({ stdout, stderr });
    });
  });
}

test('split-pane horizontal acceptance: both left & right panes render marker, watercolor (per-pane clipPath), margin badges, and support independent highlight/edit/hover-delete', async () => {
  if (!fs.existsSync(CHROME)) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'split-horizontal.html');
  const pngPath = path.join(SCRATCH, 'split-horizontal-light.png');

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>Split Horizontal Test</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #fff; color: #18181b; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  header { height: 42px; flex-shrink: 0; border-bottom: 1px solid rgba(15,23,42,0.08); display: flex; align-items: center; padding: 0 16px; font-size: 13px; color: #64748b; }
  [data-split-root="true"] { flex: 1; display: flex; flex-direction: row; min-height: 0; }
  [data-tiling-pane] { flex: 1; min-width: 0; display: flex; flex-direction: column; border-right: 1px solid rgba(15,23,42,0.10); position: relative; }
  [data-tiling-pane]:last-child { border-right: none; }
  [data-testid="conversation-view"] { flex: 1; overflow-y: auto; padding: 28px 44px 120px; line-height: 1.85; font-size: 15px; position: relative; }
  [data-testid="agent-input-box"] { padding: 10px 24px 14px; border-top: 1px solid rgba(15,23,42,0.08); background: #fff; }
  .ed { min-height: 36px; border: 1px solid rgba(15,23,42,0.14); border-radius: 10px; padding: 8px 12px; font-size: 13px; color: #475569; }
</style>
</head>
<body>
  <header data-testid="title-menu-bar">Antigravity 横向并排双分屏验收</header>
  <div data-split-root="true">
    <div data-pane-id="pane-left" data-tiling-pane="left">
      <div data-testid="conversation-view" data-cascade-id="conv-left" data-quotable-pane-cascade-id="conv-left" data-project-id="proj-demo" data-project-name="DemoApp">
        <h3>左侧会话：增长与定价策略</h3>
        <p id="l1">推荐默认：80% 聚焦头部明星官方卡多剧情切片与优质创作者试点，确保质量底线。</p>
        <p id="l2">第二段使用水彩笔高亮：左侧水彩淡洗仅在左窗格视口内裁剪展示，绝不串屏。</p>
      </div>
      <div data-testid="agent-input-box"><div class="ed" contenteditable="true">左侧输入框</div></div>
    </div>
    <div data-pane-id="pane-right" data-tiling-pane="right">
      <div data-testid="conversation-view" data-cascade-id="conv-right" data-quotable-pane-cascade-id="conv-right" data-project-id="proj-demo" data-project-name="DemoApp">
        <h3>右侧会话：开源发布与自动更新</h3>
        <p id="r1">核心结论：npm 官方源提供 SHA-512 强完整性校验，配合 GitHub Actions 实现免密自动发布。</p>
        <p id="r2">第二段使用水彩笔高亮：右侧水彩淡洗同样实时渲染，与左侧完全并存。</p>
        <p id="r3">第三段用于测试在右侧窗格直接划词高亮、点击改色及悬停按 D 快捷键删除。</p>
      </div>
      <div data-testid="agent-input-box"><div class="ed" contenteditable="true">右侧输入框</div></div>
    </div>
  </div>
  <script>
    localStorage.clear();
    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-left': {
        conversationId: 'conv-left', conversationTitle: '增长与定价策略', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'la1', color: 'amber', style: 'marker', anchor: { exact: '80% 聚焦头部明星官方卡多剧情切片与优质创作者试点' }, comments: [{ id: 'lc1', body: '左窗格评论', author: 'user', createdAt: now }], resolved: false, createdAt: now, updatedAt: now },
          { id: 'la2', color: 'sage', style: 'watercolor', anchor: { exact: '左侧水彩淡洗仅在左窗格视口内裁剪展示' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
      'conv-right': {
        conversationId: 'conv-right', conversationTitle: '开源发布与自动更新', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'ra1', color: 'amber', style: 'marker', anchor: { exact: 'npm 官方源提供 SHA-512 强完整性校验' }, comments: [{ id: 'rc1', body: '右窗格评论', author: 'user', createdAt: now }], resolved: false, createdAt: now, updatedAt: now },
          { id: 'ra2', color: 'cobalt', style: 'watercolor', anchor: { exact: '右侧水彩淡洗同样实时渲染，与左侧完全并存' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
    }));

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message || e)));
      await new Promise((r) => setTimeout(r, 150));

      const st0 = window.__agChatAnnotator.getState();
      const markerAmber0 = CSS.highlights.get('ag-ann-hl-marker-amber')?.size || 0;
      const wcClips0 = document.querySelectorAll('#ag-chat-annotator-paint-layer clipPath').length;
      const wcPaths0 = document.querySelectorAll('#ag-chat-annotator-paint-layer svg path').length;
      const badges = Array.from(document.querySelectorAll('.ag-ann-margin-badge'));
      const badgeLefts = badges.map((b) => Math.round(b.getBoundingClientRect().left)).sort((a, b) => a - b);

      // 1. Select inside RIGHT pane (conv-right): default Quick-Mark mode must NOT auto-highlight; clicking Quick-Mark pill highlights in conv-right!
      const r3 = document.getElementById('r3');
      const rangeR = document.createRange();
      rangeR.setStart(r3.firstChild, 7);
      rangeR.setEnd(r3.firstChild, 26);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rangeR);
      r3.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 120));
      const quickMarkAppearedInRight = Boolean(document.querySelector('.ag-ann-quick-mark'));
      const noAccidentalAutoInRight = window.__agChatAnnotator.getState().allResolvedCount === 4;
      document.querySelector('.ag-ann-quick-mark')?.click();
      await new Promise((r) => setTimeout(r, 140));

      const stAfterRightDrag = window.__agChatAnnotator.getState();
      const markerAmberAfterDrag = CSS.highlights.get('ag-ann-hl-marker-amber')?.size || 0;

      // 2. Click existing highlight in LEFT pane (while right pane is active!) and switch its color to coral
      const l1 = document.getElementById('l1');
      const lRect = l1.getBoundingClientRect();
      l1.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: lRect.left + 120, clientY: lRect.top + 14 }));
      await new Promise((r) => setTimeout(r, 80));
      const leftPopOpen = Boolean(document.querySelector('.ag-ann-popover'));
      const leftPopQuote = document.querySelector('.ag-ann-pop-quote')?.textContent || '';
      document.querySelector('.ag-ann-popover .ag-ann-swatch[data-color="coral"]')?.click();
      await new Promise((r) => setTimeout(r, 90));
      const markerCoralAfterLeftEdit = CSS.highlights.get('ag-ann-hl-marker-coral')?.size || 0;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise((r) => setTimeout(r, 50));

      // 3. Hover the freshly created highlight in RIGHT pane (while left pane is active!) and press D to delete it
      const r3Rect = r3.getBoundingClientRect();
      r3.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r3Rect.left + 140, clientY: r3Rect.top + 14 }));
      await new Promise((r) => setTimeout(r, 120));
      const rightQuickDelVisible = Boolean(document.querySelector('.ag-ann-quick-del'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
      await new Promise((r) => setTimeout(r, 100));

      const dbAfter = JSON.parse(localStorage.getItem('ag_chat_annotator_fallback_v1') || '{}');
      const leftCountFinal = dbAfter['conv-left']?.annotations?.length || 0;
      const rightCountFinal = dbAfter['conv-right']?.annotations?.length || 0;
      const stFinal = window.__agChatAnnotator.getState();

      document.title = 'SPLIT_H_OK:' + JSON.stringify({
        errors,
        visiblePaneCount: st0.visiblePaneCount,
        visibleConversationIds: st0.visibleConversationIds,
        allResolvedCount0: st0.allResolvedCount,
        markerAmber0,
        wcClips0,
        wcPaths0,
        badgeCount: badges.length,
        badgeLefts,
        quickMarkAppearedInRight,
        noAccidentalAutoInRight,
        activeAfterRightDrag: stAfterRightDrag.conversationId,
        allResolvedAfterDrag: stAfterRightDrag.allResolvedCount,
        markerAmberAfterDrag,
        leftPopOpen,
        leftPopQuote,
        markerCoralAfterLeftEdit,
        rightQuickDelVisible,
        leftCountFinal,
        rightCountFinal,
        allResolvedFinal: stFinal.allResolvedCount,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');
  const dump = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4500', '--dump-dom', `file://${htmlPath}`]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4500', `--screenshot=${pngPath}`, `file://${htmlPath}`]);
  const m = dump.stdout.match(/<title>SPLIT_H_OK:([^<]+)<\/title>/);
  assert.ok(m, 'Horizontal split-pane report missing');
  const r = JSON.parse(m[1]);

  assert.deepEqual(r.errors, []);
  assert.equal(r.visiblePaneCount, 2, 'must detect both horizontal split panes');
  assert.deepEqual(r.visibleConversationIds, ['conv-left', 'conv-right']);
  assert.equal(r.allResolvedCount0, 4, 'must resolve all 4 annotations across both left & right panes simultaneously');
  assert.equal(r.markerAmber0, 2, 'CSS.highlights must contain marker ranges from BOTH panes');
  assert.equal(r.wcClips0, 2, 'watercolor SVG must create separate clipPath per pane');
  assert.ok(r.wcPaths0 >= 2, 'watercolor strokes must render in BOTH panes');
  assert.equal(r.badgeCount, 2, 'both panes must show their own comment margin badge');
  assert.ok(r.badgeLefts[0] < 720 && r.badgeLefts[1] > 1300, `badges must sit at each pane right edge (got ${JSON.stringify(r.badgeLefts)})`);
  assert.equal(r.quickMarkAppearedInRight, true, 'selecting text in right pane must float Quick-Mark pill');
  assert.equal(r.noAccidentalAutoInRight, true, 'default Quick-Mark mode must not auto-highlight before click');
  assert.equal(r.activeAfterRightDrag, 'conv-right', 'clicking Quick-Mark in right pane must activate and save to conv-right');
  assert.equal(r.allResolvedAfterDrag, 5);
  assert.equal(r.markerAmberAfterDrag, 3);
  assert.equal(r.leftPopOpen, true, 'clicking highlight in left pane must open Popover even while right pane was active');
  assert.ok(r.leftPopQuote.includes('80% 聚焦头部明星官方卡'));
  assert.equal(r.markerCoralAfterLeftEdit, 1, 'color switch inside left pane Popover must update left highlight immediately');
  assert.equal(r.rightQuickDelVisible, true, 'hovering highlight in non-active right pane must show tiny × delete pill');
  assert.equal(r.leftCountFinal, 2, 'deleting right pane highlight via D must keep left pane untouched');
  assert.equal(r.rightCountFinal, 2, 'right pane fresh highlight must be deleted cleanly');
  assert.equal(r.allResolvedFinal, 4);
  assert.equal(r.docOverflowX, 0);
});

test('split-pane vertical + dynamic mount + duplicate-same-conversation acceptance', async () => {
  if (!fs.existsSync(CHROME)) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'split-vertical.html');
  const pngPath = path.join(SCRATCH, 'split-vertical-light.png');

  const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" class="light">
<head>
<meta charset="utf-8" />
<title>Split Vertical Test</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #fff; color: #18181b; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  header { height: 42px; flex-shrink: 0; border-bottom: 1px solid rgba(15,23,42,0.08); display: flex; align-items: center; padding: 0 16px; font-size: 13px; color: #64748b; }
  [data-split-root="true"] { flex: 1; display: flex; flex-direction: column; min-height: 0; }
  [data-tiling-pane] { flex: 1; min-height: 0; display: flex; flex-direction: column; border-bottom: 1px solid rgba(15,23,42,0.12); position: relative; }
  [data-tiling-pane]:last-child { border-bottom: none; }
  [data-testid="conversation-view"] { flex: 1; overflow-y: auto; padding: 20px 64px 72px; line-height: 1.85; font-size: 15px; }
  [data-testid="agent-input-box"] { padding: 8px 32px 10px; border-top: 1px solid rgba(15,23,42,0.08); background: #fff; }
  .ed { min-height: 30px; border: 1px solid rgba(15,23,42,0.14); border-radius: 9px; padding: 6px 10px; font-size: 13px; color: #475569; }
</style>
</head>
<body>
  <header data-testid="title-menu-bar">Antigravity 纵向并排上下分屏验收</header>
  <div id="splitRoot" data-split-root="true">
    <div data-pane-id="pane-top" data-tiling-pane="top">
      <div data-testid="conversation-view" data-cascade-id="conv-top" data-project-id="proj-demo" data-project-name="DemoApp">
        <h3>上方窗格：架构方案评审</h3>
        <p id="t1">上方窗格的关键结论：所有用户数据严格独立持久化，升级与重装零丢失。</p>
      </div>
      <div data-testid="agent-input-box"><div class="ed" contenteditable="true">上方输入框</div></div>
    </div>
  </div>
  <script>
    localStorage.clear();
    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-top': {
        conversationId: 'conv-top', conversationTitle: '架构方案评审', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'ta1', color: 'amber', style: 'marker', anchor: { exact: '所有用户数据严格独立持久化，升级与重装零丢失' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
      'conv-bottom': {
        conversationId: 'conv-bottom', conversationTitle: '性能优化复盘', projectId: 'proj-demo', projectName: 'DemoApp', updatedAt: now,
        annotations: [
          { id: 'ba1', color: 'sage', style: 'marker', anchor: { exact: '下方窗格的核心指标：首屏渲染耗时下降 42%' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
          { id: 'ba2', color: 'coral', style: 'watercolor', anchor: { exact: '纵向分屏底部水彩高亮同样清晰可见' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
    }));

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message || e)));
      await new Promise((r) => setTimeout(r, 120));
      const beforeSplitPanes = window.__agChatAnnotator.getState().visiblePaneCount;

      // Dynamically split vertically by appending bottom pane under [data-split-root]
      const bottomPane = document.createElement('div');
      bottomPane.setAttribute('data-pane-id', 'pane-bottom');
      bottomPane.setAttribute('data-tiling-pane', 'bottom');
      const bottomConv = document.createElement('div');
      bottomConv.setAttribute('data-testid', 'conversation-view');
      bottomConv.setAttribute('data-cascade-id', 'conv-bottom');
      bottomConv.setAttribute('data-project-id', 'proj-demo');
      bottomConv.setAttribute('data-project-name', 'DemoApp');
      const h = document.createElement('h3');
      h.textContent = '下方窗格：性能优化复盘';
      const p1 = document.createElement('p');
      p1.textContent = '下方窗格的核心指标：首屏渲染耗时下降 42%，流式零阻塞。';
      const p2 = document.createElement('p');
      p2.textContent = '纵向分屏底部水彩高亮同样清晰可见，不超出下窗格边界。';
      bottomConv.append(h, p1, p2);
      const bottomInput = document.createElement('div');
      bottomInput.setAttribute('data-testid', 'agent-input-box');
      const ed = document.createElement('div');
      ed.className = 'ed';
      ed.setAttribute('contenteditable', 'true');
      ed.textContent = '下方输入框';
      bottomInput.appendChild(ed);
      bottomPane.append(bottomConv, bottomInput);
      document.getElementById('splitRoot').appendChild(bottomPane);

      await new Promise((r) => setTimeout(r, 240));
      const stVertical = window.__agChatAnnotator.getState();
      const amberVertical = CSS.highlights.get('ag-ann-hl-marker-amber')?.size || 0;
      const sageVertical = CSS.highlights.get('ag-ann-hl-marker-sage')?.size || 0;
      const wcVerticalPaths = document.querySelectorAll('#ag-chat-annotator-paint-layer svg path').length;

      // Also verify opening the SAME conversation in BOTH panes mirrors highlights into both!
      const dupPane = document.createElement('div');
      dupPane.setAttribute('data-pane-id', 'pane-dup');
      dupPane.setAttribute('data-tiling-pane', 'bottom-dup');
      const dupConv = document.createElement('div');
      dupConv.setAttribute('data-testid', 'conversation-view');
      dupConv.setAttribute('data-cascade-id', 'conv-top');
      const dp = document.createElement('p');
      dp.textContent = '重复窗格副本：所有用户数据严格独立持久化，升级与重装零丢失。';
      dupConv.appendChild(dp);
      dupPane.appendChild(dupConv);
      document.getElementById('splitRoot').appendChild(dupPane);
      await new Promise((r) => setTimeout(r, 240));
      const amberWithSameConvDup = CSS.highlights.get('ag-ann-hl-marker-amber')?.size || 0;
      dupPane.remove();
      await new Promise((r) => setTimeout(r, 200));

      document.title = 'SPLIT_V_OK:' + JSON.stringify({
        errors,
        beforeSplitPanes,
        afterSplitPanes: stVertical.visiblePaneCount,
        afterSplitResolved: stVertical.allResolvedCount,
        amberVertical,
        sageVertical,
        wcVerticalPaths,
        amberWithSameConvDup,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
    })();
  </script>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');
  const dump = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4500', '--dump-dom', `file://${htmlPath}`]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4500', `--screenshot=${pngPath}`, `file://${htmlPath}`]);
  const m = dump.stdout.match(/<title>SPLIT_V_OK:([^<]+)<\/title>/);
  assert.ok(m, 'Vertical split-pane report missing');
  const r = JSON.parse(m[1]);

  assert.deepEqual(r.errors, []);
  assert.equal(r.beforeSplitPanes, 1);
  assert.equal(r.afterSplitPanes, 2, 'splitRootObserver must detect dynamically added vertical pane automatically');
  assert.equal(r.afterSplitResolved, 3, 'both top & bottom panes must render all their highlights');
  assert.equal(r.amberVertical, 1, 'top pane amber highlight must stay active');
  assert.equal(r.sageVertical, 1, 'bottom pane sage highlight must render simultaneously');
  assert.ok(r.wcVerticalPaths >= 1, 'bottom pane watercolor highlight must render');
  assert.equal(r.amberWithSameConvDup, 2, 'opening the same conversation in two panes must highlight BOTH panes simultaneously');
  assert.equal(r.docOverflowX, 0);
});
