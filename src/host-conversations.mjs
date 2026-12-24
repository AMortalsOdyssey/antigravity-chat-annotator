// Fail-safe Antigravity ConversationService sync client (zero external dependencies).
// Detects host-archived and host-deleted conversations + updated titles via official Connect HTTP+JSON API.
// Never marks a conversation deleted on network/auth/timeout errors (only on explicit 404 / not_found).

const SYNC_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 2500;
const MAX_CONCURRENCY = 4;

function normalizeAddress(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s.replace(/\/+$/, '');
  return `http://${s}`;
}

export function createHostConversationClient({
  address = process.env.ANTIGRAVITY_LS_ADDRESS || '',
  csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN || '',
  fetchImpl = globalThis.fetch,
  log = () => {},
} = {}) {
  let lastSyncTs = 0;
  let inFlight = null;

  function isConfigured() {
    return Boolean(normalizeAddress(address) && csrfToken && typeof fetchImpl === 'function');
  }

  async function callService(method, body) {
    const base = normalizeAddress(address);
    if (!base || !csrfToken || typeof fetchImpl !== 'function') {
      return { ok: false, status: 0, code: 'unconfigured', data: null };
    }
    const url = `${base}/product.v1.ConversationService/${method}`;
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': csrfToken,
        },
        body: JSON.stringify(body || {}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.ok) return { ok: true, status: res.status, code: 'ok', data };
      const errCode = String(data?.code || '').toLowerCase();
      return { ok: false, status: res.status, code: errCode || `http_${res.status}`, data };
    } catch (err) {
      return { ok: false, status: 0, code: 'network_error', error: err?.message || String(err), data: null };
    }
  }

  async function inspectConversation(conversationId) {
    const cid = String(conversationId || '').trim();
    if (!cid) return null;
    const res = await callService('GetConversation', { conversationId: cid });
    if (res.ok && res.data) {
      const conv = res.data.conversation || res.data;
      const archived = Boolean(conv?.annotations?.archived);
      const title = String(conv?.annotations?.title || conv?.state?.summary || '').trim();
      return {
        hostStatus: archived ? 'archived' : 'active',
        ...(title ? { conversationTitle: title } : {}),
      };
    }
    // Fail-safe: ONLY classify as deleted on explicit Connect not_found / HTTP 404!
    if (res.status === 404 || res.code === 'not_found') {
      return { hostStatus: 'deleted' };
    }
    return null;
  }

  async function unarchiveConversation(conversationId) {
    const cid = String(conversationId || '').trim();
    if (!cid || !isConfigured()) return { ok: false, reason: 'unconfigured' };
    const res = await callService('UpdateConversation', {
      conversationId: cid,
      annotations: { archived: false },
    });
    return { ok: res.ok, code: res.code };
  }

  async function archiveConversation(conversationId) {
    const cid = String(conversationId || '').trim();
    if (!cid || !isConfigured()) return { ok: false, reason: 'unconfigured' };
    const res = await callService('UpdateConversation', {
      conversationId: cid,
      annotations: { archived: true },
    });
    return { ok: res.ok, code: res.code };
  }

  async function syncIntoStore(store, { force = false, maxConvs = 250 } = {}) {
    if (!store || !isConfigured()) {
      return { ok: false, skipped: true, reason: 'unconfigured', updatedCount: 0 };
    }
    const now = Date.now();
    if (!force && now - lastSyncTs < SYNC_TTL_MS) {
      return { ok: true, skipped: true, reason: 'ttl', updatedCount: 0 };
    }
    if (inFlight) return inFlight;

    inFlight = (async () => {
      try {
        const convs = store.listConversations({ limit: maxConvs });
        if (convs.length === 0) {
          lastSyncTs = Date.now();
          return { ok: true, checked: 0, updatedCount: 0 };
        }
        const statusMap = {};
        let idx = 0;
        const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, convs.length) }, async () => {
          while (idx < convs.length) {
            const cur = convs[idx++];
            const info = await inspectConversation(cur.conversationId);
            if (info) statusMap[cur.conversationId] = info;
          }
        });
        await Promise.all(workers);
        const result = store.syncHostStatuses(statusMap);
        lastSyncTs = Date.now();
        return { ok: true, checked: convs.length, matched: Object.keys(statusMap).length, ...result };
      } catch (err) {
        log(`[chat-annotator] host conversation sync skipped: ${err?.message || err}`);
        return { ok: false, error: err?.message || String(err), updatedCount: 0 };
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  }

  return {
    isConfigured,
    inspectConversation,
    unarchiveConversation,
    archiveConversation,
    syncIntoStore,
  };
}
