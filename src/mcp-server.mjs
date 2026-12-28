#!/usr/bin/env node
// Zero-dependency stdio MCP Server + Official MCP App host for Chat Annotator (JSON-RPC 2.0).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAnnotationStore, VALID_COLORS } from './store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_INFO = {
  name: 'chat-annotator',
  version: '2.7.0',
};
const MAX_MCP_LINE_BYTES = 512 * 1024;

const PROTOCOL_VERSION = '2024-11-05';
export const HUB_RESOURCE_URI = 'ui://chat-annotator/hub.html';
export const HUB_RESOURCE_MIME = 'text/html;profile=mcp-app';
const HUB_HTML_PATH = path.join(__dirname, 'mcp-app', 'hub.html');

export const RESOURCES = [
  {
    uri: HUB_RESOURCE_URI,
    name: 'Annotations Hub',
    description: 'Interactive overview hub to browse, filter by project or conversation, manage, and export all chat highlights and comments.',
    mimeType: HUB_RESOURCE_MIME,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
];

export const TOOLS = [
  {
    name: 'annotator_open_hub',
    title: 'Annotations',
    description:
      'Open the Chat Annotator overview hub to browse, filter by project or conversation, manage, and export all highlights and inline comments.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'Optional initial project ID filter.' },
        conversation_id: { type: 'string', description: 'Optional initial conversation ID filter.' },
      },
    },
    _meta: {
      ui: { resourceUri: HUB_RESOURCE_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'global', title: 'Annotations' },
          { type: 'aux_pane', title: 'Annotations' },
        ],
      },
    },
  },
  {
    name: 'annotator_list_annotations',
    description:
      'List chat highlights and inline comments saved by Chat Annotator. Omit conversation_id to list projects and recently annotated conversations.',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: {
          type: 'string',
          description: 'Optional conversation UUID. Defaults to current conversation if available.',
        },
        project_id: {
          type: 'string',
          description: 'Optional project ID filter when listing across conversations.',
        },
        kind: {
          type: 'string',
          enum: ['all', 'comments', 'highlights'],
          description: 'Filter by type: all, comments (with comments), or highlights (highlight only).',
        },
        color: {
          type: 'string',
          enum: [...VALID_COLORS],
          description:
            'Filter by highlight color: amber (重点), sage (确认), cobalt (待查), coral (问题), violet (灵感), orange (待办), lime (思路), slate (备注).',
        },
        only_with_comments: {
          type: 'boolean',
          description: 'If true, only return annotations that have comments.',
        },
        only_unresolved: {
          type: 'boolean',
          description: 'If true, only return unresolved annotations.',
        },
      },
    },
  },
  {
    name: 'annotator_search_annotations',
    description: 'Search highlighted quotes and inline comments across all annotated projects and conversations.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword to match against highlighted text or comments.' },
        project_id: { type: 'string' },
        conversation_id: { type: 'string' },
        kind: { type: 'string', enum: ['all', 'comments', 'highlights'] },
        color: { type: 'string', enum: [...VALID_COLORS] },
        only_unresolved: { type: 'boolean' },
        limit: { type: 'integer', minimum: 1, maximum: 200 },
      },
    },
  },
  {
    name: 'annotator_add_comment',
    description: 'Append an agent reply/note to an existing chat highlight annotation.',
    inputSchema: {
      type: 'object',
      required: ['conversation_id', 'annotation_id', 'body'],
      properties: {
        conversation_id: { type: 'string' },
        annotation_id: { type: 'string' },
        body: { type: 'string', description: 'Comment text to append.' },
      },
    },
  },
  {
    name: 'annotator_resolve_annotation',
    description: 'Mark an annotation as resolved or reopen it as unresolved.',
    inputSchema: {
      type: 'object',
      required: ['conversation_id', 'annotation_id'],
      properties: {
        conversation_id: { type: 'string' },
        annotation_id: { type: 'string' },
        resolved: { type: 'boolean', description: 'Defaults to true.' },
      },
    },
  },
  {
    name: 'annotator_export_markdown',
    description: 'Export a conversation or project’s highlights and inline comments as clean Obsidian-ready Markdown.',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string' },
        project_id: { type: 'string' },
        kind: { type: 'string', enum: ['all', 'comments', 'highlights'] },
        only_unresolved: { type: 'boolean' },
        only_with_comments: { type: 'boolean' },
        group_by: {
          type: 'string',
          enum: ['chronological', 'color'],
          description: 'Group exported notes chronologically (default) or by color category.',
        },
      },
    },
  },
  // App-only tools (hidden from model; callable only by the Annotations Hub MCP App UI)
  {
    name: 'annotator_app_query',
    description: 'Internal app-only tool to query projects, conversations, and filtered annotations for the Hub UI.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        conversationId: { type: 'string' },
        kind: { type: 'string', enum: ['all', 'comments', 'highlights'] },
        color: { type: 'string' },
        query: { type: 'string' },
        onlyUnresolved: { type: 'boolean' },
        limit: { type: 'integer' },
      },
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'annotator_app_mutate',
    description: 'Internal app-only tool to resolve, comment on, delete, restore, or export annotations from the Hub UI.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'toggleResolved',
            'addComment',
            'delete',
            'restore',
            'archiveConversation',
            'deleteConversation',
            'purgeDeletedConversations',
            'exportMarkdown',
          ],
        },
        conversationId: { type: 'string' },
        annotationId: { type: 'string' },
        resolved: { type: 'boolean' },
        archived: { type: 'boolean' },
        hostStatus: { type: 'string' },
        body: { type: 'string' },
        annotations: { type: 'array', items: { type: 'object' } },
        projectId: { type: 'string' },
        projectName: { type: 'string' },
        conversationTitle: { type: 'string' },
        kind: { type: 'string' },
        color: { type: 'string' },
        query: { type: 'string' },
        onlyUnresolved: { type: 'boolean' },
      },
    },
    _meta: { ui: { visibility: ['app'] } },
  },
];

export function createMcpHandler({ dataDir = null, hubHtmlPath = HUB_HTML_PATH } = {}) {
  const store = createAnnotationStore({ dataDir });

  function buildHubSnapshot(a = {}) {
    const tree = store.listProjects();
    const projectId = String(a.projectId || a.project_id || '').trim();
    const conversationId = String(a.conversationId || a.conversation_id || '').trim();
    const res = store.queryAnnotations({
      projectId,
      conversationId,
      kind: a.kind || 'all',
      color: a.color || '',
      query: a.query || '',
      onlyUnresolved: Boolean(a.onlyUnresolved),
      limit: a.limit || 300,
    });
    return {
      projects: tree.projects,
      totals: tree.totals,
      count: res.count,
      hits: res.hits,
      activeFilters: { projectId, conversationId },
    };
  }

  function handleToolCall(name, args = {}) {
    const a = args && typeof args === 'object' ? args : {};
    switch (name) {
      case 'annotator_open_hub': {
        const snapshot = buildHubSnapshot(a);
        const t = snapshot.totals;
        const summary = `Chat Annotator Hub ready: ${t.annotationCount} highlights (${t.commentCount} comments, ${t.unresolvedCount} open) across ${snapshot.projects.length} projects & ${t.conversationCount} chats. / 总览已就绪：共 ${t.annotationCount} 条标记（${t.commentCount} 条评论，${t.unresolvedCount} 条未完成），覆盖 ${snapshot.projects.length} 个项目、${t.conversationCount} 个会话。`;
        return {
          content: [{ type: 'text', text: summary }],
          structuredContent: snapshot,
        };
      }
      case 'annotator_app_query': {
        const snapshot = buildHubSnapshot(a);
        return {
          content: [{ type: 'text', text: JSON.stringify({ count: snapshot.count }) }],
          structuredContent: snapshot,
        };
      }
      case 'annotator_app_mutate': {
        const act = String(a.action || '');
        let out;
        if (act === 'toggleResolved') {
          const res = store.updateAnnotation({
            conversationId: a.conversationId,
            annotationId: a.annotationId,
            resolved: Boolean(a.resolved),
          });
          out = { ok: true, annotation: res.annotation };
        } else if (act === 'addComment') {
          const res = store.addComment({
            conversationId: a.conversationId,
            annotationId: a.annotationId,
            body: a.body,
            author: 'user',
          });
          out = { ok: true, comment: res.comment, annotation: res.annotation };
        } else if (act === 'delete') {
          const res = store.deleteAnnotation({
            conversationId: a.conversationId,
            annotationId: a.annotationId,
          });
          out = { ok: true, deleted: res.deleted };
        } else if (act === 'restore') {
          const res = store.restoreAnnotations({
            conversationId: a.conversationId,
            conversationTitle: a.conversationTitle || '',
            projectId: a.projectId || '',
            projectName: a.projectName || '',
            archived: typeof a.archived === 'boolean' ? a.archived : undefined,
            hostStatus: a.hostStatus,
            annotations: a.annotations || [],
          });
          out = { ok: true, restoredCount: res.restored.length };
        } else if (act === 'archiveConversation') {
          const res = store.setConversationArchived({
            conversationId: a.conversationId,
            archived: Boolean(a.archived),
          });
          out = { ok: true, archived: res.archived, hostStatus: res.hostStatus };
        } else if (act === 'deleteConversation') {
          const res = store.deleteConversation({ conversationId: a.conversationId });
          out = { ok: true, deletedCount: res.deletedCount, deleted: res.deleted, meta: res.meta };
        } else if (act === 'purgeDeletedConversations') {
          const res = store.purgeDeletedHostConversations();
          out = { ok: true, ...res };
        } else if (act === 'exportMarkdown') {
          const md = store.exportScopedMarkdown({
            projectId: a.projectId || '',
            conversationId: a.conversationId || '',
            kind: a.kind || 'all',
            color: a.color || '',
            query: a.query || '',
            onlyUnresolved: Boolean(a.onlyUnresolved),
          });
          out = { ok: true, markdown: md };
        } else {
          throw new Error(`Unsupported app mutation action: ${act}`);
        }
        return {
          content: [{ type: 'text', text: JSON.stringify(out) }],
          structuredContent: out,
        };
      }
      case 'annotator_list_annotations': {
        const pid = String(a.project_id || '').trim();
        const cid = String(a.conversation_id || process.env.ANTIGRAVITY_CONVERSATION_ID || '').trim();
        if (pid && !a.conversation_id) {
          const res = store.queryAnnotations({
            projectId: pid,
            kind: a.kind || (a.only_with_comments ? 'comments' : 'all'),
            color: a.color || '',
            onlyUnresolved: Boolean(a.only_unresolved),
          });
          return { content: [{ type: 'text', text: JSON.stringify({ mode: 'project_annotations', projectId: pid, ...res }, null, 2) }] };
        }
        if (!cid) {
          const tree = store.listProjects();
          return {
            content: [{ type: 'text', text: JSON.stringify({ mode: 'projects_index', ...tree }, null, 2) }],
          };
        }
        const result = store.listAnnotations(cid, {
          color: a.color,
          kind: a.kind || 'all',
          onlyWithComments: Boolean(a.only_with_comments),
          onlyUnresolved: Boolean(a.only_unresolved),
        });
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }
      case 'annotator_search_annotations': {
        const hits = store.searchAnnotations({
          query: a.query || '',
          projectId: a.project_id || '',
          conversationId: a.conversation_id || '',
          kind: a.kind || 'all',
          color: a.color || '',
          onlyUnresolved: Boolean(a.only_unresolved),
          limit: a.limit || 50,
        });
        return {
          content: [{ type: 'text', text: JSON.stringify({ count: hits.length, hits }, null, 2) }],
        };
      }
      case 'annotator_add_comment': {
        const res = store.addComment({
          conversationId: a.conversation_id,
          annotationId: a.annotation_id,
          body: a.body,
          author: 'agent',
        });
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ ok: true, comment: res.comment, annotationId: res.annotation.id }, null, 2),
            },
          ],
        };
      }
      case 'annotator_resolve_annotation': {
        const res = store.updateAnnotation({
          conversationId: a.conversation_id,
          annotationId: a.annotation_id,
          resolved: a.resolved !== undefined ? Boolean(a.resolved) : true,
        });
        return {
          content: [{ type: 'text', text: JSON.stringify({ ok: true, annotation: res.annotation }, null, 2) }],
        };
      }
      case 'annotator_export_markdown': {
        let md = '';
        if (a.conversation_id) {
          md = store.exportMarkdown(a.conversation_id, {
            onlyUnresolved: Boolean(a.only_unresolved),
            onlyWithComments: Boolean(a.only_with_comments),
            kind: a.kind || 'all',
            forAgent: false,
            groupBy: a.group_by === 'color' ? 'color' : 'chronological',
          });
        } else {
          md = store.exportScopedMarkdown({
            projectId: a.project_id || '',
            kind: a.kind || (a.only_with_comments ? 'comments' : 'all'),
            onlyUnresolved: Boolean(a.only_unresolved),
          });
        }
        return {
          content: [{ type: 'text', text: md || '(No matching annotations for the current filter / 当前筛选下没有符合条件的标注)' }],
        };
      }
      default:
        throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32601 });
    }
  }

  function handleReadResource(uri) {
    if (uri !== HUB_RESOURCE_URI) {
      throw Object.assign(new Error(`Resource not found: ${uri}`), { code: -32002 });
    }
    const html = fs.readFileSync(hubHtmlPath, 'utf8');
    return {
      contents: [
        {
          uri: HUB_RESOURCE_URI,
          mimeType: HUB_RESOURCE_MIME,
          text: html,
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    };
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const { id, method, params } = msg;
    if (id === undefined || id === null) return null;

    try {
      switch (method) {
        case 'initialize':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
              capabilities: { tools: {}, resources: {} },
              serverInfo: SERVER_INFO,
            },
          };
        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };
        case 'tools/list':
          return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
        case 'tools/call':
          return { jsonrpc: '2.0', id, result: handleToolCall(params?.name, params?.arguments) };
        case 'resources/list':
          return { jsonrpc: '2.0', id, result: { resources: RESOURCES } };
        case 'resources/read':
          return { jsonrpc: '2.0', id, result: handleReadResource(params?.uri) };
        default:
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${method}` },
          };
      }
    } catch (err) {
      if (method === 'tools/call' && err?.code !== -32601) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: String(err?.message || err) }],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: typeof err?.code === 'number' ? err.code : -32000,
          message: String(err?.message || err),
        },
      };
    }
  }

  return { store, handleMessage };
}

function runStdioServer() {
  const { handleMessage } = createMcpHandler();
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (Buffer.byteLength(line, 'utf8') > MAX_MCP_LINE_BYTES) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request exceeds maximum size limit' } })}\n`
      );
      return;
    }
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`
      );
      return;
    }
    const resp = handleMessage(parsed);
    if (resp) process.stdout.write(`${JSON.stringify(resp)}\n`);
  });
}

const isDirectCli = (() => {
  try {
    if (!process.argv[1]) return false;
    return import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();

if (isDirectCli) {
  runStdioServer();
}
