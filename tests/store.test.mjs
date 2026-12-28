import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAnnotationStore } from '../src/store.mjs';

function mkTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'chat-annotator-store-'));
}

test('store CRUD, comment lifecycle, search, and markdown export', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const cid = 'conv-ab-test-001';

    const created = store.createAnnotation({
      conversationId: cid,
      conversationTitle: 'L1/L5 实验复盘',
      color: 'amber',
      anchor: {
        exact: '新客/冷启走 L1，有热聊历史的老客走 L5',
        prefix: '确认一遍即可定案）：',
        suffix: '，不再让两套打分同时叠在同一个人身上。',
        textOffset: 312,
      },
      comment: '明天满 48h 数据后再复核一次',
    });

    assert.ok(created.annotation.id.startsWith('ann_'));
    assert.equal(created.annotation.color, 'amber');
    assert.equal(created.annotation.comments.length, 1);
    assert.equal(created.annotation.resolved, false);

    // Add second comment & edit it
    const added = store.addComment({
      conversationId: cid,
      annotationId: created.annotation.id,
      body: '同步给产品评审',
    });
    assert.equal(added.annotation.comments.length, 2);

    const edited = store.updateComment({
      conversationId: cid,
      annotationId: created.annotation.id,
      commentId: added.comment.id,
      body: '已同步给产品评审并确认排期',
    });
    assert.equal(edited.comment.body, '已同步给产品评审并确认排期');

    // Update color & resolved status
    const updated = store.updateAnnotation({
      conversationId: cid,
      annotationId: created.annotation.id,
      color: 'sage',
      resolved: true,
    });
    assert.equal(updated.annotation.color, 'sage');
    assert.equal(updated.annotation.resolved, true);

    // Search across conversations
    const hits = store.searchAnnotations({ query: '产品评审' });
    assert.equal(hits.length, 1);
    assert.equal(hits[0].conversationId, cid);
    assert.equal(hits[0].conversationTitle, 'L1/L5 实验复盘');

    // Markdown exports (Obsidian & forAgent)
    const obsMd = store.exportMarkdown(cid, { forAgent: false });
    assert.match(obsMd, /# L1\/L5 实验复盘 — 对话标注笔记/);
    assert.match(obsMd, /> 新客\/冷启走 L1/);
    assert.match(obsMd, /已同步给产品评审并确认排期/);

    const agentMd = store.exportMarkdown(cid, { forAgent: true });
    assert.match(agentMd, /\[确认\]/);
    assert.match(agentMd, /新客\/冷启走 L1/);

    // Delete comment & annotation cleans up index and file
    store.deleteComment({
      conversationId: cid,
      annotationId: created.annotation.id,
      commentId: added.comment.id,
    });
    assert.equal(store.listAnnotations(cid).annotations[0].comments.length, 1);

    store.deleteAnnotation({ conversationId: cid, annotationId: created.annotation.id });
    assert.equal(store.listAnnotations(cid).total, 0);
    assert.equal(store.listConversations().length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store sanitizes unsafe conversationId against path traversal', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const res = store.createAnnotation({
      conversationId: '../../etc/passwd',
      color: 'coral',
      anchor: { exact: 'safe quote' },
    });
    assert.equal(res.state.annotations.length, 1);
    const files = fs.readdirSync(path.join(dir, 'conversations'));
    assert.equal(files.length, 1);
    assert.ok(!files[0].includes('..'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store supports restoreAnnotations (undo), clearResolved, code-block formatting, and groupBy color', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const cid = 'conv-v14-undo';
    const a1 = store.createAnnotation({
      conversationId: cid,
      conversationTitle: 'Go 服务排查',
      color: 'coral',
      anchor: { exact: 'ctx, cancel := context.WithTimeout(bg, 3*time.Second)', contextType: 'code', codeLang: 'go' },
      comment: '超时应放到配置里',
    });
    const a2 = store.createAnnotation({
      conversationId: cid,
      color: 'sage',
      anchor: { exact: '连接池上限调整到 64 已验证无抖动' },
    });
    store.updateAnnotation({ conversationId: cid, annotationId: a2.annotation.id, resolved: true });

    // Grouped markdown preserves fenced go code block
    const groupedMd = store.exportMarkdown(cid, { groupBy: 'color' });
    assert.match(groupedMd, /## 确认（1）/);
    assert.match(groupedMd, /## 问题（1）/);
    assert.match(groupedMd, /```go\nctx, cancel := context\.WithTimeout/);

    // Clear resolved & restore via Undo
    const cleared = store.clearResolved({ conversationId: cid });
    assert.equal(cleared.clearedCount, 1);
    assert.equal(store.listAnnotations(cid).total, 1);

    const restored = store.restoreAnnotations({ conversationId: cid, annotations: cleared.deleted });
    assert.equal(restored.restored.length, 1);
    assert.equal(store.listAnnotations(cid).total, 2);

    // Single delete + restore preserves comment thread
    const del = store.deleteAnnotation({ conversationId: cid, annotationId: a1.annotation.id });
    assert.equal(del.deleted.comments.length, 1);
    store.restoreAnnotations({ conversationId: cid, annotations: [del.deleted] });
    const after = store.listAnnotations(cid);
    assert.equal(after.total, 2);
    const back = after.annotations.find((x) => x.id === a1.annotation.id);
    assert.equal(back.comments[0].body, '超时应放到配置里');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store groups projects and conversations, filters kind=highlights/comments, and exports scoped markdown', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    store.createAnnotation({
      conversationId: 'c-demo-1',
      conversationTitle: 'AB 实验复盘',
      projectId: 'proj-demo',
      projectName: 'DemoApp',
      color: 'amber',
      anchor: { exact: '新客走 L1，老客走 L5' },
      comment: '48h 后定案',
    });
    store.createAnnotation({
      conversationId: 'c-demo-1',
      projectId: 'proj-demo',
      projectName: 'DemoApp',
      color: 'sage',
      anchor: { exact: '单开 L1 付费率 12.82%' },
    });
    store.createAnnotation({
      conversationId: 'c-other-1',
      conversationTitle: '独立脚本重构',
      projectId: 'proj-tools',
      projectName: 'Tools',
      color: 'cobalt',
      anchor: { exact: '增加幂等重试锁' },
    });

    const tree = store.listProjects();
    assert.equal(tree.projects.length, 2);
    assert.equal(tree.totals.annotationCount, 3);
    assert.equal(tree.totals.commentCount, 1);

    const demoOnly = store.queryAnnotations({ projectId: 'proj-demo' });
    assert.equal(demoOnly.count, 2);

    const highlightsOnly = store.queryAnnotations({ projectId: 'proj-demo', kind: 'highlights' });
    assert.equal(highlightsOnly.count, 1);
    assert.equal(highlightsOnly.hits[0].anchor.exact, '单开 L1 付费率 12.82%');

    const commentsOnly = store.queryAnnotations({ projectId: 'proj-demo', kind: 'comments' });
    assert.equal(commentsOnly.count, 1);
    assert.equal(commentsOnly.hits[0].comments[0].body, '48h 后定案');

    const projMd = store.exportScopedMarkdown({ projectId: 'proj-demo' });
    assert.match(projMd, /# DemoApp — 项目标注汇总/);
    assert.match(projMd, /AB 实验复盘/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store persists brush style per annotation and supports applyStyleToAll batch switching', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const cid = 'conv-v16-brushes';
    const a1 = store.createAnnotation({
      conversationId: cid,
      color: 'amber',
      style: 'watercolor',
      anchor: { exact: '第一段水彩笔记' },
    });
    const a2 = store.createAnnotation({
      conversationId: cid,
      color: 'sage',
      style: 'underline',
      anchor: { exact: '第二段下划线笔记' },
    });
    assert.equal(a1.annotation.style, 'watercolor');
    assert.equal(a2.annotation.style, 'underline');

    // Individual switch
    const upd = store.updateAnnotation({ conversationId: cid, annotationId: a2.annotation.id, style: 'wavy' });
    assert.equal(upd.annotation.style, 'wavy');

    // Batch apply to all in conversation
    const batch = store.applyStyleToAll({ conversationId: cid, style: 'marker' });
    assert.equal(batch.updatedCount, 2);
    assert.equal(batch.style, 'marker');
    const listed = store.listAnnotations(cid);
    assert.ok(listed.annotations.every((a) => a.style === 'marker'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store persists fabDock edge/ratio safely and rejects invalid edges (e.g. bottom)', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    assert.deepEqual(store.getSettings().fabDock, { edge: 'right', ratio: 0 });

    const s1 = store.saveSettings({ fabDock: { edge: 'left', ratio: 0.42 } });
    assert.deepEqual(s1.fabDock, { edge: 'left', ratio: 0.42 });

    const s2 = store.saveSettings({ fabDock: { edge: 'top', ratio: 1.8 } });
    assert.deepEqual(s2.fabDock, { edge: 'top', ratio: 1 });

    // Invalid edge 'bottom' must NOT overwrite valid persisted dock
    const s3 = store.saveSettings({ fabDock: { edge: 'bottom', ratio: 0.5 } });
    assert.deepEqual(s3.fabDock, { edge: 'top', ratio: 1 });

    // Reopen fresh store to confirm disk persistence
    const store2 = createAnnotationStore({ dataDir: dir });
    assert.deepEqual(store2.getSettings().fabDock, { edge: 'top', ratio: 1 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store supports all 8 semantic colors across CRUD, settings, filtering, markdown export, and fallback coercion', () => {
  const dir = mkTempDir();
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const cid = 'conv-v27-colors';
    const colors = ['amber', 'sage', 'cobalt', 'coral', 'violet', 'orange', 'lime', 'slate'];
    for (const c of colors) {
      const created = store.createAnnotation({
        conversationId: cid,
        conversationTitle: '8 色调色板验收',
        color: c,
        anchor: { exact: `示例文本-${c}` },
      });
      assert.equal(created.annotation.color, c);
      const saved = store.saveSettings({ defaultColor: c });
      assert.equal(saved.defaultColor, c);
      const filtered = store.queryAnnotations({ conversationId: cid, color: c });
      assert.equal(filtered.count, 1);
      assert.equal(filtered.hits[0].color, c);
    }

    const fallback = store.createAnnotation({
      conversationId: cid,
      color: 'neon-unknown',
      anchor: { exact: '未知颜色兜底' },
    });
    assert.equal(fallback.annotation.color, 'amber');

    const groupedMd = store.exportMarkdown(cid, { groupBy: 'color' });
    assert.match(groupedMd, /## 灵感（1）/);
    assert.match(groupedMd, /## 待办（1）/);
    assert.match(groupedMd, /## 思路（1）/);
    assert.match(groupedMd, /## 备注（1）/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
