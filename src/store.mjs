// Atomic, crash-resilient per-conversation JSON storage for Chat Annotator (zero runtime dependencies).
// Features: cross-process file lock, fsync + atomic rename, rolling .bak backup, corrupt-file auto-recovery,
// automatic index.json rebuild from conversations/*.json, and persistent settings.json outside plugin dir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const SCHEMA_VERSION = 1;
export const VALID_COLORS = Object.freeze(['amber', 'sage', 'cobalt', 'coral']);
export const VALID_STYLES = Object.freeze(['watercolor', 'marker', 'underline', 'wavy']);
export const VALID_UPDATE_MODES = Object.freeze(['off', 'notify', 'auto']);
export const VALID_LANGUAGES = Object.freeze(['auto', 'zh', 'en']);
export const COLOR_META = Object.freeze({
  amber: { id: 'amber', label: '重点', enLabel: 'Key' },
  sage: { id: 'sage', label: '确认', enLabel: 'Confirmed' },
  cobalt: { id: 'cobalt', label: '待查', enLabel: 'Follow-up' },
  coral: { id: 'coral', label: '问题', enLabel: 'Issue' },
});

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  language: 'auto',
  autoHighlight: false,
  autoModeUserPicked: false,
  defaultColor: 'amber',
  defaultStyle: 'marker',
  styleUserPicked: false,
  syncNativeQuote: false,
  quoteSyncUserPicked: false,
  updateMode: 'auto',
  updateModeUserPicked: false,
});

const MAX_EXACT_LEN = 4000;
const MAX_CONTEXT_LEN = 120;
const MAX_COMMENT_LEN = 4000;
const MAX_TITLE_LEN = 200;
const MAX_PROJECT_ID_LEN = 160;
const MAX_PROJECT_NAME_LEN = 120;
const MAX_ANNOTATIONS_PER_CONV = 500;
const MAX_COMMENTS_PER_ANN = 100;
const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 3_000;

export function resolveDataDir(overrideDir = null) {
  const raw =
    overrideDir ||
    process.env.CHAT_ANNOTATOR_DATA_DIR ||
    path.join(os.homedir(), '.gemini', 'config', 'chat-annotator-data');
  return path.resolve(String(raw));
}

export function sanitizeConversationId(rawId) {
  const trimmed = String(rawId || '').trim();
  if (!trimmed) throw new Error('conversationId is required');
  if (trimmed.length > 160) throw new Error('conversationId is too long');
  const safe = trimmed.replace(/[^A-Za-z0-9._-]/g, '_');
  if (!safe || safe === '.' || safe === '..' || safe.includes('..')) {
    const hash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 24);
    return `conv_${hash}`;
  }
  return safe;
}

function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function normalizeColor(color) {
  const c = String(color || 'amber').trim().toLowerCase();
  return VALID_COLORS.includes(c) ? c : 'amber';
}

function normalizeStyle(style, fallback = '') {
  if (style === undefined || style === null || style === '') return fallback;
  const s = String(style).trim().toLowerCase();
  return VALID_STYLES.includes(s) ? s : fallback;
}

function normalizeUpdateMode(mode, fallback = 'notify') {
  const m = String(mode || '').trim().toLowerCase();
  return VALID_UPDATE_MODES.includes(m) ? m : fallback;
}

function clipText(val, maxLen) {
  const str = String(val ?? '').replace(/\r\n?/g, '\n');
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function normalizeProjectMeta(projectId, projectName) {
  const pid = clipText(String(projectId || '').trim(), MAX_PROJECT_ID_LEN);
  let pname = clipText(String(projectName || '').trim(), MAX_PROJECT_NAME_LEN);
  if (!pname && pid) {
    const cleaned = pid.replace(/^file:\/\//i, '').replace(/\/+$/, '');
    const seg = cleaned.split(/[\\/]/).filter(Boolean).pop();
    pname = clipText(seg || pid, MAX_PROJECT_NAME_LEN);
  }
  return { projectId: pid, projectName: pname };
}

function normalizeCodeLang(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_+#.-]/g, '')
    .slice(0, 24);
}

function normalizeAnchor(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('anchor object is required');
  const exact = clipText(raw.exact, MAX_EXACT_LEN).replace(/\u200B/g, '');
  if (!exact.trim()) throw new Error('anchor.exact cannot be empty');
  const prefix = clipText(raw.prefix || '', MAX_CONTEXT_LEN).replace(/\u200B/g, '');
  const suffix = clipText(raw.suffix || '', MAX_CONTEXT_LEN).replace(/\u200B/g, '');
  const textOffset = Number.isFinite(Number(raw.textOffset)) ? Math.max(0, Math.floor(Number(raw.textOffset))) : -1;
  const blockHint = clipText(raw.blockHint || '', 120).trim();
  const contextType = raw.contextType === 'code' ? 'code' : 'prose';
  const codeLang = contextType === 'code' ? normalizeCodeLang(raw.codeLang) : '';
  return {
    exact,
    prefix,
    suffix,
    textOffset,
    ...(blockHint ? { blockHint } : {}),
    ...(contextType === 'code' ? { contextType: 'code', ...(codeLang ? { codeLang } : {}) } : {}),
  };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function sleepSyncMs(ms) {
  try {
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, Math.max(1, ms));
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {}
  }
}

/**
 * Durable atomic write with fsync + rolling .bak copy of previous valid file.
 */
export function writeJsonAtomicSync(filePath, obj, { keepBackup = true } = {}) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const data = `${JSON.stringify(obj, null, 2)}\n`;

  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'wx', 0o600);
    fs.writeFileSync(fd, data, 'utf8');
    try {
      fs.fsyncSync(fd);
    } catch {
      // Some virtual/network filesystems reject fsync; proceed safely to atomic rename.
    }
    fs.closeSync(fd);
    fd = null;

    if (keepBackup && fs.existsSync(filePath)) {
      try {
        const bakPath = `${filePath}.bak`;
        fs.copyFileSync(filePath, bakPath);
        try {
          fs.chmodSync(bakPath, 0o600);
        } catch {}
      } catch {}
    }

    // Windows-safe atomic rename retry (transient EPERM/EBUSY/EACCES when AV or sibling process reads target)
    let renamed = false;
    let lastErr = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        fs.renameSync(tmpPath, filePath);
        renamed = true;
        break;
      } catch (err) {
        lastErr = err;
        if (err?.code === 'EPERM' || err?.code === 'EBUSY' || err?.code === 'EACCES') {
          sleepSyncMs(15 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    if (!renamed) throw lastErr || new Error('atomic_rename_failed');
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

function tryReadJsonStrictSync(filePath) {
  if (!fs.existsSync(filePath)) return { state: 'missing', data: null };
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return { state: 'corrupt', data: null };
    return { state: 'ok', data: JSON.parse(raw) };
  } catch {
    return { state: 'corrupt', data: null };
  }
}

function quarantineCorruptFile(filePath, corruptDir) {
  try {
    if (!fs.existsSync(filePath)) return;
    fs.mkdirSync(corruptDir, { recursive: true, mode: 0o700 });
    const base = path.basename(filePath);
    const dest = path.join(corruptDir, `${base}.${Date.now()}.corrupt`);
    fs.copyFileSync(filePath, dest);
    try {
      fs.chmodSync(dest, 0o600);
    } catch {}
  } catch {}
}

/**
 * Self-healing JSON reader: falls back to .bak if primary file is truncated/corrupt,
 * quarantining the broken file for inspection rather than silently discarding data.
 */
function readJsonWithBackupSync(filePath, corruptDir) {
  const primary = tryReadJsonStrictSync(filePath);
  if (primary.state === 'ok') return { data: primary.data, recovered: false };
  if (primary.state === 'corrupt') {
    quarantineCorruptFile(filePath, corruptDir);
  }
  const bakPath = `${filePath}.bak`;
  const backup = tryReadJsonStrictSync(bakPath);
  if (backup.state === 'ok') {
    try {
      writeJsonAtomicSync(filePath, backup.data, { keepBackup: false });
    } catch {}
    return { data: backup.data, recovered: true };
  }
  return { data: null, recovered: false };
}

export function createAnnotationStore({ dataDir = null } = {}) {
  const rootDir = resolveDataDir(dataDir);
  const convDir = path.join(rootDir, 'conversations');
  const corruptDir = path.join(rootDir, 'corrupted');
  const indexPath = path.join(rootDir, 'index.json');
  const settingsPath = path.join(rootDir, 'settings.json');
  const lockPath = path.join(rootDir, '.store.lock');
  let lockDepth = 0;

  function ensureDirs() {
    fs.mkdirSync(rootDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(convDir, { recursive: true, mode: 0o700 });
  }

  /**
   * Cross-process advisory lock (serializes writes between sidecar daemon & MCP server).
   * Re-entrant within the same process via lockDepth.
   */
  function withWriteLock(fn) {
    if (lockDepth > 0) return fn();
    ensureDirs();
    const deadline = Date.now() + LOCK_WAIT_MS;
    let acquired = false;
    while (!acquired) {
      try {
        const fd = fs.openSync(lockPath, 'wx', 0o600);
        fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, ts: Date.now() }), 'utf8');
        fs.closeSync(fd);
        acquired = true;
      } catch (err) {
        if (err?.code !== 'EEXIST') break;
        // Reap stale lock held by a dead process or expired timestamp
        let stale = false;
        try {
          const st = fs.statSync(lockPath);
          if (Date.now() - st.mtimeMs > LOCK_STALE_MS) {
            stale = true;
          } else {
            const raw = fs.readFileSync(lockPath, 'utf8');
            const meta = JSON.parse(raw);
            if (meta?.pid && meta.pid !== process.pid && !isPidAlive(Number(meta.pid))) {
              stale = true;
            }
          }
        } catch {
          stale = true;
        }
        if (stale) {
          try {
            fs.unlinkSync(lockPath);
          } catch {}
          continue;
        }
        if (Date.now() >= deadline) {
          // Best-effort proceed rather than deadlocking the user's UI forever
          break;
        }
        sleepSyncMs(12);
      }
    }

    lockDepth += 1;
    try {
      return fn();
    } finally {
      lockDepth -= 1;
      if (acquired && lockDepth === 0) {
        try {
          fs.unlinkSync(lockPath);
        } catch {}
      }
    }
  }

  function convFilePath(conversationId) {
    const safeId = sanitizeConversationId(conversationId);
    return path.join(convDir, `${safeId}.json`);
  }

  function summarizeConvForIndex(convData) {
    const list = Array.isArray(convData.annotations) ? convData.annotations : [];
    let commentCount = 0;
    let commentedAnnotationCount = 0;
    let highlightOnlyCount = 0;
    let unresolvedCount = 0;
    let unresolvedCommentCount = 0;
    for (const ann of list) {
      const cmts = Array.isArray(ann.comments) ? ann.comments.length : 0;
      commentCount += cmts;
      if (cmts > 0) commentedAnnotationCount += 1;
      else highlightOnlyCount += 1;
      if (!ann.resolved) {
        unresolvedCount += 1;
        if (cmts > 0) unresolvedCommentCount += 1;
      }
    }
    return {
      conversationId: convData.conversationId,
      conversationTitle: convData.conversationTitle || '',
      projectId: convData.projectId || '',
      projectName: convData.projectName || '',
      annotationCount: list.length,
      commentCount,
      commentedAnnotationCount,
      highlightOnlyCount,
      unresolvedCount,
      unresolvedCommentCount,
      updatedAt: convData.updatedAt,
    };
  }

  function rebuildIndexFromDisk() {
    ensureDirs();
    const next = { schemaVersion: SCHEMA_VERSION, conversations: {} };
    let files = [];
    try {
      files = fs.readdirSync(convDir).filter((f) => f.endsWith('.json'));
    } catch {
      files = [];
    }
    for (const file of files) {
      const fp = path.join(convDir, file);
      const { data } = readJsonWithBackupSync(fp, corruptDir);
      if (!data || !Array.isArray(data.annotations) || data.annotations.length === 0) continue;
      const cid = String(data.conversationId || file.replace(/\.json$/, '')).trim();
      if (!cid) continue;
      next.conversations[cid] = summarizeConvForIndex({ ...data, conversationId: cid });
    }
    writeJsonAtomicSync(indexPath, next);
    return next;
  }

  function readIndex() {
    const { data: parsed } = readJsonWithBackupSync(indexPath, corruptDir);
    if (!parsed || typeof parsed !== 'object' || !parsed.conversations || typeof parsed.conversations !== 'object') {
      // Auto-rebuild if conversations/*.json exist on disk!
      if (fs.existsSync(convDir)) {
        try {
          if (fs.readdirSync(convDir).some((f) => f.endsWith('.json'))) {
            return rebuildIndexFromDisk();
          }
        } catch {}
      }
      return { schemaVersion: SCHEMA_VERSION, conversations: {} };
    }
    // Self-heal empty index when conversation JSON files actually exist on disk
    if (Object.keys(parsed.conversations).length === 0 && fs.existsSync(convDir)) {
      try {
        if (fs.readdirSync(convDir).some((f) => f.endsWith('.json'))) {
          return rebuildIndexFromDisk();
        }
      } catch {}
    }
    return parsed;
  }

  function updateIndexForConv(convData) {
    const idx = readIndex();
    const list = Array.isArray(convData.annotations) ? convData.annotations : [];
    if (list.length === 0) {
      delete idx.conversations[convData.conversationId];
    } else {
      idx.conversations[convData.conversationId] = summarizeConvForIndex(convData);
    }
    writeJsonAtomicSync(indexPath, idx);
  }

  function loadConversation(conversationId) {
    const cid = String(conversationId || '').trim();
    if (!cid) throw new Error('conversationId is required');
    const fp = convFilePath(cid);
    const { data: parsed } = readJsonWithBackupSync(fp, corruptDir);
    if (!parsed || !Array.isArray(parsed.annotations)) {
      return {
        schemaVersion: SCHEMA_VERSION,
        conversationId: cid,
        conversationTitle: '',
        projectId: '',
        projectName: '',
        updatedAt: null,
        annotations: [],
      };
    }
    return {
      ...parsed,
      schemaVersion: SCHEMA_VERSION,
      conversationId: parsed.conversationId || cid,
      conversationTitle: typeof parsed.conversationTitle === 'string' ? parsed.conversationTitle : '',
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : '',
      projectName: typeof parsed.projectName === 'string' ? parsed.projectName : '',
      updatedAt: parsed.updatedAt || null,
      annotations: parsed.annotations,
    };
  }

  function applyConvMetadata(conv, { conversationTitle, projectId, projectName } = {}) {
    let changed = false;
    if (conversationTitle && typeof conversationTitle === 'string') {
      const nextTitle = clipText(conversationTitle.trim(), MAX_TITLE_LEN);
      if (nextTitle && nextTitle !== conv.conversationTitle) {
        conv.conversationTitle = nextTitle;
        changed = true;
      }
    }
    const proj = normalizeProjectMeta(projectId, projectName);
    if (proj.projectId && proj.projectId !== conv.projectId) {
      conv.projectId = proj.projectId;
      changed = true;
    }
    if (proj.projectName && proj.projectName !== conv.projectName) {
      conv.projectName = proj.projectName;
      changed = true;
    }
    return changed;
  }

  function saveConversation(convData) {
    ensureDirs();
    const fp = convFilePath(convData.conversationId);
    convData.schemaVersion = SCHEMA_VERSION;
    convData.updatedAt = new Date().toISOString();
    if (convData.annotations.length === 0) {
      for (const target of [fp, `${fp}.bak`]) {
        try {
          if (fs.existsSync(target)) fs.unlinkSync(target);
        } catch {}
      }
    } else {
      writeJsonAtomicSync(fp, convData);
    }
    updateIndexForConv(convData);
    return convData;
  }

  function normalizeSettings(raw, base = DEFAULT_SETTINGS) {
    const out = { ...DEFAULT_SETTINGS, ...(base && typeof base === 'object' ? base : {}) };
    if (!raw || typeof raw !== 'object') return out;
    if (raw.language !== undefined) {
      const lang = String(raw.language || '').trim().toLowerCase();
      if (VALID_LANGUAGES.includes(lang)) out.language = lang;
    }
    if (typeof raw.autoModeUserPicked === 'boolean') out.autoModeUserPicked = raw.autoModeUserPicked;
    if (typeof raw.autoHighlight === 'boolean') {
      // One-time v1.9.0 migration: older unpicked autoHighlight=true shifts cleanly to default quick-mark mode (false);
      // explicit user toggles (autoModeUserPicked=true) are always preserved!
      if (raw.autoModeUserPicked === true || out.autoModeUserPicked === true || raw.autoHighlight === false) {
        out.autoHighlight = raw.autoHighlight;
      } else {
        out.autoHighlight = false;
      }
    }
    if (raw.defaultColor !== undefined && VALID_COLORS.includes(String(raw.defaultColor).toLowerCase())) {
      out.defaultColor = String(raw.defaultColor).toLowerCase();
    }
    if (raw.defaultStyle !== undefined) {
      const st = normalizeStyle(raw.defaultStyle, '');
      if (st) out.defaultStyle = st;
    }
    if (typeof raw.styleUserPicked === 'boolean') out.styleUserPicked = raw.styleUserPicked;
    if (typeof raw.syncNativeQuote === 'boolean') out.syncNativeQuote = raw.syncNativeQuote;
    if (typeof raw.quoteSyncUserPicked === 'boolean') out.quoteSyncUserPicked = raw.quoteSyncUserPicked;
    if (typeof raw.updateModeUserPicked === 'boolean') out.updateModeUserPicked = raw.updateModeUserPicked;
    if (raw.updateMode !== undefined) {
      const nextUpd = normalizeUpdateMode(raw.updateMode, out.updateMode);
      // One-time v2.0.0 migration: legacy unpicked 'notify' upgrades cleanly to default 'auto';
      // explicit user picks (updateModeUserPicked=true) or explicit 'off' are strictly preserved!
      if (raw.updateModeUserPicked === true || out.updateModeUserPicked === true || nextUpd === 'off' || nextUpd === 'auto') {
        out.updateMode = nextUpd;
      } else {
        out.updateMode = 'auto';
      }
    }
    out.schemaVersion = SCHEMA_VERSION;
    return out;
  }

  function getSettings() {
    const { data } = readJsonWithBackupSync(settingsPath, corruptDir);
    if (!data || typeof data !== 'object') {
      return { ...DEFAULT_SETTINGS, _persisted: false };
    }
    return { ...normalizeSettings(data), _persisted: true };
  }

  function saveSettings(patch = {}) {
    return withWriteLock(() => {
      ensureDirs();
      const { data: existing } = readJsonWithBackupSync(settingsPath, corruptDir);
      const merged = normalizeSettings(patch, existing || DEFAULT_SETTINGS);
      merged.updatedAt = new Date().toISOString();
      writeJsonAtomicSync(settingsPath, merged);
      return { ...merged, _persisted: true };
    });
  }

  function syncConversationMeta({ conversationId, conversationTitle = '', projectId = '', projectName = '' }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      if (conv.annotations.length === 0) return { updated: false, state: conv };
      const changed = applyConvMetadata(conv, { conversationTitle, projectId, projectName });
      if (changed) saveConversation(conv);
      return { updated: changed, state: conv };
    });
  }

  function matchAnnotationFilters(ann, filters = {}) {
    if (filters.color && VALID_COLORS.includes(String(filters.color).toLowerCase())) {
      if (ann.color !== String(filters.color).toLowerCase()) return false;
    }
    const cmtLen = Array.isArray(ann.comments) ? ann.comments.length : 0;
    const kind = String(filters.kind || 'all').toLowerCase();
    if (kind === 'comments' || filters.onlyWithComments) {
      if (cmtLen === 0) return false;
    } else if (kind === 'highlights' || filters.onlyHighlights) {
      if (cmtLen > 0) return false;
    }
    if (filters.onlyUnresolved && ann.resolved) return false;
    const q = String(filters.query || '').trim().toLowerCase();
    if (q) {
      const exactHit = String(ann.anchor?.exact || '').toLowerCase().includes(q);
      const cmtHit = (ann.comments || []).some((c) => String(c.body || '').toLowerCase().includes(q));
      if (!exactHit && !cmtHit) return false;
    }
    return true;
  }

  function listAnnotations(conversationId, filters = {}) {
    const conv = loadConversation(conversationId);
    const items = conv.annotations.filter((a) => matchAnnotationFilters(a, filters));
    const unresolvedCount = conv.annotations.filter((a) => !a.resolved).length;
    const commentedCount = conv.annotations.filter((a) => Array.isArray(a.comments) && a.comments.length > 0).length;
    const highlightOnlyCount = conv.annotations.length - commentedCount;
    return {
      conversationId: conv.conversationId,
      conversationTitle: conv.conversationTitle,
      projectId: conv.projectId,
      projectName: conv.projectName,
      updatedAt: conv.updatedAt,
      total: conv.annotations.length,
      unresolvedCount,
      commentedCount,
      highlightOnlyCount,
      annotations: items,
    };
  }

  function createAnnotation({
    conversationId,
    conversationTitle = '',
    projectId = '',
    projectName = '',
    color = 'amber',
    style = '',
    anchor,
    comment = '',
    author = 'user',
    source = 'manual',
  }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      if (conv.annotations.length >= MAX_ANNOTATIONS_PER_CONV) {
        throw new Error(`Annotation limit (${MAX_ANNOTATIONS_PER_CONV}) reached for this conversation`);
      }
      applyConvMetadata(conv, { conversationTitle, projectId, projectName });
      const now = new Date().toISOString();
      const normAnchor = normalizeAnchor(anchor);
      const normStyle = normalizeStyle(style, '');
      const commentBody = clipText(String(comment || '').trim(), MAX_COMMENT_LEN);
      const comments = commentBody
        ? [
            {
              id: makeId('cmt'),
              body: commentBody,
              author: author === 'agent' ? 'agent' : 'user',
              createdAt: now,
              updatedAt: now,
            },
          ]
        : [];
      const annotation = {
        id: makeId('ann'),
        color: normalizeColor(color),
        ...(normStyle ? { style: normStyle } : {}),
        anchor: normAnchor,
        comments,
        resolved: false,
        ...(source === 'quote' ? { source: 'quote' } : {}),
        createdAt: now,
        updatedAt: now,
      };
      conv.annotations.push(annotation);
      saveConversation(conv);
      return { annotation, state: conv };
    });
  }

  function restoreAnnotations({
    conversationId,
    annotations: items = [],
    conversationTitle = '',
    projectId = '',
    projectName = '',
  }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      applyConvMetadata(conv, { conversationTitle, projectId, projectName });
      const existingIds = new Set(conv.annotations.map((a) => a.id));
      const restored = [];
      for (const raw of Array.isArray(items) ? items : []) {
        if (!raw || typeof raw !== 'object') continue;
        const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : makeId('ann');
        if (existingIds.has(id)) continue;
        if (conv.annotations.length >= MAX_ANNOTATIONS_PER_CONV) break;
        const normAnchor = normalizeAnchor(raw.anchor);
        const now = new Date().toISOString();
        const comments = Array.isArray(raw.comments)
          ? raw.comments
              .filter((c) => c && typeof c.body === 'string' && c.body.trim())
              .slice(0, MAX_COMMENTS_PER_ANN)
              .map((c) => ({
                id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : makeId('cmt'),
                body: clipText(c.body.trim(), MAX_COMMENT_LEN),
                author: c.author === 'agent' ? 'agent' : 'user',
                createdAt: c.createdAt || now,
                updatedAt: c.updatedAt || now,
              }))
          : [];
        const normStyle = normalizeStyle(raw.style, '');
        const ann = {
          id,
          color: normalizeColor(raw.color),
          ...(normStyle ? { style: normStyle } : {}),
          anchor: normAnchor,
          comments,
          resolved: Boolean(raw.resolved),
          ...(raw.source === 'quote' ? { source: 'quote' } : {}),
          createdAt: raw.createdAt || now,
          updatedAt: raw.updatedAt || now,
        };
        conv.annotations.push(ann);
        existingIds.add(id);
        restored.push(ann);
      }
      if (restored.length > 0) {
        conv.annotations.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
        saveConversation(conv);
      }
      return { restored, state: conv };
    });
  }

  function updateAnnotation({
    conversationId,
    annotationId,
    color,
    style,
    resolved,
    conversationTitle,
    projectId,
    projectName,
  }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const ann = conv.annotations.find((a) => a.id === annotationId);
      if (!ann) throw new Error(`Annotation not found: ${annotationId}`);
      if (color !== undefined) ann.color = normalizeColor(color);
      if (style !== undefined) {
        const s = normalizeStyle(style, '');
        if (s) ann.style = s;
        else delete ann.style;
      }
      if (resolved !== undefined) ann.resolved = Boolean(resolved);
      applyConvMetadata(conv, { conversationTitle, projectId, projectName });
      ann.updatedAt = new Date().toISOString();
      saveConversation(conv);
      return { annotation: ann, state: conv };
    });
  }

  function applyStyleToAll({ conversationId, style }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const normStyle = normalizeStyle(style, '');
      if (!normStyle) throw new Error(`Invalid brush style: ${style}`);
      const now = new Date().toISOString();
      for (const ann of conv.annotations) {
        ann.style = normStyle;
        ann.updatedAt = now;
      }
      if (conv.annotations.length > 0) saveConversation(conv);
      return { updatedCount: conv.annotations.length, style: normStyle, state: conv };
    });
  }

  function deleteAnnotation({ conversationId, annotationId }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const removed = conv.annotations.find((a) => a.id === annotationId);
      if (!removed) throw new Error(`Annotation not found: ${annotationId}`);
      conv.annotations = conv.annotations.filter((a) => a.id !== annotationId);
      saveConversation(conv);
      return { deletedId: annotationId, deleted: removed, state: conv };
    });
  }

  function clearResolved({ conversationId }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const removed = conv.annotations.filter((a) => a.resolved);
      if (removed.length === 0) return { clearedCount: 0, deleted: [], state: conv };
      conv.annotations = conv.annotations.filter((a) => !a.resolved);
      saveConversation(conv);
      return { clearedCount: removed.length, deleted: removed, state: conv };
    });
  }

  function addComment({ conversationId, annotationId, body, author = 'user' }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const ann = conv.annotations.find((a) => a.id === annotationId);
      if (!ann) throw new Error(`Annotation not found: ${annotationId}`);
      const trimmed = clipText(String(body || '').trim(), MAX_COMMENT_LEN);
      if (!trimmed) throw new Error('Comment body cannot be empty');
      if (!Array.isArray(ann.comments)) ann.comments = [];
      if (ann.comments.length >= MAX_COMMENTS_PER_ANN) {
        throw new Error(`Comment limit (${MAX_COMMENTS_PER_ANN}) reached for this annotation`);
      }
      const now = new Date().toISOString();
      const cmt = {
        id: makeId('cmt'),
        body: trimmed,
        author: author === 'agent' ? 'agent' : 'user',
        createdAt: now,
        updatedAt: now,
      };
      ann.comments.push(cmt);
      ann.updatedAt = now;
      saveConversation(conv);
      return { comment: cmt, annotation: ann, state: conv };
    });
  }

  function updateComment({ conversationId, annotationId, commentId, body }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const ann = conv.annotations.find((a) => a.id === annotationId);
      if (!ann) throw new Error(`Annotation not found: ${annotationId}`);
      const cmt = (ann.comments || []).find((c) => c.id === commentId);
      if (!cmt) throw new Error(`Comment not found: ${commentId}`);
      const trimmed = clipText(String(body || '').trim(), MAX_COMMENT_LEN);
      if (!trimmed) throw new Error('Comment body cannot be empty');
      const now = new Date().toISOString();
      cmt.body = trimmed;
      cmt.updatedAt = now;
      ann.updatedAt = now;
      saveConversation(conv);
      return { comment: cmt, annotation: ann, state: conv };
    });
  }

  function deleteComment({ conversationId, annotationId, commentId }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const ann = conv.annotations.find((a) => a.id === annotationId);
      if (!ann) throw new Error(`Annotation not found: ${annotationId}`);
      const before = (ann.comments || []).length;
      ann.comments = (ann.comments || []).filter((c) => c.id !== commentId);
      if (ann.comments.length === before) throw new Error(`Comment not found: ${commentId}`);
      ann.updatedAt = new Date().toISOString();
      saveConversation(conv);
      return { deletedCommentId: commentId, annotation: ann, state: conv };
    });
  }

  function listConversations({ projectId = null, limit = 100 } = {}) {
    const idx = readIndex();
    let list = Object.values(idx.conversations || {});
    if (projectId !== null && projectId !== undefined && projectId !== '') {
      const target = String(projectId);
      list = list.filter((c) => (target === '__unassigned__' ? !c.projectId : c.projectId === target));
    }
    list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const max = Math.max(1, Math.min(300, Number(limit) || 100));
    return list.slice(0, max);
  }

  function listProjects() {
    const convs = listConversations({ limit: 300 });
    const map = new Map();
    for (const c of convs) {
      const pid = c.projectId || '__unassigned__';
      const pname = c.projectName || (c.projectId ? c.projectId : '未归属项目');
      if (!map.has(pid)) {
        map.set(pid, {
          projectId: pid,
          projectName: pname,
          annotationCount: 0,
          commentCount: 0,
          unresolvedCount: 0,
          conversationCount: 0,
          updatedAt: c.updatedAt || '',
          conversations: [],
        });
      }
      const p = map.get(pid);
      p.annotationCount += Number(c.annotationCount || 0);
      p.commentCount += Number(c.commentCount || 0);
      p.unresolvedCount += Number(c.unresolvedCount || 0);
      p.conversationCount += 1;
      if (String(c.updatedAt || '') > String(p.updatedAt || '')) p.updatedAt = c.updatedAt || '';
      p.conversations.push({
        conversationId: c.conversationId,
        conversationTitle: c.conversationTitle || `会话 ${c.conversationId.slice(0, 8)}`,
        annotationCount: Number(c.annotationCount || 0),
        commentCount: Number(c.commentCount || 0),
        unresolvedCount: Number(c.unresolvedCount || 0),
        updatedAt: c.updatedAt || '',
      });
    }
    const projects = Array.from(map.values()).sort((a, b) => {
      if (a.projectId === '__unassigned__' && b.projectId !== '__unassigned__') return 1;
      if (b.projectId === '__unassigned__' && a.projectId !== '__unassigned__') return -1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    const totals = projects.reduce(
      (acc, p) => {
        acc.annotationCount += p.annotationCount;
        acc.commentCount += p.commentCount;
        acc.unresolvedCount += p.unresolvedCount;
        acc.conversationCount += p.conversationCount;
        return acc;
      },
      { annotationCount: 0, commentCount: 0, unresolvedCount: 0, conversationCount: 0 }
    );
    return { projects, totals };
  }

  function queryAnnotations({
    projectId = '',
    conversationId = '',
    kind = 'all',
    color = '',
    query = '',
    onlyUnresolved = false,
    limit = 200,
  } = {}) {
    const max = Math.max(1, Math.min(500, Number(limit) || 200));
    const targetConvs = conversationId
      ? [{ conversationId }]
      : listConversations({ projectId: projectId || null, limit: 200 });

    const hits = [];
    for (const summary of targetConvs) {
      const conv = loadConversation(summary.conversationId);
      for (const ann of conv.annotations) {
        if (!matchAnnotationFilters(ann, { kind, color, query, onlyUnresolved })) continue;
        hits.push({
          conversationId: conv.conversationId,
          conversationTitle: conv.conversationTitle || `会话 ${conv.conversationId.slice(0, 8)}`,
          projectId: conv.projectId || '__unassigned__',
          projectName: conv.projectName || (conv.projectId ? conv.projectId : '未归属项目'),
          ...ann,
        });
        if (hits.length >= max) return { count: hits.length, hits };
      }
    }
    return { count: hits.length, hits };
  }

  function searchAnnotations({
    query = '',
    projectId = '',
    conversationId = '',
    kind = 'all',
    color = '',
    onlyUnresolved = false,
    limit = 50,
  } = {}) {
    return queryAnnotations({ projectId, conversationId, kind, color, query, onlyUnresolved, limit }).hits;
  }

  function createBackupSnapshot() {
    const convs = listConversations({ limit: 300 }).map((c) => loadConversation(c.conversationId));
    const settings = getSettings();
    delete settings._persisted;
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      settings,
      conversations: convs,
    };
  }

  function formatUtc8(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const shifted = new Date(d.getTime() + 8 * 3600 * 1000);
    return shifted.toISOString().slice(0, 16).replace('T', ' ') + ' UTC+8';
  }

  function formatQuoteBlock(ann, { compact = false } = {}) {
    const exact = String(ann.anchor?.exact || '').trim();
    const isCode = ann.anchor?.contextType === 'code';
    const lang = ann.anchor?.codeLang || '';
    if (isCode) return `\`\`\`${lang}\n${exact}\n\`\`\``;
    if (compact) return `「${exact.replace(/\n+/g, ' ')}」`;
    return exact
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
  }

  function exportMarkdown(
    conversationId,
    { onlyUnresolved = false, onlyWithComments = false, kind = 'all', forAgent = false, groupBy = 'chronological' } = {}
  ) {
    const res = listAnnotations(conversationId, { onlyUnresolved, onlyWithComments, kind });
    if (res.annotations.length === 0) return '';
    if (forAgent) {
      const lines = ['请结合以下我对本轮对话内容的标记与评论，逐条回应或调整：', ''];
      res.annotations.forEach((ann, idx) => {
        const meta = COLOR_META[ann.color] || COLOR_META.amber;
        if (ann.anchor?.contextType === 'code') {
          lines.push(`${idx + 1}. **[${meta.label}]** 代码片段：`);
          lines.push(formatQuoteBlock(ann));
        } else {
          lines.push(`${idx + 1}. **[${meta.label}]** 原文：${formatQuoteBlock(ann, { compact: true })}`);
        }
        if (ann.comments && ann.comments.length > 0) {
          for (const c of ann.comments) {
            const roleTag = c.author === 'agent' ? '（Agent）' : '';
            lines.push(`   - 评论${roleTag}：${c.body}`);
          }
        } else {
          lines.push('   - （已高亮标记重点，无补充评论）');
        }
      });
      return lines.join('\n');
    }

    const title = res.conversationTitle || `会话 ${res.conversationId.slice(0, 8)}`;
    const lines = [
      `# ${title} — 对话标注笔记`,
      '',
      ...(res.projectName ? [`- 所属项目：\`${res.projectName}\``] : []),
      `- 会话 ID：\`${res.conversationId}\``,
      `- 导出条数：${res.annotations.length} 条`,
      `- 导出时间：${formatUtc8(new Date().toISOString())}`,
      '',
    ];

    const appendItem = (ann, headingPrefix) => {
      const meta = COLOR_META[ann.color] || COLOR_META.amber;
      const status = ann.resolved ? '已解决' : '待跟进';
      lines.push(`${headingPrefix} [${meta.label}] ${status}`);
      lines.push('');
      lines.push(formatQuoteBlock(ann));
      lines.push('');
      if (ann.comments && ann.comments.length > 0) {
        for (const c of ann.comments) {
          const who = c.author === 'agent' ? 'Agent' : '备注';
          lines.push(`- **${who}**（${formatUtc8(c.createdAt)}）：${c.body}`);
        }
        lines.push('');
      }
    };

    if (groupBy === 'color') {
      for (const colorKey of VALID_COLORS) {
        const group = res.annotations.filter((a) => a.color === colorKey);
        if (group.length === 0) continue;
        const meta = COLOR_META[colorKey];
        lines.push(`## ${meta.label}（${group.length}）`);
        lines.push('');
        group.forEach((ann, i) => appendItem(ann, `### ${i + 1}.`));
      }
    } else {
      res.annotations.forEach((ann, idx) => appendItem(ann, `## ${idx + 1}.`));
    }
    return lines.join('\n').trim() + '\n';
  }

  function exportScopedMarkdown({ projectId = '', conversationId = '', kind = 'all', color = '', query = '', onlyUnresolved = false } = {}) {
    if (conversationId && !color && !query) {
      return exportMarkdown(conversationId, { onlyUnresolved, kind });
    }
    const { hits } = queryAnnotations({ projectId, conversationId, kind, color, query, onlyUnresolved, limit: 500 });
    if (hits.length === 0) return '';
    const byConv = new Map();
    for (const h of hits) {
      if (!byConv.has(h.conversationId)) {
        byConv.set(h.conversationId, {
          conversationId: h.conversationId,
          conversationTitle: h.conversationTitle,
          projectName: h.projectName,
          items: [],
        });
      }
      byConv.get(h.conversationId).items.push(h);
    }
    const headerTitle = conversationId
      ? hits[0].conversationTitle
      : projectId
        ? `${hits[0].projectName} — 项目标注汇总`
        : '全部会话标注汇总';
    const lines = [
      `# ${headerTitle}`,
      '',
      `- 导出条数：${hits.length} 条（覆盖 ${byConv.size} 个会话）`,
      `- 导出时间：${formatUtc8(new Date().toISOString())}`,
      '',
    ];
    for (const grp of byConv.values()) {
      lines.push(`## ${grp.conversationTitle}（${grp.projectName} · ${grp.items.length} 条）`);
      lines.push('');
      grp.items.forEach((ann, idx) => {
        const meta = COLOR_META[ann.color] || COLOR_META.amber;
        const status = ann.resolved ? '已解决' : '待跟进';
        lines.push(`### ${idx + 1}. [${meta.label}] ${status}`);
        lines.push('');
        lines.push(formatQuoteBlock(ann));
        lines.push('');
        if (ann.comments?.length) {
          for (const c of ann.comments) {
            const who = c.author === 'agent' ? 'Agent' : '备注';
            lines.push(`- **${who}**（${formatUtc8(c.createdAt)}）：${c.body}`);
          }
          lines.push('');
        }
      });
    }
    return lines.join('\n').trim() + '\n';
  }

  return {
    rootDir,
    convDir,
    indexPath,
    settingsPath,
    getSettings,
    saveSettings,
    rebuildIndexFromDisk,
    createBackupSnapshot,
    loadConversation,
    syncConversationMeta,
    listAnnotations,
    createAnnotation,
    restoreAnnotations,
    updateAnnotation,
    applyStyleToAll,
    deleteAnnotation,
    clearResolved,
    addComment,
    updateComment,
    deleteComment,
    listConversations,
    listProjects,
    queryAnnotations,
    searchAnnotations,
    exportMarkdown,
    exportScopedMarkdown,
  };
}
