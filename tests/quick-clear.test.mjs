import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createAnnotationStore } from '../src/store.mjs';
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

test('store clearByScope & restoreBatch: supports conv/project/all × highlights/comments, protects archived convs, and restores atomically', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-ann-qclear-'));
  try {
    const store = createAnnotationStore({ dataDir: dir });

    // Project A: conv-a1 (2 highlights + 1 comment), conv-a2 (1 highlight + 1 comment), conv-a-arch (archived: 1 highlight + 1 comment)
    store.createAnnotation({ conversationId: 'conv-a1', conversationTitle: 'A1', projectId: 'proj-a', projectName: 'Alpha', color: 'amber', anchor: { exact: 'a1 hl 1', textOffset: 10 } });
    store.createAnnotation({ conversationId: 'conv-a1', conversationTitle: 'A1', projectId: 'proj-a', projectName: 'Alpha', color: 'sage', anchor: { exact: 'a1 hl 2', textOffset: 30 } });
    store.createAnnotation({ conversationId: 'conv-a1', conversationTitle: 'A1', projectId: 'proj-a', projectName: 'Alpha', color: 'coral', anchor: { exact: 'a1 cmt 1', textOffset: 50 }, comment: 'Review note A1' });

    store.createAnnotation({ conversationId: 'conv-a2', conversationTitle: 'A2', projectId: 'proj-a', projectName: 'Alpha', color: 'cobalt', anchor: { exact: 'a2 hl 1', textOffset: 10 } });
    store.createAnnotation({ conversationId: 'conv-a2', conversationTitle: 'A2', projectId: 'proj-a', projectName: 'Alpha', color: 'coral', anchor: { exact: 'a2 cmt 1', textOffset: 40 }, comment: 'Review note A2' });

    store.createAnnotation({ conversationId: 'conv-a-arch', conversationTitle: 'A-Arch', projectId: 'proj-a', projectName: 'Alpha', color: 'amber', anchor: { exact: 'arch hl', textOffset: 10 } });
    store.createAnnotation({ conversationId: 'conv-a-arch', conversationTitle: 'A-Arch', projectId: 'proj-a', projectName: 'Alpha', color: 'coral', anchor: { exact: 'arch cmt', textOffset: 30 }, comment: 'Archived comment' });
    store.setConversationArchived({ conversationId: 'conv-a-arch', archived: true });

    // Project B: conv-b1 (1 highlight + 1 comment)
    store.createAnnotation({ conversationId: 'conv-b1', conversationTitle: 'B1', projectId: 'proj-b', projectName: 'Beta', color: 'amber', anchor: { exact: 'b1 hl 1', textOffset: 10 } });
    store.createAnnotation({ conversationId: 'conv-b1', conversationTitle: 'B1', projectId: 'proj-b', projectName: 'Beta', color: 'sage', anchor: { exact: 'b1 cmt 1', textOffset: 40 }, comment: 'Review note B1' });

    // Verify listProjects exposes accurate highlightOnlyCount & commentedAnnotationCount
    const tree = store.listProjects();
    const projA = tree.projects.find((p) => p.projectId === 'proj-a');
    const cA1 = projA.conversations.find((c) => c.conversationId === 'conv-a1');
    assert.equal(cA1.highlightOnlyCount, 2);
    assert.equal(cA1.commentedAnnotationCount, 1);

    // 1. Scope = conv, kind = highlights
    const rConvHl = store.clearByScope({ scope: 'conv', conversationId: 'conv-a1', kind: 'highlights' });
    assert.equal(rConvHl.clearedCount, 2);
    assert.equal(rConvHl.affectedConversations, 1);
    assert.equal(store.listAnnotations('conv-a1').annotations.length, 1);
    assert.equal(store.listAnnotations('conv-a1').annotations[0].comments[0].body, 'Review note A1');

    // Undo conv highlights
    const uConvHl = store.restoreBatch({ snapshots: rConvHl.snapshots });
    assert.equal(uConvHl.restoredCount, 2);
    assert.equal(store.listAnnotations('conv-a1').annotations.length, 3);

    // 2. Scope = project, kind = highlights (clears conv-a1 & conv-a2 highlights ONLY; preserves comments, Project B, and archived conv-a-arch!)
    const rProjHl = store.clearByScope({ scope: 'project', projectId: 'proj-a', kind: 'highlights' });
    assert.equal(rProjHl.clearedCount, 3);
    assert.equal(rProjHl.affectedConversations, 2);
    assert.equal(store.listAnnotations('conv-a1').annotations.length, 1);
    assert.equal(store.listAnnotations('conv-a2').annotations.length, 1);
    assert.equal(store.listAnnotations('conv-a-arch').annotations.length, 2, 'archived conv must be protected on project clear');
    assert.equal(store.listAnnotations('conv-b1').annotations.length, 2, 'other project must be untouched');

    // Undo project highlights atomically
    const uProjHl = store.restoreBatch({ snapshots: rProjHl.snapshots });
    assert.equal(uProjHl.restoredCount, 3);
    assert.equal(uProjHl.affectedConversations, 2);
    assert.equal(store.listAnnotations('conv-a1').annotations.length, 3);
    assert.equal(store.listAnnotations('conv-a2').annotations.length, 2);

    // 3. Scope = all, kind = comments (clears comments across all active convs in A & B; protects archived conv-a-arch and pure highlights!)
    const rAllCmt = store.clearByScope({ scope: 'all', kind: 'comments' });
    assert.equal(rAllCmt.clearedCount, 3);
    assert.equal(rAllCmt.affectedConversations, 3);
    assert.equal(store.listAnnotations('conv-a1').annotations.length, 2);
    assert.equal(store.listAnnotations('conv-a2').annotations.length, 1);
    assert.equal(store.listAnnotations('conv-b1').annotations.length, 1);
    assert.equal(store.listAnnotations('conv-a-arch').annotations.length, 2, 'archived conv must be protected on global clear');

    // Undo global comments atomically
    const uAllCmt = store.restoreBatch({ snapshots: rAllCmt.snapshots });
    assert.equal(uAllCmt.restoredCount, 3);
    assert.equal(store.listAnnotations('conv-b1').annotations.length, 2);
    assert.equal(store.listAnnotations('conv-b1').annotations.find((a) => a.comments.length > 0).comments[0].body, 'Review note B1');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Chromium E2E + visual QA: Drawer unified Quick-Clear dropdown across Chat / Project / All scopes (highlights & comments + Undo) in Light & Dark mode', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();

  function buildFixtureHtml(theme, interactiveRun) {
    const isDark = theme === 'dark';
    const seedDb = {
      'conv-a1': {
        conversationId: 'conv-a1',
        conversationTitle: 'Alpha 核心优化',
        projectId: 'proj-a',
        projectName: 'Alpha',
        archived: false,
        hostStatus: 'active',
        updatedAt: '2026-12-24T08:00:00.000Z',
        annotations: [
          { id: 'ann_a1_h1', color: 'amber', style: 'marker', anchor: { exact: '新客付费率提升至 12.82%', prefix: '', suffix: '', textOffset: 0 }, comments: [], resolved: false, createdAt: '2026-12-24T08:00:01.000Z', updatedAt: '2026-12-24T08:00:01.000Z' },
          { id: 'ann_a1_h2', color: 'sage', style: 'marker', anchor: { exact: 'ARPU 跃升至 1.94', prefix: '', suffix: '', textOffset: 30 }, comments: [], resolved: false, createdAt: '2026-12-24T08:00:02.000Z', updatedAt: '2026-12-24T08:00:02.000Z' },
          { id: 'ann_a1_c1', color: 'coral', style: 'marker', anchor: { exact: '留存基线无波动', prefix: '', suffix: '', textOffset: 55 }, comments: [{ id: 'cmt_1', body: '周会同步核对', author: 'user', createdAt: '2026-12-24T08:00:03.000Z', updatedAt: '2026-12-24T08:00:03.000Z' }], resolved: false, createdAt: '2026-12-24T08:00:03.000Z', updatedAt: '2026-12-24T08:00:03.000Z' },
        ],
      },
      'conv-a2': {
        conversationId: 'conv-a2',
        conversationTitle: 'Alpha 埋点核对',
        projectId: 'proj-a',
        projectName: 'Alpha',
        archived: false,
        hostStatus: 'active',
        updatedAt: '2026-12-24T07:50:00.000Z',
        annotations: [
          { id: 'ann_a2_h1', color: 'cobalt', style: 'marker', anchor: { exact: 'InsightFlow 验收通过', prefix: '', suffix: '', textOffset: 0 }, comments: [], resolved: false, createdAt: '2026-12-24T07:50:01.000Z', updatedAt: '2026-12-24T07:50:01.000Z' },
          { id: 'ann_a2_c1', color: 'coral', style: 'marker', anchor: { exact: '补一个字段校验', prefix: '', suffix: '', textOffset: 20 }, comments: [{ id: 'cmt_2', body: '下周二补测', author: 'user', createdAt: '2026-12-24T07:50:02.000Z', updatedAt: '2026-12-24T07:50:02.000Z' }], resolved: false, createdAt: '2026-12-24T07:50:02.000Z', updatedAt: '2026-12-24T07:50:02.000Z' },
        ],
      },
      'conv-a-arch': {
        conversationId: 'conv-a-arch',
        conversationTitle: 'Alpha 历史归档',
        projectId: 'proj-a',
        projectName: 'Alpha',
        archived: true,
        hostStatus: 'archived',
        updatedAt: '2026-12-23T07:00:00.000Z',
        annotations: [
          { id: 'ann_arch_1', color: 'amber', style: 'marker', anchor: { exact: '已归档受保护高亮', prefix: '', suffix: '', textOffset: 0 }, comments: [], resolved: false, createdAt: '2026-12-23T07:00:01.000Z', updatedAt: '2026-12-23T07:00:01.000Z' },
        ],
      },
      'conv-b1': {
        conversationId: 'conv-b1',
        conversationTitle: 'Beta 发布排查',
        projectId: 'proj-b',
        projectName: 'Beta',
        archived: false,
        hostStatus: 'active',
        updatedAt: '2026-12-24T07:40:00.000Z',
        annotations: [
          { id: 'ann_b1_h1', color: 'amber', style: 'marker', anchor: { exact: 'Beta 灰度通过', prefix: '', suffix: '', textOffset: 0 }, comments: [], resolved: false, createdAt: '2026-12-24T07:40:01.000Z', updatedAt: '2026-12-24T07:40:01.000Z' },
          { id: 'ann_b1_c1', color: 'sage', style: 'marker', anchor: { exact: 'Beta 备注项', prefix: '', suffix: '', textOffset: 20 }, comments: [{ id: 'cmt_3', body: '已确认', author: 'user', createdAt: '2026-12-24T07:40:02.000Z', updatedAt: '2026-12-24T07:40:02.000Z' }], resolved: false, createdAt: '2026-12-24T07:40:02.000Z', updatedAt: '2026-12-24T07:40:02.000Z' },
        ],
      },
    };

    return `<!doctype html>
<html lang="zh-CN" data-theme="${theme}" class="${theme}">
<head>
<meta charset="utf-8" />
<title>v2.4 Quick Clear QA</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: ${isDark ? '#12141a' : '#ffffff'}; color: ${isDark ? '#f1f5f9' : '#18181b'}; display: flex; height: 100vh; overflow: hidden; }
  aside.sidebar { width: 210px; border-right: 1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}; background: ${isDark ? '#171a22' : '#f8fafc'}; padding: 14px 10px; font-size: 12.5px; color: ${isDark ? '#94a3b8' : '#64748b'}; }
  main.main { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 54px 80px; max-width: 820px; margin: 0 auto; line-height: 1.9; font-size: 15px; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-a1">Alpha 核心优化</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-a1" data-project-id="proj-a" data-project-name="Alpha">
      <h3>实验复盘</h3>
      <p>核心结论：新客付费率提升至 12.82%，整体 ARPU 跃升至 1.94，留存基线无波动，可直接放量。</p>
    </div>
  </main>
  <script>
    localStorage.clear();
    localStorage.setItem('ag_chat_annotator_fallback_v1', ${JSON.stringify(JSON.stringify(seedDb))});
    ${bundle}
    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 120));
      window.__agChatAnnotator.toggleDrawer(true);
      await new Promise(r => setTimeout(r, 120));

      const noRoleMenuBeforeOpen = document.querySelector('[role="menu"]') === null;
      const clearTrigger = document.querySelector('.ag-ann-clear-menu-btn');
      clearTrigger.click();
      await new Promise(r => setTimeout(r, 60));
      const hasRoleMenuWhileOpen = document.querySelector('[role="menu"]')?.classList?.contains('ag-ann-clear-menu') === true;

      ${
        interactiveRun
          ? `
      const getCnt = (kind) => Number(document.querySelector('.ag-ann-clear-item[data-kind="' + kind + '"] .ag-ann-clear-item-cnt')?.textContent || -1);
      const getScopeText = () => document.querySelector('.ag-ann-clear-menu .ag-ann-menu-sec')?.textContent || '';

      // Verify hit-testing of trigger + both items
      const hitCheck = (el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(top && (top === el || el.contains(top)));
      };
      const triggerHit = hitCheck(clearTrigger);
      const hlItemHit = hitCheck(document.querySelector('.ag-ann-clear-item[data-kind="highlights"]'));
      const cmtItemHit = hitCheck(document.querySelector('.ag-ann-clear-item[data-kind="comments"]'));

      // 1. Conv scope counts + clear highlights + Undo
      const convHl0 = getCnt('highlights');
      const convCmt0 = getCnt('comments');
      const convScopeHeader = getScopeText();
      document.querySelector('.ag-ann-clear-item[data-kind="highlights"]').click();
      await new Promise(r => setTimeout(r, 100));
      const convAfterClearHl = window.__agChatAnnotator.getState().count;
      const undo1 = document.querySelector('.ag-ann-toast-undo');
      const hasUndo1 = Boolean(undo1);
      undo1?.click();
      await new Promise(r => setTimeout(r, 100));
      const convAfterUndoHl = window.__agChatAnnotator.getState().count;

      // 2. Conv scope clear comments + Undo
      clearTrigger.click();
      await new Promise(r => setTimeout(r, 40));
      document.querySelector('.ag-ann-clear-item[data-kind="comments"]').click();
      await new Promise(r => setTimeout(r, 100));
      const convAfterClearCmt = window.__agChatAnnotator.getState().count;
      document.querySelector('.ag-ann-toast-undo')?.click();
      await new Promise(r => setTimeout(r, 100));
      const convAfterUndoCmt = window.__agChatAnnotator.getState().count;

      // 3. Project scope counts + clear highlights + Undo
      const scopeBtns = Array.from(document.querySelectorAll('.ag-ann-scope-btn'));
      scopeBtns[1].click(); // 本项目
      await new Promise(r => setTimeout(r, 140));
      clearTrigger.click();
      await new Promise(r => setTimeout(r, 40));
      const projHl0 = getCnt('highlights');
      const projCmt0 = getCnt('comments');
      const projScopeHeader = getScopeText();
      document.querySelector('.ag-ann-clear-item[data-kind="highlights"]').click();
      await new Promise(r => setTimeout(r, 150));
      const dbAfterProjHl = JSON.parse(localStorage.getItem('ag_chat_annotator_fallback_v1'));
      const projClearedCorrectly =
        dbAfterProjHl['conv-a1'].annotations.length === 1 &&
        dbAfterProjHl['conv-a2'].annotations.length === 1 &&
        dbAfterProjHl['conv-a-arch'].annotations.length === 1 &&
        dbAfterProjHl['conv-b1'].annotations.length === 2;
      document.querySelector('.ag-ann-toast-undo')?.click();
      await new Promise(r => setTimeout(r, 150));
      const dbAfterProjUndo = JSON.parse(localStorage.getItem('ag_chat_annotator_fallback_v1'));
      const projRestoredCorrectly =
        dbAfterProjUndo['conv-a1'].annotations.length === 3 &&
        dbAfterProjUndo['conv-a2'].annotations.length === 2;

      // 4. All scope counts + clear comments + Undo
      scopeBtns[2].click(); // 全部
      await new Promise(r => setTimeout(r, 140));
      clearTrigger.click();
      await new Promise(r => setTimeout(r, 40));
      const allHl0 = getCnt('highlights');
      const allCmt0 = getCnt('comments');
      const allScopeHeader = getScopeText();
      document.querySelector('.ag-ann-clear-item[data-kind="comments"]').click();
      await new Promise(r => setTimeout(r, 150));
      const dbAfterAllCmt = JSON.parse(localStorage.getItem('ag_chat_annotator_fallback_v1'));
      const allClearedCorrectly =
        dbAfterAllCmt['conv-a1'].annotations.length === 2 &&
        dbAfterAllCmt['conv-a2'].annotations.length === 1 &&
        dbAfterAllCmt['conv-b1'].annotations.length === 1 &&
        dbAfterAllCmt['conv-a-arch'].annotations.length === 1;
      document.querySelector('.ag-ann-toast-undo')?.click();
      await new Promise(r => setTimeout(r, 150));
      const dbAfterAllUndo = JSON.parse(localStorage.getItem('ag_chat_annotator_fallback_v1'));
      const allRestoredCorrectly =
        dbAfterAllUndo['conv-a1'].annotations.length === 3 &&
        dbAfterAllUndo['conv-a2'].annotations.length === 2 &&
        dbAfterAllUndo['conv-b1'].annotations.length === 2;

      window.__agChatAnnotator.toggleDrawer(false);
      await new Promise(r => setTimeout(r, 80));
      const noRoleMenuAfterClose = document.querySelector('[role="menu"]') === null;

      document.title = 'V24_CLEAR_OK:' + JSON.stringify({
        errors,
        noRoleMenuBeforeOpen,
        hasRoleMenuWhileOpen,
        noRoleMenuAfterClose,
        triggerHit,
        hlItemHit,
        cmtItemHit,
        convHl0,
        convCmt0,
        convScopeHeader,
        convAfterClearHl,
        hasUndo1,
        convAfterUndoHl,
        convAfterClearCmt,
        convAfterUndoCmt,
        projHl0,
        projCmt0,
        projScopeHeader,
        projClearedCorrectly,
        projRestoredCorrectly,
        allHl0,
        allCmt0,
        allScopeHeader,
        allClearedCorrectly,
        allRestoredCorrectly,
        docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      });
      `
          : `
      document.title = 'V24_SNAP_READY';
      `
      }
    })();
  </script>
</body>
</html>`;
  }

  // Run full E2E interactive assertions
  const e2ePath = path.join(SCRATCH, 'v24-clear-e2e.html');
  fs.writeFileSync(e2ePath, buildFixtureHtml('light', true), 'utf8');
  const dump = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=5500', '--dump-dom', toFileUrl(e2ePath)]);
  const m = dump.stdout.match(/<title>V24_CLEAR_OK:([^<]+)<\/title>/);
  assert.ok(m, 'v2.4 Quick Clear E2E report missing');
  const r = JSON.parse(m[1]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.noRoleMenuBeforeOpen, true, 'hidden clear menu must NOT leave [role="menu"] in DOM (blocks Antigravity sidebar drag-to-split)');
  assert.equal(r.hasRoleMenuWhileOpen, true, 'visible clear menu must expose role="menu" for accessibility');
  assert.equal(r.noRoleMenuAfterClose, true, 'closing drawer must remove [role="menu"] so sidebar drag-to-split stays unblocked');
  assert.equal(r.triggerHit, true);
  assert.equal(r.hlItemHit, true);
  assert.equal(r.cmtItemHit, true);
  assert.equal(r.convHl0, 2);
  assert.equal(r.convCmt0, 1);
  assert.ok(r.convScopeHeader.includes('本会话'));
  assert.equal(r.convAfterClearHl, 1);
  assert.equal(r.hasUndo1, true);
  assert.equal(r.convAfterUndoHl, 3);
  assert.equal(r.convAfterClearCmt, 2);
  assert.equal(r.convAfterUndoCmt, 3);
  assert.equal(r.projHl0, 3);
  assert.equal(r.projCmt0, 2);
  assert.ok(r.projScopeHeader.includes('本项目'));
  assert.equal(r.projClearedCorrectly, true);
  assert.equal(r.projRestoredCorrectly, true);
  assert.equal(r.allHl0, 4);
  assert.equal(r.allCmt0, 3);
  assert.ok(r.allScopeHeader.includes('全部'));
  assert.equal(r.allClearedCorrectly, true);
  assert.equal(r.allRestoredCorrectly, true);
  assert.equal(r.docOverflowX, 0);

  // Capture Light & Dark Retina visual QA screenshots of Drawer with `清空 ▾` menu open!
  for (const theme of ['light', 'dark']) {
    const snapHtml = path.join(SCRATCH, `v24-drawer-clear-${theme}.html`);
    const snapPng = path.join(SCRATCH, `v24-drawer-clear-${theme}.png`);
    fs.writeFileSync(snapHtml, buildFixtureHtml(theme, false), 'utf8');
    await runChrome(['--headless=new', '--no-sandbox', '--force-device-scale-factor=2', '--window-size=1440,900', '--virtual-time-budget=2500', `--screenshot=${snapPng}`, toFileUrl(snapHtml)]);
    assert.ok(fs.existsSync(snapPng));
  }
});
