// CDP injector & RPC bridge for Chat Annotator (isolated from obsidian-prism, fail-closed main-frame guard).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdpSession, listEligiblePages, readCdpPort } from './cdp-client.mjs';
import { createAnnotationStore } from './store.mjs';
import { createDesktopPinManager } from './desktop-pin.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const RPC_BINDING_NAME = '__agChatAnnotatorRpc';
export const MAX_RPC_PAYLOAD_BYTES = 256 * 1024;
export const MAX_MUTATIONS_PER_SEC = 60;
export const MAX_CONTEXT_FRAMES = 64;
export const CLIENT_VERSION = '2.2.0';
const CLIENT_DIR = path.join(__dirname, 'client');
const CLIENT_FILES = ['styles.css', 'anchor-engine.js', 'annotator-client.js'];
const MUTATING_ACTIONS = new Set([
  'saveSettings',
  'create',
  'update',
  'applyStyleAll',
  'delete',
  'restore',
  'clearResolved',
  'archiveConversation',
  'deleteConversation',
  'purgeDeletedConversations',
  'pinToDesktop',
  'addComment',
  'updateComment',
  'deleteComment',
]);

let cachedBundleSig = '';
let cachedBundleCode = '';

export function computeClientMtimeSignature() {
  try {
    return CLIENT_FILES.map((f) => {
      const st = fs.statSync(path.join(CLIENT_DIR, f));
      return `${f}:${Math.trunc(st.mtimeMs)}:${st.size}`;
    }).join('|');
  } catch {
    return CLIENT_VERSION;
  }
}

export function buildClientBundle(bundleSig = computeClientMtimeSignature()) {
  if (cachedBundleCode && cachedBundleSig === bundleSig) {
    return cachedBundleCode;
  }
  const css = fs.readFileSync(path.join(CLIENT_DIR, 'styles.css'), 'utf8');
  const anchorCode = fs.readFileSync(path.join(CLIENT_DIR, 'anchor-engine.js'), 'utf8');
  const clientCode = fs.readFileSync(path.join(CLIENT_DIR, 'annotator-client.js'), 'utf8');
  const payload = JSON.stringify({
    css,
    bindingName: RPC_BINDING_NAME,
    version: CLIENT_VERSION,
    bundleSig,
  });
  const built = `(function(){
  try {
    if (window.__agChatAnnotator && typeof window.__agChatAnnotator.destroy === 'function') {
      window.__agChatAnnotator.destroy();
    }
  } catch (e) {}
  window.__agChatAnnotatorBoot = ${payload};
${anchorCode}
${clientCode}
})();`;
  cachedBundleSig = bundleSig;
  cachedBundleCode = built;
  return built;
}

export const TEARDOWN_EXPRESSION = `(() => {
  try { window.__agChatAnnotator?.destroy?.(); } catch {}
  try { delete window.__agChatAnnotator; } catch {}
  try { delete window.__agChatAnnotatorAnchor; } catch {}
  try { delete window.__agChatAnnotatorBoot; } catch {}
  return true;
})()`;

export function createInjector({
  dataDir = null,
  updater = null,
  hostConversations = null,
  desktopPin = null,
  maxMutationsPerSec = MAX_MUTATIONS_PER_SEC,
  log = console.error,
} = {}) {
  const store = createAnnotationStore({ dataDir });
  const pinManager = desktopPin || createDesktopPinManager({ log });
  const attached = new Map(); // targetId -> entry
  let pollTimer = null;
  let stopped = false;
  let scanning = false;

  function consumeMutationQuota(entry) {
    const now = Date.now();
    if (!entry.mutWindowStart || now - entry.mutWindowStart >= 1000) {
      entry.mutWindowStart = now;
      entry.mutCount = 1;
      return true;
    }
    if (entry.mutCount >= maxMutationsPerSec) return false;
    entry.mutCount += 1;
    return true;
  }

  function isTrustedMainFrameContext(entry, executionContextId) {
    if (!entry || !entry.mainFrameId || typeof executionContextId !== 'number') return false;
    const meta = entry.contextFrames.get(executionContextId);
    if (!meta) return false;
    return meta.frameId === entry.mainFrameId && meta.isDefault === true && meta.docGen === entry.docGen;
  }

  function resolveMainContextId(entry) {
    if (!entry || !entry.mainFrameId) return null;
    let chosen = null;
    for (const [cid, meta] of entry.contextFrames.entries()) {
      if (meta && meta.frameId === entry.mainFrameId && meta.isDefault === true && meta.docGen === entry.docGen) {
        chosen = cid;
      }
    }
    return chosen;
  }

  async function replyRpc(entry, contextId, reqId, ok, dataOrError) {
    if (!entry || entry.session.closed) return;
    const resp = ok ? { id: reqId, ok: true, data: dataOrError } : { id: reqId, ok: false, error: String(dataOrError) };
    const expr = `(() => { try { window.__agChatAnnotator?._onRpcResponse?.(${JSON.stringify(resp)}); } catch {} })();void 0`;
    await entry.session.evaluate(expr, { contextId, returnByValue: false }).catch(() => {});
  }

  async function broadcastState(conversationId, state, excludeTargetId = null) {
    const expr = `(() => { try { window.__agChatAnnotator?._onExternalState?.(${JSON.stringify(conversationId)}, ${JSON.stringify(state)}); } catch {} })();void 0`;
    for (const [tid, other] of attached.entries()) {
      if (tid === excludeTargetId || other.session.closed) continue;
      const cid = resolveMainContextId(other);
      if (typeof cid !== 'number') continue;
      await other.session.evaluate(expr, { contextId: cid, returnByValue: false }).catch(() => {});
    }
  }

  async function handleRpcCall(entry, { name, payload, executionContextId }) {
    if (name !== RPC_BINDING_NAME) return;
    if (!isTrustedMainFrameContext(entry, executionContextId)) return;
    if (typeof payload !== 'string' || Buffer.byteLength(payload, 'utf8') > MAX_RPC_PAYLOAD_BYTES) return;

    let req;
    try {
      req = JSON.parse(payload);
    } catch {
      return;
    }
    if (!req || typeof req !== 'object' || typeof req.id !== 'string' || typeof req.action !== 'string') return;
    const params = req.params && typeof req.params === 'object' ? req.params : {};

    if (MUTATING_ACTIONS.has(req.action) && !consumeMutationQuota(entry)) {
      await replyRpc(entry, executionContextId, req.id, false, 'rate_limited');
      return;
    }

    try {
      let data;
      let mutatedConvId = null;
      let mutatedState = null;

      switch (req.action) {
        case 'getSettings':
          data = store.getSettings();
          break;
        case 'saveSettings':
          data = store.saveSettings(params);
          break;
        case 'getUpdateStatus':
          data = updater ? updater.getCachedStatus() : { currentVersion: CLIENT_VERSION, status: 'unpublished', updateAvailable: false };
          break;
        case 'checkUpdate':
          data = updater ? await updater.checkForUpdate({ force: Boolean(params.force) }) : { ok: true, status: 'unpublished', currentVersion: CLIENT_VERSION, updateAvailable: false };
          break;
        case 'applyUpdate':
          data = updater ? await updater.applyUpdate() : { ok: false, error: 'updater_unavailable' };
          break;
        case 'list':
          data = store.listAnnotations(params.conversationId, params.filters || {});
          break;
        case 'syncMeta':
          data = store.syncConversationMeta(params);
          break;
        case 'listProjects':
          data = store.listProjects();
          break;
        case 'query':
          data = store.queryAnnotations(params);
          break;
        case 'create': {
          const res = store.createAnnotation(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'update': {
          const res = store.updateAnnotation(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'applyStyleAll': {
          const res = store.applyStyleToAll(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'delete': {
          const res = store.deleteAnnotation(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'restore': {
          const res = store.restoreAnnotations(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'clearResolved': {
          const res = store.clearResolved(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'archiveConversation': {
          let nextHostStatus;
          if (!params.archived && hostConversations?.isConfigured?.()) {
            const cur = store.loadConversation(params.conversationId);
            if (cur.hostStatus === 'archived') {
              const r = await hostConversations.unarchiveConversation(params.conversationId);
              if (r?.ok) nextHostStatus = 'active';
            }
          }
          const res = store.setConversationArchived({
            conversationId: params.conversationId,
            archived: Boolean(params.archived),
            ...(nextHostStatus ? { hostStatus: nextHostStatus } : {}),
          });
          data = res;
          if (res.state) {
            mutatedConvId = res.state.conversationId;
            mutatedState = res.state;
          }
          break;
        }
        case 'deleteConversation': {
          const res = store.deleteConversation(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'purgeDeletedConversations': {
          data = store.purgeDeletedHostConversations();
          break;
        }
        case 'syncHostStatuses': {
          data = hostConversations
            ? await hostConversations.syncIntoStore(store, { force: Boolean(params.force) })
            : { ok: false, skipped: true, reason: 'unconfigured', updatedCount: 0 };
          break;
        }
        case 'pinToDesktop': {
          const clip = params.clip && typeof params.clip === 'object' ? params.clip : null;
          let pngBase64 = '';
          if (clip && Number(clip.width) >= 20 && Number(clip.height) >= 20) {
            const scale = Math.max(2, Math.min(2.5, Number(params.dpr) || 2));
            try {
              const shot = await entry.session.send(
                'Page.captureScreenshot',
                {
                  format: 'png',
                  clip: {
                    x: Math.max(0, Number(clip.x) || 0),
                    y: Math.max(0, Number(clip.y) || 0),
                    width: Math.min(680, Math.max(20, Number(clip.width) || 320)),
                    height: Math.min(460, Math.max(20, Number(clip.height) || 120)),
                    scale,
                  },
                },
                5000
              );
              if (typeof shot?.data === 'string') pngBase64 = shot.data;
            } catch (shotErr) {
              log(`[chat-annotator] pin screenshot fallback to text mode: ${shotErr?.message || shotErr}`);
            }
          }
          data = pinManager.pin({
            width: clip?.width || params.width || 400,
            height: clip?.height || params.height || 140,
            focusRects: params.focusRects || [],
            pngBase64,
            text: params.text || '',
            comment: params.comment || '',
            color: params.color || 'amber',
            theme: params.theme || 'light',
            lang: params.lang || 'zh',
            conversationTitle: params.conversationTitle || '',
            screenX: params.screenX,
            screenY: params.screenY,
          });
          break;
        }
        case 'addComment': {
          const res = store.addComment(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'updateComment': {
          const res = store.updateComment(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'deleteComment': {
          const res = store.deleteComment(params);
          data = res;
          mutatedConvId = res.state.conversationId;
          mutatedState = res.state;
          break;
        }
        case 'listConversations':
          data = { conversations: store.listConversations({ limit: params.limit || 50 }) };
          break;
        case 'search':
          data = { hits: store.searchAnnotations(params) };
          break;
        case 'exportMarkdown':
          data = {
            markdown: store.exportMarkdown(params.conversationId, {
              onlyUnresolved: Boolean(params.onlyUnresolved),
              onlyWithComments: Boolean(params.onlyWithComments),
              kind: params.kind || 'all',
              forAgent: Boolean(params.forAgent),
              groupBy: params.groupBy === 'color' ? 'color' : 'chronological',
            }),
          };
          break;
        case 'exportScopedMarkdown':
          data = {
            markdown: store.exportScopedMarkdown(params),
          };
          break;
        default:
          throw new Error(`Unsupported action: ${req.action}`);
      }

      await replyRpc(entry, executionContextId, req.id, true, data);
      if (mutatedConvId && mutatedState) {
        await broadcastState(mutatedConvId, mutatedState, entry.targetId);
      }
    } catch (err) {
      await replyRpc(entry, executionContextId, req.id, false, err?.message || String(err));
    }
  }

  async function injectIntoEntry(entry, bundleSig = computeClientMtimeSignature()) {
    if (!entry || entry.session.closed) return;
    const contextId = resolveMainContextId(entry);
    const bundle = buildClientBundle(bundleSig);
    await entry.session.evaluate(bundle, {
      ...(typeof contextId === 'number' ? { contextId } : {}),
      returnByValue: false,
      timeoutMs: 8000,
    });
    entry.injectedDocGen = entry.docGen;
    entry.bundleSig = bundleSig;
  }

  async function attachTarget(target) {
    if (attached.has(target.id)) return;
    let session;
    try {
      session = await CdpSession.connect(target.webSocketDebuggerUrl, 3000);
    } catch {
      return;
    }

    const entry = {
      targetId: target.id,
      url: target.url,
      session,
      mainFrameId: null,
      docGen: 1,
      injectedDocGen: 0,
      contextFrames: new Map(),
      reinjectTimer: null,
    };
    attached.set(target.id, entry);

    session.onClose = () => {
      if (entry.reinjectTimer) clearTimeout(entry.reinjectTimer);
      attached.delete(target.id);
    };

    session.on('Runtime.executionContextCreated', (params) => {
      const ctx = params?.context;
      if (!ctx || typeof ctx.id !== 'number') return;
      const aux = ctx.auxData || {};
      entry.contextFrames.set(ctx.id, {
        frameId: aux.frameId || null,
        isDefault: aux.isDefault === true,
        docGen: entry.docGen,
      });
      if (entry.contextFrames.size > MAX_CONTEXT_FRAMES) {
        for (const [oldId, meta] of entry.contextFrames.entries()) {
          if (meta.docGen !== entry.docGen || entry.contextFrames.size > MAX_CONTEXT_FRAMES) {
            entry.contextFrames.delete(oldId);
            if (entry.contextFrames.size <= MAX_CONTEXT_FRAMES) break;
          }
        }
      }
    });

    session.on('Runtime.executionContextDestroyed', (params) => {
      if (typeof params?.executionContextId === 'number') {
        entry.contextFrames.delete(params.executionContextId);
      }
    });

    session.on('Runtime.executionContextsCleared', () => {
      entry.contextFrames.clear();
      entry.docGen += 1;
    });

    session.on('Page.frameNavigated', (params) => {
      const frame = params?.frame;
      if (frame && !frame.parentId && frame.id) {
        entry.mainFrameId = frame.id;
        if (entry.reinjectTimer) clearTimeout(entry.reinjectTimer);
        entry.reinjectTimer = setTimeout(() => {
          injectIntoEntry(entry).catch((err) => {
            log(`[chat-annotator] reinject after navigation failed: ${err?.message || err}`);
          });
        }, 650);
        entry.reinjectTimer.unref?.();
      }
    });

    session.on('Runtime.bindingCalled', (params) => {
      handleRpcCall(entry, params).catch(() => {});
    });

    try {
      await session.send('Page.enable');
      await session.send('Runtime.enable');
      const tree = await session.send('Page.getFrameTree');
      if (tree?.frameTree?.frame?.id) {
        entry.mainFrameId = tree.frameTree.frame.id;
      }
      await session.send('Runtime.addBinding', { name: RPC_BINDING_NAME });
      // Verify this page actually hosts Antigravity chat shell before injecting.
      const isHost = await session.evaluate(
        `Boolean(document.querySelector('.agy-shell,[data-testid="conversation-view"],[data-testid="agent-input-box"],[data-testid="sidebar-split"],[data-testid="home-greeting"]'))`
      );
      if (!isHost) {
        session.close();
        attached.delete(target.id);
        return;
      }
      await injectIntoEntry(entry);
      log(`[chat-annotator] attached and injected into target ${target.id}`);
    } catch (err) {
      log(`[chat-annotator] attach error (${target.id}): ${err?.message || err}`);
      session.close();
      attached.delete(target.id);
    }
  }

  async function ensureEntryHealthy(entry, latestSig) {
    if (!entry || entry.session.closed) return;
    if (entry.bundleSig !== latestSig) {
      await injectIntoEntry(entry, latestSig);
      log(`[chat-annotator] hot-reloaded client bundle into target ${entry.targetId}`);
      return;
    }
    const ctxId = resolveMainContextId(entry);
    const alive = await entry.session
      .evaluate(`Boolean(window.__agChatAnnotator && document.getElementById('ag-chat-annotator-portal'))`, {
        ...(typeof ctxId === 'number' ? { contextId: ctxId } : {}),
        timeoutMs: 2000,
      })
      .catch(() => false);
    if (!alive) {
      await entry.session.send('Runtime.addBinding', { name: RPC_BINDING_NAME }).catch(() => {});
      await injectIntoEntry(entry, latestSig);
      log(`[chat-annotator] self-healed client runtime on target ${entry.targetId}`);
    }
  }

  async function scanOnce() {
    if (stopped || scanning) return;
    scanning = true;
    try {
      const port = readCdpPort();
      if (!port) return;
      const pages = await listEligiblePages(port);
      const liveIds = new Set(pages.map((p) => p.id));
      const latestSig = computeClientMtimeSignature();
      for (const [tid, entry] of attached.entries()) {
        if (!liveIds.has(tid) || entry.session.closed) {
          entry.session.close();
          attached.delete(tid);
        } else {
          await ensureEntryHealthy(entry, latestSig).catch(() => {});
        }
      }
      for (const page of pages) {
        if (!attached.has(page.id)) {
          await attachTarget(page);
        }
      }
    } catch {
      // CDP port might be transiently restarting; retry on next poll.
    } finally {
      scanning = false;
    }
  }

  function start(intervalMs = 3500) {
    stopped = false;
    scanOnce();
    pollTimer = setInterval(() => {
      scanOnce();
    }, intervalMs);
    pollTimer.unref?.();
  }

  async function stop() {
    stopped = true;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    const entries = Array.from(attached.values());
    attached.clear();
    await Promise.all(
      entries.map(async (entry) => {
        if (entry.reinjectTimer) clearTimeout(entry.reinjectTimer);
        if (!entry.session.closed) {
          await entry.session.evaluate(TEARDOWN_EXPRESSION, { timeoutMs: 1500 }).catch(() => {});
          await entry.session.send('Runtime.removeBinding', { name: RPC_BINDING_NAME }, 1000).catch(() => {});
          entry.session.close();
        }
      })
    );
  }

  return { store, start, stop, scanOnce, attached };
}
