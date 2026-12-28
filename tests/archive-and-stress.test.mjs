import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import '../src/client/anchor-engine.js';
import { createAnnotationStore, STORE_LIMITS } from '../src/store.mjs';
import { createHostConversationClient } from '../src/host-conversations.mjs';
import { createInjector, buildClientBundle } from '../src/injector.mjs';
import { createMcpHandler } from '../src/mcp-server.mjs';
import { findChromeExecutable, toFileUrl } from './helpers/chrome.mjs';

const Anchor = globalThis.__agChatAnnotatorAnchor;
const CHROME = findChromeExecutable();
const SCRATCH = process.env.CHAT_ANNOTATOR_SCREENSHOT_DIR || path.join(os.tmpdir(), 'chat-annotator-qa');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runChrome(args) {
  return new Promise((resolve, reject) => {
    execFile(CHROME, args, { maxBuffer: 12 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${err.message}\n${stderr}`));
      else resolve({ stdout, stderr });
    });
  });
}

test('conversation lifecycle: fail-safe host sync (active/archived/deleted/network-error), local archive/restore, whole-conv delete + undo restore, and purge deleted', async () => {
  const dir = mkTmp('chat-ann-arch-');
  try {
    const store = createAnnotationStore({ dataDir: dir });

    store.createAnnotation({
      conversationId: 'conv-active',
      conversationTitle: 'Old Active Title',
      projectId: 'p1',
      projectName: 'DemoApp',
      color: 'amber',
      anchor: { exact: 'Active highlight text' },
      comment: 'Active comment',
    });
    store.createAnnotation({
      conversationId: 'conv-host-arch',
      conversationTitle: 'Archived On Host',
      projectId: 'p1',
      projectName: 'DemoApp',
      color: 'sage',
      anchor: { exact: 'Host archived highlight' },
      comment: 'Host archived comment',
    });
    store.createAnnotation({
      conversationId: 'conv-host-del',
      conversationTitle: 'Deleted On Host',
      projectId: 'p1',
      projectName: 'DemoApp',
      color: 'coral',
      anchor: { exact: 'Host deleted highlight' },
      comment: 'Keep note even if chat deleted',
    });
    store.createAnnotation({
      conversationId: 'conv-net-err',
      conversationTitle: 'Transient Network Fail',
      projectId: 'p1',
      projectName: 'DemoApp',
      color: 'cobalt',
      anchor: { exact: 'Must not become deleted on 500 error' },
    });

    // 1. Fail-safe host ConversationService sync
    const mockFetch = async (_url, opts) => {
      const body = JSON.parse(opts.body || '{}');
      const cid = body.conversationId;
      if (cid === 'conv-active') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ conversation: { id: cid, annotations: { title: 'Renamed Active Title', archived: false } } }),
        };
      }
      if (cid === 'conv-host-arch') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ conversation: { id: cid, annotations: { title: 'Archived On Host', archived: true } } }),
        };
      }
      if (cid === 'conv-host-del') {
        return {
          ok: false,
          status: 404,
          json: async () => ({ code: 'not_found', message: 'conversation not found' }),
        };
      }
      return { ok: false, status: 500, json: async () => ({ code: 'internal' }) };
    };

    const hostClient = createHostConversationClient({
      address: 'localhost:54719',
      csrfToken: 'test-token',
      fetchImpl: mockFetch,
    });
    const syncRes = await hostClient.syncIntoStore(store, { force: true });
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.updatedCount, 3, 'should update active title, archived status, and deleted status only');

    const tree = store.listProjects();
    assert.equal(tree.totals.archivedConvCount, 2, 'host-archived + host-deleted both count as archived');
    assert.equal(tree.totals.deletedHostConvCount, 1);

    const activeConv = store.loadConversation('conv-active');
    assert.equal(activeConv.conversationTitle, 'Renamed Active Title');
    assert.equal(activeConv.hostStatus, 'active');

    const netErrConv = store.loadConversation('conv-net-err');
    assert.equal(netErrConv.hostStatus, 'active', 'HTTP 500 must NEVER falsely mark conversation as deleted');

    // 2. Local manual archive & restore covers both highlights and comments
    const archRes = store.setConversationArchived({ conversationId: 'conv-active', archived: true });
    assert.equal(archRes.archived, true);
    assert.equal(archRes.convArchived, true);
    assert.equal(store.queryAnnotations({ archived: 'active' }).count, 1, 'only conv-net-err remains active');
    assert.equal(store.queryAnnotations({ archived: 'archived' }).count, 3);

    const unarchRes = store.setConversationArchived({ conversationId: 'conv-active', archived: false });
    assert.equal(unarchRes.convArchived, false);

    // 3. Whole-conversation delete reclaims disk files & undo restore brings back highlights + comments + metadata
    const delRes = store.deleteConversation({ conversationId: 'conv-active' });
    assert.equal(delRes.deletedCount, 1);
    assert.equal(fs.existsSync(path.join(dir, 'conversations', 'conv-active.json')), false, 'empty conv file must be reclaimed');
    store.restoreAnnotations({
      conversationId: 'conv-active',
      conversationTitle: delRes.meta.conversationTitle,
      projectId: delRes.meta.projectId,
      projectName: delRes.meta.projectName,
      annotations: delRes.deleted,
    });
    const restoredConv = store.listAnnotations('conv-active');
    assert.equal(restoredConv.total, 1);
    assert.equal(restoredConv.annotations[0].comments[0].body, 'Active comment');

    // 4. Purge deleted-on-host conversations leaves active & host-archived strictly intact
    const purgeRes = store.purgeDeletedHostConversations();
    assert.equal(purgeRes.purgedConversations, 1);
    assert.equal(purgeRes.purgedAnnotations, 1);
    assert.equal(fs.existsSync(path.join(dir, 'conversations', 'conv-host-del.json')), false);
    assert.equal(store.listAnnotations('conv-host-arch').total, 1, 'host-archived notes must remain intact');

    // 5. MCP App mutate parity for archiveConversation & deleteConversation
    const mcp = createMcpHandler({ dataDir: dir });
    const mArch = mcp.handleMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'annotator_app_mutate', arguments: { action: 'archiveConversation', conversationId: 'conv-net-err', archived: true } },
    });
    assert.equal(mArch.result.structuredContent.archived, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('extreme stress & bounds: 10k annotation flood cap, 10MB giant string clipping, global conv/total caps, corrupted/ pruning, O(N) anchor-engine 500KB benchmark & zero memory leak', () => {
  const dir = mkTmp('chat-ann-stress-');
  try {
    // 1. Single-conversation flood (simulating 10,000 highlight spam -> hard-capped at 500, zero crash)
    const store = createAnnotationStore({ dataDir: dir });
    const t0 = performance.now();
    let created = 0;
    let rejected = 0;
    for (let i = 0; i < 10_000; i++) {
      try {
        store.createAnnotation({
          conversationId: 'conv-flood',
          color: 'amber',
          anchor: { exact: `Highlight span #${i} in stress test` },
        });
        created += 1;
      } catch {
        rejected += 1;
      }
    }
    const floodMs = performance.now() - t0;
    assert.equal(created, STORE_LIMITS.MAX_ANNOTATIONS_PER_CONV, 'must cap single conversation cleanly at 500');
    assert.equal(rejected, 9500, 'must reject all 9,500 excess annotations instantaneously');
    const floodFileBytes = fs.statSync(path.join(dir, 'conversations', 'conv-flood.json')).size;
    assert.ok(floodFileBytes < 350 * 1024, `500-annotation file must stay compact (<350KB, got ${floodFileBytes}B)`);
    // Windows NTFS + Defender real-time scan adds ~30-70ms per fsync+rename (1,000+ file ops across 500 conv + index writes)
    const maxFloodMs = process.platform === 'win32' ? 90_000 : 15_000;
    assert.ok(floodMs < maxFloodMs, `500 atomic writes must stay responsive (got ${Math.round(floodMs)}ms, limit ${maxFloodMs}ms)`);

    // 2. Giant 10,000,000-character (10 MB) quote & comment abuse -> clipped safely to 4,000 chars
    const tenMegs = 'X'.repeat(10_000_000);
    const tClip = performance.now();
    const bigRes = store.createAnnotation({
      conversationId: 'conv-giant',
      color: 'coral',
      anchor: { exact: tenMegs, prefix: 'P'.repeat(50_000), suffix: 'S'.repeat(50_000) },
      comment: tenMegs,
    });
    assert.equal(bigRes.annotation.anchor.exact.length, STORE_LIMITS.MAX_EXACT_LEN);
    assert.equal(bigRes.annotation.anchor.prefix.length, STORE_LIMITS.MAX_CONTEXT_LEN);
    assert.equal(bigRes.annotation.comments[0].body.length, STORE_LIMITS.MAX_COMMENT_LEN);
    const giantSize = fs.statSync(path.join(dir, 'conversations', 'conv-giant.json')).size;
    assert.ok(giantSize < 16 * 1024, `10MB abuse payload must clip to <16KB on disk (got ${giantSize}B)`);
    assert.ok(performance.now() - tClip < (process.platform === 'win32' ? 5000 : 1000));

    // 3. Global conversation & total annotation hard limits + compact index > 100 convs
    const boundedDir = mkTmp('chat-ann-bounded-');
    try {
      const bStore = createAnnotationStore({ dataDir: boundedDir, maxConversations: 15, maxTotalAnnotations: 20 });
      for (let c = 0; c < 15; c++) {
        bStore.createAnnotation({ conversationId: `c-${c}`, anchor: { exact: `item-${c}` } });
      }
      assert.throws(
        () => bStore.createAnnotation({ conversationId: 'c-overflow', anchor: { exact: 'blocked' } }),
        /Conversation limit/
      );
      // Add 5 more into existing c-0 (total 20 -> hits global cap)
      for (let k = 0; k < 5; k++) {
        bStore.createAnnotation({ conversationId: 'c-0', anchor: { exact: `extra-${k}` } });
      }
      assert.throws(
        () => bStore.createAnnotation({ conversationId: 'c-0', anchor: { exact: 'total-overflow' } }),
        /Global annotation limit/
      );
      // Backup snapshot captures ALL conversations without silently dropping
      const snap = bStore.createBackupSnapshot();
      assert.equal(snap.conversations.length, 15);
    } finally {
      fs.rmSync(boundedDir, { recursive: true, force: true });
    }

    // 4. corrupted/ directory auto-pruning stays <= MAX_CORRUPT_FILES (30) even after 45 corrupt events
    const corrDir = mkTmp('chat-ann-corrupt-cap-');
    try {
      const cStore = createAnnotationStore({ dataDir: corrDir });
      for (let i = 0; i < 45; i++) {
        fs.mkdirSync(path.join(corrDir, 'conversations'), { recursive: true });
        fs.writeFileSync(path.join(corrDir, 'conversations', `bad-${i}.json`), '{BROKEN', 'utf8');
        cStore.loadConversation(`bad-${i}`);
      }
      const quarantined = fs.readdirSync(path.join(corrDir, 'corrupted'));
      assert.ok(
        quarantined.length <= STORE_LIMITS.MAX_CORRUPT_FILES,
        `corrupted/ must auto-prune to <= ${STORE_LIMITS.MAX_CORRUPT_FILES} files (got ${quarantined.length})`
      );
    } finally {
      fs.rmSync(corrDir, { recursive: true, force: true });
    }

    // 5. Anchor engine O(N) performance on 500,000-char DOM with 500 unanchored highlights (lazy _normCache!)
    const bigChunk = 'alpha beta gamma delta epsilon zeta eta theta iota kappa '.repeat(8800); // ~501KB
    const fakeRoot = {
      nodeType: 1,
      childNodes: [{ nodeType: 3, nodeValue: bigChunk }],
    };
    const tAnch0 = performance.now();
    const idx = Anchor.buildTextIndex(fakeRoot);
    assert.ok(idx.fullText.length > 490_000);
    for (let i = 0; i < 500; i++) {
      // Force fallback whitespace-normalized search miss 500 times!
      const res = Anchor.resolveAnchorToSpan({ exact: `nonexistent_marker_${i}   with  spaces` }, idx);
      assert.equal(res, null);
    }
    const anchorMs = performance.now() - tAnch0;
    const maxAnchorMs = process.env.CI ? 900 : 450;
    assert.ok(anchorMs < maxAnchorMs, `500 normalized fallback scans on 500KB doc must stay fast (<${maxAnchorMs}ms, got ${Math.round(anchorMs)}ms)`);

    // 6. Pathological 2,000,000-char DOM safely clamped at 1,500,000 chars + short common string capped at 64 candidates
    const hugeRoot = { nodeType: 1, childNodes: [{ nodeType: 3, nodeValue: 'ab '.repeat(700_000) }] }; // 2.1M chars
    const hugeIdx = Anchor.buildTextIndex(hugeRoot);
    assert.equal(hugeIdx.fullText.length, 1_500_000, 'buildTextIndex must clamp at 1.5M chars to protect browser RAM');
    const tShort = performance.now();
    const hit = Anchor.resolveAnchorToSpan({ exact: 'ab', prefix: 'ab ', suffix: ' ab', textOffset: 300 }, hugeIdx);
    assert.ok(hit && hit.start >= 0);
    assert.ok(performance.now() - tShort < 100, 'short common string search must cap candidates and finish in <100ms');

    // 7. Create/delete churn cycle reclaims all disk files cleanly with zero leak
    for (let i = 0; i < 50; i++) {
      const r = store.createAnnotation({ conversationId: 'conv-churn', anchor: { exact: `ephemeral-${i}` }, comment: 'tmp' });
      store.deleteAnnotation({ conversationId: 'conv-churn', annotationId: r.annotation.id });
    }
    assert.equal(fs.existsSync(path.join(dir, 'conversations', 'conv-churn.json')), false, 'reclaimed after delete');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Chromium E2E: collapsible Archived drawer fold (host-archived + host-deleted + manual archive), whole-conv delete/undo, purge deleted, LRU cache cap, and clean destroy()', async () => {
  if (!CHROME) return;
  fs.mkdirSync(SCRATCH, { recursive: true });
  const bundle = buildClientBundle();
  const htmlPath = path.join(SCRATCH, 'v21-archive-e2e.html');
  const pngDrawer = path.join(SCRATCH, 'v21-archive-drawer-light.png');
  const pngHub = path.join(SCRATCH, 'v21-archive-hub-dark.png');

  function makePage(theme, mode) {
    const isDark = theme === 'dark';
    return `<!doctype html>
<html lang="zh-CN" data-theme="${theme}" class="${theme}">
<head>
<meta charset="utf-8" />
<title>v2.1 Archive E2E</title>
<style>
  * { box-sizing: border-box; animation: none !important; transition: none !important; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: ${isDark ? '#0e0e11' : '#ffffff'}; color: ${isDark ? '#f1f5f9' : '#18181b'}; display: flex; height: 100vh; overflow: hidden; }
  aside.sidebar { width: 220px; border-right: 1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}; background: ${isDark ? '#09090b' : '#f8fafc'}; padding: 14px 10px; }
  main.main { flex: 1; display: flex; flex-direction: column; min-width: 0; position: relative; }
  [data-testid="conversation-view"] { flex: 1; padding: 48px 88px 150px; max-width: 900px; margin: 0 auto; line-height: 1.8; font-size: 15px; }
</style>
</head>
<body>
  <aside class="sidebar">
    <div data-testid="conversation-row-sidebar" data-selected="true" data-cascade-id="conv-cur">当前活跃会话</div>
  </aside>
  <main class="main agy-shell">
    <div data-testid="conversation-view" data-cascade-id="conv-cur" data-project-id="proj-demo" data-project-name="DemoApp">
      <h3>当前活跃会话</h3>
      <p id="p-cur">这是当前活跃会话里的一条核心结论，用来验证整会话归档与还原闭环。</p>
    </div>
  </main>
  <script>
    localStorage.clear();
    const now = new Date().toISOString();
    localStorage.setItem('ag_chat_annotator_fallback_v1', JSON.stringify({
      'conv-cur': {
        conversationId: 'conv-cur', conversationTitle: '当前活跃会话', projectId: 'proj-demo', projectName: 'DemoApp', archived: false, hostStatus: 'active', updatedAt: now,
        annotations: [
          { id: 'a1', color: 'amber', anchor: { exact: '这是当前活跃会话里的一条核心结论' }, comments: [{ id: 'c1', body: '确认本周上线', author: 'user', createdAt: now }], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
      'conv-other-active': {
        conversationId: 'conv-other-active', conversationTitle: '支付链路压测复盘', projectId: 'proj-demo', projectName: 'DemoApp', archived: false, hostStatus: 'active', updatedAt: now,
        annotations: [
          { id: 'a2', color: 'cobalt', anchor: { exact: '连接池上限调整至 128 后 P99 降至 42ms' }, comments: [{ id: 'c2', body: '同步更新生产配置', author: 'user', createdAt: now }], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
      'conv-host-arch': {
        conversationId: 'conv-host-arch', conversationTitle: '上月旧需求评审', projectId: 'proj-demo', projectName: 'DemoApp', archived: false, hostStatus: 'archived', updatedAt: now,
        annotations: [
          { id: 'a3', color: 'sage', anchor: { exact: '已归档会话中的高亮摘录仍可随时查阅与引用' }, comments: [{ id: 'c3', body: '归档评论一并收拢', author: 'user', createdAt: now }], resolved: true, createdAt: now, updatedAt: now },
        ],
      },
      'conv-host-del': {
        conversationId: 'conv-host-del', conversationTitle: '已删除临时调试会话', projectId: 'proj-demo', projectName: 'DemoApp', archived: false, hostStatus: 'deleted', updatedAt: now,
        annotations: [
          { id: 'a4', color: 'coral', anchor: { exact: '原会话虽已删除，但这条排障笔记依然保留在已归档抽屉' }, comments: [], resolved: false, createdAt: now, updatedAt: now },
        ],
      },
    }));

    ${bundle}

    (async function run() {
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      await new Promise(r => setTimeout(r, 80));

      if ('${mode}' === 'drawer') {
        window.__agChatAnnotator.toggleDrawer(true);
        await new Promise(r => setTimeout(r, 60));
        // Switch to "全部" scope -> active groups on top, archived + deleted tucked inside collapsed .ag-ann-archive-fold!
        document.querySelectorAll('.ag-ann-scope-btn')[2].click();
        await new Promise(r => setTimeout(r, 100));

        const activeGroupsBefore = document.querySelectorAll('.ag-ann-drawer-body > .ag-ann-group-head').length;
        const foldInitiallyCollapsed = document.querySelector('.ag-ann-archive-fold')?.getAttribute('data-open') === '0';
        const foldTitleText = document.querySelector('.ag-ann-archive-head')?.textContent?.trim() || '';

        // Expand the collapsible Archived drawer fold!
        document.querySelector('.ag-ann-archive-head')?.click();
        await new Promise(r => setTimeout(r, 80));
        const foldOpened = document.querySelector('.ag-ann-archive-fold')?.getAttribute('data-open') === '1';
        const archivedGroupsInside = document.querySelectorAll('.ag-ann-archive-body .ag-ann-group-head').length;
        const hasDeletedPill = Boolean(document.querySelector('.ag-ann-status-pill[data-status="deleted"]'));
        const hasArchivedPill = Boolean(document.querySelector('.ag-ann-status-pill[data-status="archived"]'));
        const hasPurgeBtn = Boolean(document.querySelector('.ag-ann-purge-btn'));
        // Deleted-host card must NOT show dead "跳去原会话" button!
        const deletedCards = Array.from(document.querySelectorAll('.ag-ann-archive-body .ag-ann-card')).filter(c => c.textContent.includes('原会话虽已删除'));
        const deadJumpHiddenOnDeleted = deletedCards.length === 1 && !deletedCards[0].querySelector('button[title*="跳去原会话"]');

        // Manually archive "支付链路压测复盘" -> moves into Archived fold, then Undo restores it!
        const otherActiveHead = Array.from(document.querySelectorAll('.ag-ann-drawer-body > .ag-ann-group-head')).find(h => h.textContent.includes('支付链路'));
        otherActiveHead?.querySelector('button[title*="归档"]')?.click();
        await new Promise(r => setTimeout(r, 90));
        const activeAfterManualArch = document.querySelectorAll('.ag-ann-drawer-body > .ag-ann-group-head').length;
        const archivedAfterManualArch = document.querySelectorAll('.ag-ann-archive-body .ag-ann-group-head').length;
        // Undo restores it cleanly!
        document.querySelector('.ag-ann-toast-undo')?.click();
        await new Promise(r => setTimeout(r, 90));
        const activeAfterUndoArch = document.querySelectorAll('.ag-ann-drawer-body > .ag-ann-group-head').length;

        // Verify LRU cache caps convAnnotationsById <= 32 across 45 simulated conversation switches!
        const cv = document.querySelector('[data-testid="conversation-view"]');
        for (let i = 0; i < 45; i++) {
          cv.setAttribute('data-cascade-id', 'conv-lru-' + i);
          await window.__agChatAnnotator.syncConversation(false);
        }
        cv.setAttribute('data-cascade-id', 'conv-cur');
        await window.__agChatAnnotator.syncConversation(false);
        const cachedAfter45Switches = window.__agChatAnnotator.getState().cachedConvCount;

        // Leave Drawer in "全部" scope with Archived fold expanded for crisp visual QA screenshot!
        document.querySelectorAll('.ag-ann-scope-btn')[2].click();
        await new Promise(r => setTimeout(r, 90));

        document.title = 'V21_DRAWER_OK:' + JSON.stringify({
          errors,
          activeGroupsBefore,
          foldInitiallyCollapsed,
          foldTitleText,
          foldOpened,
          archivedGroupsInside,
          hasDeletedPill,
          hasArchivedPill,
          hasPurgeBtn,
          deadJumpHiddenOnDeleted,
          activeAfterManualArch,
          archivedAfterManualArch,
          activeAfterUndoArch,
          cachedAfter45Switches,
          docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
        });
      } else {
        // Wide Hub dark mode screenshot with Archived nav + fold expanded
        await window.__agChatAnnotator.openWideHub('all');
        await new Promise(r => setTimeout(r, 120));
        document.querySelector('.ag-ann-nav-arch-toggle')?.click();
        await new Promise(r => setTimeout(r, 80));
        document.querySelector('.ag-ann-hub .ag-ann-archive-head')?.click();
        await new Promise(r => setTimeout(r, 80));
        const hubHasArchToggle = Boolean(document.querySelector('.ag-ann-nav-arch-toggle'));
        const hubFoldOpen = document.querySelector('.ag-ann-hub .ag-ann-archive-fold')?.getAttribute('data-open') === '1';
        document.title = 'V21_HUB_OK:' + JSON.stringify({
          errors,
          hubHasArchToggle,
          hubFoldOpen,
          docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
        });
      }
    })();
  </script>
</body>
</html>`;
  }

  fs.writeFileSync(htmlPath, makePage('light', 'drawer'), 'utf8');
  const d1 = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=5500', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=5500', `--screenshot=${pngDrawer}`, toFileUrl(htmlPath)]);
  const m1 = d1.stdout.match(/<title>V21_DRAWER_OK:([^<]+)<\/title>/);
  assert.ok(m1, 'v2.1 Drawer archive report missing');
  const r1 = JSON.parse(m1[1]);
  assert.deepEqual(r1.errors, []);
  assert.equal(r1.activeGroupsBefore, 2);
  assert.equal(r1.foldInitiallyCollapsed, true, 'Archived drawer fold must default to collapsed');
  assert.ok(r1.foldTitleText.includes('已归档') && r1.foldTitleText.includes('2'));
  assert.equal(r1.foldOpened, true);
  assert.equal(r1.archivedGroupsInside, 2);
  assert.equal(r1.hasDeletedPill, true);
  assert.equal(r1.hasArchivedPill, true);
  assert.equal(r1.hasPurgeBtn, true);
  assert.equal(r1.deadJumpHiddenOnDeleted, true, 'deleted host chat must hide dead Jump-to-Source button');
  assert.equal(r1.activeAfterManualArch, 1);
  assert.equal(r1.archivedAfterManualArch, 3);
  assert.equal(r1.activeAfterUndoArch, 2, 'Undo toast must restore manually archived conversation');
  assert.ok(r1.cachedAfter45Switches <= 32, `LRU cache must stay <= 32 after 45 switches (got ${r1.cachedAfter45Switches})`);
  assert.equal(r1.docOverflowX, 0);

  fs.writeFileSync(htmlPath, makePage('dark', 'hub'), 'utf8');
  const d2 = await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4000', '--dump-dom', toFileUrl(htmlPath)]);
  await runChrome(['--headless=new', '--no-sandbox', '--window-size=1440,900', '--virtual-time-budget=4000', `--screenshot=${pngHub}`, toFileUrl(htmlPath)]);
  const m2 = d2.stdout.match(/<title>V21_HUB_OK:([^<]+)<\/title>/);
  assert.ok(m2, 'v2.1 Hub archive report missing');
  const r2 = JSON.parse(m2[1]);
  assert.deepEqual(r2.errors, []);
  assert.equal(r2.hubHasArchToggle, true);
  assert.equal(r2.hubFoldOpen, true);
  assert.equal(r2.docOverflowX, 0);
});
