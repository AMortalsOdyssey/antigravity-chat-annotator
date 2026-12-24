import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAnnotationStore } from '../src/store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.resolve(__dirname, '../src/mcp-server.mjs');

function runMcpRequests(dataDir, requests) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER_PATH], {
      env: { ...process.env, CHAT_ANNOTATOR_DATA_DIR: dataDir },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const responses = [];
    let buf = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) responses.push(JSON.parse(line));
      }
    });
    child.stderr.on('data', (d) => {
      stderr += String(d);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`MCP server exited ${code}: ${stderr}`));
      else resolve(responses);
    });

    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
    child.stdin.end();
  });
}

test('MCP stdio server supports initialize, tools/list, and annotation tools end-to-end', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-annotator-mcp-'));
  try {
    const store = createAnnotationStore({ dataDir: dir });
    const created = store.createAnnotation({
      conversationId: 'conv-mcp-1',
      conversationTitle: '插件评估会话',
      color: 'cobalt',
      anchor: { exact: '采用 CSS.highlights 零 DOM 侵入方案' },
      comment: '确认 React 19 下不会闪屏',
    });

    const resps = await runMcpRequests(dir, [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'annotator_list_annotations', arguments: { conversation_id: 'conv-mcp-1' } },
      },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'annotator_add_comment',
          arguments: {
            conversation_id: 'conv-mcp-1',
            annotation_id: created.annotation.id,
            body: '已通过单元测试与 Chromium 实测确认零 DOM 修改',
          },
        },
      },
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'annotator_resolve_annotation',
          arguments: { conversation_id: 'conv-mcp-1', annotation_id: created.annotation.id, resolved: true },
        },
      },
      {
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'annotator_export_markdown', arguments: { conversation_id: 'conv-mcp-1' } },
      },
    ]);

    assert.equal(resps.length, 6); // notification produces no response
    assert.equal(resps[0].result.serverInfo.name, 'chat-annotator');
    assert.ok(resps[0].result.capabilities.resources, 'MCP server must advertise resources capability for MCP App');
    assert.equal(resps[1].result.tools.length, 8);

    const hubTool = resps[1].result.tools.find((t) => t.name === 'annotator_open_hub');
    assert.ok(hubTool?._meta?.ui?.resourceUri === 'ui://chat-annotator/hub.html');
    const entryTypes = (hubTool._meta['com.google.antigravity/ui']?.entrypoints || []).map((e) => e.type);
    assert.deepEqual(entryTypes.sort(), ['aux_pane', 'global']);

    const appOnlyTool = resps[1].result.tools.find((t) => t.name === 'annotator_app_query');
    assert.deepEqual(appOnlyTool?._meta?.ui?.visibility, ['app']);

    // Verify resources/list, resources/read, and annotator_open_hub({})
    const hubResps = await runMcpRequests(dir, [
      { jsonrpc: '2.0', id: 10, method: 'resources/list' },
      { jsonrpc: '2.0', id: 11, method: 'resources/read', params: { uri: 'ui://chat-annotator/hub.html' } },
      { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'annotator_open_hub', arguments: {} } },
    ]);
    assert.equal(hubResps[0].result.resources[0].mimeType, 'text/html;profile=mcp-app');
    const htmlContent = hubResps[1].result.contents[0].text;
    assert.ok(htmlContent.includes('<!doctype html>') && htmlContent.length > 100000 && htmlContent.length < 10 * 1024 * 1024);
    assert.equal(hubResps[2].result.structuredContent.totals.annotationCount, 1);

    const listed = JSON.parse(resps[2].result.content[0].text);
    assert.equal(listed.annotations.length, 1);

    const added = JSON.parse(resps[3].result.content[0].text);
    assert.equal(added.ok, true);
    assert.equal(added.comment.author, 'agent');

    const resolved = JSON.parse(resps[4].result.content[0].text);
    assert.equal(resolved.annotation.resolved, true);

    const md = resps[5].result.content[0].text;
    assert.match(md, /已解决/);
    assert.match(md, /已通过单元测试/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
