// Atomic, crash-resilient per-conversation JSON storage for Chat Annotator (zero runtime dependencies).
// Features: cross-process file lock, fsync + atomic rename, rolling .bak backup, corrupt-file auto-recovery,
// automatic index.json rebuild from conversations/*.json, and persistent settings.json outside plugin dir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const SCHEMA_VERSION = 1;
export const VALID_COLORS = Object.freeze(['amber', 'sage', 'cobalt', 'coral', 'violet', 'orange', 'lime', 'slate']);
export const VALID_STYLES = Object.freeze(['watercolor', 'marker', 'underline', 'wavy']);
export const VALID_UPDATE_MODES = Object.freeze(['off', 'notify', 'auto']);
export const VALID_LANGUAGES = Object.freeze(['auto', 'zh', 'en']);
export const VALID_HOST_STATUSES = Object.freeze(['active', 'archived', 'deleted']);
export const VALID_FAB_EDGES = Object.freeze(['right', 'left', 'top']);
export const DEFAULT_FAB_DOCK = Object.freeze({ edge: 'right', ratio: 0 });
export const COLOR_META = Object.freeze({
  amber: { id: 'amber', label: '重点', enLabel: 'Key' },
  sage: { id: 'sage', label: '确认', enLabel: 'Confirmed' },
  cobalt: { id: 'cobalt', label: '待查', enLabel: 'Follow-up' },
  coral: { id: 'coral', label: '问题', enLabel: 'Issue' },
  violet: { id: 'violet', label: '灵感', enLabel: 'Idea' },
  orange: { id: 'orange', label: '待办', enLabel: 'Todo' },
  lime: { id: 'lime', label: '思路', enLabel: 'Draft' },
  slate: { id: 'slate', label: '备注', enLabel: 'Note' },
});

export function normalizeFabDock(raw, fallback = DEFAULT_FAB_DOCK) {
  const fb = fallback && typeof fallback === 'object' && VALID_FAB_EDGES.includes(fallback.edge)
    ? { edge: fallback.edge, ratio: Number.isFinite(Number(fallback.ratio)) ? Math.max(0, Math.min(1, Number(fallback.ratio))) : 0 }
    : { edge: 'right', ratio: 0 };
  if (!raw || typeof raw !== 'object') return fb;
  const edge = String(raw.edge || '').trim().toLowerCase();
  if (!VALID_FAB_EDGES.includes(edge)) return fb;
  const n = Number(raw.ratio);
  const ratio = Number.isFinite(n) ? Math.round(Math.max(0, Math.min(1, n)) * 10000) / 10000 : fb.ratio;
  return { edge, ratio };
}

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
  fabDock: DEFAULT_FAB_DOCK,
});

const MAX_EXACT_LEN = 4000;
const MAX_CONTEXT_LEN = 120;
const MAX_COMMENT_LEN = 4000;
const MAX_TITLE_LEN = 200;
const MAX_PROJECT_ID_LEN = 160;
const MAX_PROJECT_NAME_LEN = 120;
const MAX_ANNOTATIONS_PER_CONV = 500;
const MAX_COMMENTS_PER_ANN = 100;
const MAX_CONVERSATIONS = 2000;
const MAX_TOTAL_ANNOTATIONS = 25_000;
const MAX_CORRUPT_FILES = 30;
const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 3_000;

export const STORE_LIMITS = Object.freeze({
  MAX_EXACT_LEN,
  MAX_CONTEXT_LEN,
  MAX_COMMENT_LEN,
  MAX_TITLE_LEN,
  MAX_ANNOTATIONS_PER_CONV,
  MAX_COMMENTS_PER_ANN,
  MAX_CONVERSATIONS,
  MAX_TOTAL_ANNOTATIONS,
  MAX_CORRUPT_FILES,
});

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

function normalizeUpdateMode(mode, fallback = 'auto') {
  const m = String(mode || '').trim().toLowerCase();
  return VALID_UPDATE_MODES.includes(m) ? m : fallback;
}

function normalizeHostStatus(status, fallback = 'active') {
  const s = String(status || '').trim().toLowerCase();
  return VALID_HOST_STATUSES.includes(s) ? s : fallback;
}

export function isConversationArchivedRecord(rec) {
  if (!rec || typeof rec !== 'object') return false;
  return Boolean(rec.archived || rec.hostStatus === 'archived' || rec.hostStatus === 'deleted');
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

function isUuidLike(str) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(str || '').trim());
}

function normalizeAnchor(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('anchor object is required');
  const exact = clipText(raw.exact, MAX_EXACT_LEN).replace(/\u200B/g, '');
  if (!exact.trim()) throw new Error('anchor.exact cannot be empty');
  const prefix = clipText(raw.prefix || '', MAX_CONTEXT_LEN).replace(/\u200B/g, '');
  const suffix = clipText(raw.suffix || '', MAX_CONTEXT_LEN).replace(/\u200B/g, '');
  const textOffset = Number.isFinite(Number(raw.textOffset)) ? Math.max(0, Math.floor(Number(raw.textOffset))) : -1;
  const blockHint = clipText(raw.blockHint || '', 120).trim();
  const sectionTitle = clipText(raw.sectionTitle || '', 120).trim();
  const rawTurn = raw.turnIndex;
  const turnIndex =
    rawTurn !== undefined && rawTurn !== null && rawTurn !== '' && Number.isInteger(Number(rawTurn)) && Number(rawTurn) >= 0
      ? Number(rawTurn)
      : -1;
  const rawStep = raw.stepIndex;
  const stepIndex =
    rawStep !== undefined && rawStep !== null && rawStep !== '' && Number.isInteger(Number(rawStep)) && Number(rawStep) >= 0
      ? Number(rawStep)
      : -1;
  const rawTurnTotal = raw.turnTotal;
  const turnTotal =
    rawTurnTotal !== undefined && rawTurnTotal !== null && rawTurnTotal !== '' && Number.isInteger(Number(rawTurnTotal)) && Number(rawTurnTotal) >= 1
      ? Number(rawTurnTotal)
      : -1;
  const insideCollapsible = Boolean(raw.insideCollapsible);
  const contextType = raw.contextType === 'code' ? 'code' : 'prose';
  const codeLang = contextType === 'code' ? normalizeCodeLang(raw.codeLang) : '';
  return {
    exact,
    prefix,
    suffix,
    textOffset,
    ...(blockHint ? { blockHint } : {}),
    ...(turnIndex >= 0 ? { turnIndex } : {}),
    ...(stepIndex >= 0 ? { stepIndex } : {}),
    ...(turnTotal >= 1 ? { turnTotal } : {}),
    ...(sectionTitle ? { sectionTitle } : {}),
    ...(insideCollapsible ? { insideCollapsible: true } : {}),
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
export function writeJsonAtomicSync(filePath, obj, { keepBackup = true, compact = false } = {}) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const data = compact ? `${JSON.stringify(obj)}\n` : `${JSON.stringify(obj, null, 2)}\n`;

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
    // Bound corrupted/ quarantine directory size to prevent unbounded disk bloat
    try {
      const files = fs
        .readdirSync(corruptDir)
        .map((name) => {
          const fp = path.join(corruptDir, name);
          let mtimeMs = 0;
          try {
            mtimeMs = fs.statSync(fp).mtimeMs;
          } catch {}
          return { fp, mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (let i = MAX_CORRUPT_FILES; i < files.length; i++) {
        try {
          fs.unlinkSync(files[i].fp);
        } catch {}
      }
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

export function createAnnotationStore({
  dataDir = null,
  maxConversations = MAX_CONVERSATIONS,
  maxAnnotationsPerConv = MAX_ANNOTATIONS_PER_CONV,
  maxTotalAnnotations = MAX_TOTAL_ANNOTATIONS,
} = {}) {
  const rootDir = resolveDataDir(dataDir);
  const convDir = path.join(rootDir, 'conversations');
  const corruptDir = path.join(rootDir, 'corrupted');
  const indexPath = path.join(rootDir, 'index.json');
  const settingsPath = path.join(rootDir, 'settings.json');
  const lockPath = path.join(rootDir, '.store.lock');
  const convLimit = Math.max(1, Number(maxConversations) || MAX_CONVERSATIONS);
  const perConvLimit = Math.max(1, Number(maxAnnotationsPerConv) || MAX_ANNOTATIONS_PER_CONV);
  const totalAnnLimit = Math.max(1, Number(maxTotalAnnotations) || MAX_TOTAL_ANNOTATIONS);
  let lockDepth = 0;
  let cachedIndex = null;
  let cachedIndexSig = '';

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
    const hostStatus = normalizeHostStatus(convData.hostStatus, 'active');
    const archived = Boolean(convData.archived);
    return {
      conversationId: convData.conversationId,
      conversationTitle: convData.conversationTitle || '',
      projectId: convData.projectId || '',
      projectName: convData.projectName || '',
      archived,
      hostStatus,
      ...(convData.archivedAt ? { archivedAt: convData.archivedAt } : {}),
      annotationCount: list.length,
      commentCount,
      commentedAnnotationCount,
      highlightOnlyCount,
      unresolvedCount,
      unresolvedCommentCount,
      updatedAt: convData.updatedAt,
    };
  }

  function writeIndex(idx) {
    const convCount = Object.keys(idx.conversations || {}).length;
    writeJsonAtomicSync(indexPath, idx, { compact: convCount > 100 });
    try {
      const st = fs.statSync(indexPath);
      cachedIndex = idx;
      cachedIndexSig = `${Math.trunc(st.mtimeMs)}:${st.size}`;
    } catch {
      cachedIndex = null;
      cachedIndexSig = '';
    }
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
    writeIndex(next);
    return next;
  }

  function readIndex() {
    try {
      if (fs.existsSync(indexPath)) {
        const st = fs.statSync(indexPath);
        const sig = `${Math.trunc(st.mtimeMs)}:${st.size}`;
        if (cachedIndex && cachedIndexSig === sig) {
          return cachedIndex;
        }
      } else {
        cachedIndex = null;
        cachedIndexSig = '';
      }
    } catch {}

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
    try {
      const st = fs.statSync(indexPath);
      cachedIndex = parsed;
      cachedIndexSig = `${Math.trunc(st.mtimeMs)}:${st.size}`;
    } catch {}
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
    writeIndex(idx);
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
        archived: false,
        hostStatus: 'active',
        archivedAt: null,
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
      archived: Boolean(parsed.archived),
      hostStatus: normalizeHostStatus(parsed.hostStatus, 'active'),
      archivedAt: parsed.archivedAt || null,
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
      // Never let a raw UUID projectId fallback overwrite an already-known human project name
      if (!isUuidLike(proj.projectName) || !conv.projectName || isUuidLike(conv.projectName)) {
        conv.projectName = proj.projectName;
        changed = true;
      }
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
    out.fabDock = normalizeFabDock(out.fabDock, DEFAULT_FAB_DOCK);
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
    if (raw.fabDock !== undefined) {
      out.fabDock = normalizeFabDock(raw.fabDock, out.fabDock);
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
      archived: Boolean(conv.archived),
      hostStatus: normalizeHostStatus(conv.hostStatus, 'active'),
      convArchived: isConversationArchivedRecord(conv),
      updatedAt: conv.updatedAt,
      total: conv.annotations.length,
      unresolvedCount,
      commentedCount,
      highlightOnlyCount,
      annotations: items,
    };
  }

  function assertGlobalCapacity(conversationId, incomingCount = 1) {
    const idx = readIndex();
    const entries = Object.values(idx.conversations || {});
    const isExistingConv = Boolean(idx.conversations && idx.conversations[conversationId]);
    if (!isExistingConv && entries.length >= convLimit) {
      throw new Error(`Conversation limit (${convLimit}) reached; archive or delete old conversations first`);
    }
    let totalCount = 0;
    for (const c of entries) totalCount += Number(c.annotationCount || 0);
    if (totalCount + incomingCount > totalAnnLimit) {
      throw new Error(`Global annotation limit (${totalAnnLimit}) reached; clean up old annotations first`);
    }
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
    // O(1) lock-free fast-path rejection using cached index so 10k+ burst floods cause ZERO disk churn!
    const preCid = String(conversationId || '').trim();
    if (preCid) {
      const preIdx = readIndex();
      const preSummary = preIdx.conversations?.[preCid];
      if (preSummary && Number(preSummary.annotationCount || 0) >= perConvLimit) {
        throw new Error(`Annotation limit (${perConvLimit}) reached for this conversation`);
      }
    }
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      if (conv.annotations.length >= perConvLimit) {
        throw new Error(`Annotation limit (${perConvLimit}) reached for this conversation`);
      }
      assertGlobalCapacity(conv.conversationId, 1);
      // If user explicitly annotates a conversation again, keep it active in current view
      if (conv.hostStatus === 'deleted') conv.hostStatus = 'active';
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
    archived = undefined,
    hostStatus = undefined,
  }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      applyConvMetadata(conv, { conversationTitle, projectId, projectName });
      if (typeof archived === 'boolean') {
        conv.archived = archived;
        conv.archivedAt = archived ? conv.archivedAt || new Date().toISOString() : null;
      }
      if (hostStatus !== undefined) {
        conv.hostStatus = normalizeHostStatus(hostStatus, conv.hostStatus || 'active');
      }
      const existingIds = new Set(conv.annotations.map((a) => a.id));
      const restored = [];
      for (const raw of Array.isArray(items) ? items : []) {
        if (!raw || typeof raw !== 'object') continue;
        const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : makeId('ann');
        if (existingIds.has(id)) continue;
        if (conv.annotations.length >= perConvLimit) break;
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
    anchorPatch,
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
      if (anchorPatch && typeof anchorPatch === 'object' && ann.anchor) {
        const merged = { ...ann.anchor };
        for (const k of ['turnIndex', 'stepIndex', 'turnTotal', 'sectionTitle', 'insideCollapsible']) {
          if (anchorPatch[k] !== undefined) merged[k] = anchorPatch[k];
        }
        ann.anchor = normalizeAnchor(merged);
      }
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

  function clearByScope({
    scope = 'conv',
    conversationId = '',
    projectId = '',
    kind = 'highlights',
    includeArchived = false,
  } = {}) {
    const cleanScope = scope === 'project' || scope === 'all' ? scope : 'conv';
    const cleanKind = kind === 'comments' ? 'comments' : 'highlights';
    return withWriteLock(() => {
      const targetCids = [];
      const explicitCid = String(conversationId || '').trim();
      if (cleanScope === 'conv' || explicitCid) {
        if (explicitCid) targetCids.push(explicitCid);
      } else {
        const idx = readIndex();
        const targetPid = String(projectId || '').trim();
        for (const summary of Object.values(idx.conversations || {})) {
          if (!summary || !summary.conversationId) continue;
          if (!includeArchived && isConversationArchivedRecord(summary)) continue;
          const sumPid = summary.projectId || '__unassigned__';
          if (cleanScope === 'project') {
            if (sumPid !== (targetPid || '__unassigned__')) continue;
          } else if (targetPid && sumPid !== targetPid) {
            continue;
          }
          targetCids.push(summary.conversationId);
        }
      }

      const snapshots = [];
      const updatedStates = [];
      let clearedCount = 0;
      let clearedCommentCount = 0;

      for (const cid of targetCids) {
        const conv = loadConversation(cid);
        if (!conv.annotations || conv.annotations.length === 0) continue;
        const removed = [];
        const kept = [];
        for (const a of conv.annotations) {
          const hasComments = (a.comments?.length || 0) > 0;
          const match = cleanKind === 'comments' ? hasComments : !hasComments;
          if (match) removed.push(a);
          else kept.push(a);
        }
        if (removed.length === 0) continue;

        snapshots.push({
          conversationId: conv.conversationId,
          conversationTitle: conv.conversationTitle || '',
          projectId: conv.projectId || '',
          projectName: conv.projectName || '',
          archived: Boolean(conv.archived),
          hostStatus: normalizeHostStatus(conv.hostStatus, 'active'),
          annotations: removed,
        });
        clearedCount += removed.length;
        for (const a of removed) clearedCommentCount += a.comments?.length || 0;
        conv.annotations = kept;
        saveConversation(conv);
        updatedStates.push(conv);
      }

      return {
        ok: true,
        scope: cleanScope,
        kind: cleanKind,
        clearedCount,
        clearedCommentCount,
        affectedConversations: snapshots.length,
        snapshots,
        updatedStates,
      };
    });
  }

  function restoreBatch({ snapshots = [] } = {}) {
    if (!Array.isArray(snapshots) || snapshots.length === 0) {
      return { ok: true, restoredCount: 0, affectedConversations: 0, updatedStates: [] };
    }
    return withWriteLock(() => {
      const updatedStates = [];
      let restoredCount = 0;
      for (const snap of snapshots.slice(0, convLimit)) {
        if (!snap || !snap.conversationId || !Array.isArray(snap.annotations) || snap.annotations.length === 0) continue;
        const conv = loadConversation(snap.conversationId);
        applyConvMetadata(conv, {
          conversationTitle: snap.conversationTitle || '',
          projectId: snap.projectId || '',
          projectName: snap.projectName || '',
        });
        if (typeof snap.archived === 'boolean') {
          conv.archived = snap.archived;
          conv.archivedAt = snap.archived ? conv.archivedAt || new Date().toISOString() : null;
        }
        if (snap.hostStatus !== undefined) {
          conv.hostStatus = normalizeHostStatus(snap.hostStatus, conv.hostStatus || 'active');
        }
        const existingIds = new Set(conv.annotations.map((a) => a.id));
        let added = 0;
        for (const raw of snap.annotations) {
          if (!raw || typeof raw !== 'object') continue;
          const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : makeId('ann');
          if (existingIds.has(id)) continue;
          if (conv.annotations.length >= perConvLimit) break;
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
          conv.annotations.push({
            id,
            color: normalizeColor(raw.color),
            ...(normStyle ? { style: normStyle } : {}),
            anchor: normAnchor,
            comments,
            resolved: Boolean(raw.resolved),
            ...(raw.source === 'quote' ? { source: 'quote' } : {}),
            createdAt: raw.createdAt || now,
            updatedAt: raw.updatedAt || now,
          });
          existingIds.add(id);
          added += 1;
        }
        if (added > 0) {
          conv.annotations.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
          saveConversation(conv);
          restoredCount += added;
          updatedStates.push(conv);
        }
      }
      return {
        ok: true,
        restoredCount,
        affectedConversations: updatedStates.length,
        updatedStates,
      };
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

  function setConversationArchived({ conversationId, archived = true, hostStatus = undefined }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      if (conv.annotations.length === 0) {
        return { updated: false, state: conv };
      }
      const nextArchived = Boolean(archived);
      conv.archived = nextArchived;
      conv.archivedAt = nextArchived ? new Date().toISOString() : null;
      if (hostStatus !== undefined) {
        conv.hostStatus = normalizeHostStatus(hostStatus, conv.hostStatus || 'active');
      } else if (!nextArchived && conv.hostStatus === 'archived') {
        // Explicit user unarchive brings host-archived view back if host unarchive also succeeded
        conv.hostStatus = 'active';
      }
      saveConversation(conv);
      return {
        updated: true,
        archived: conv.archived,
        hostStatus: conv.hostStatus,
        convArchived: isConversationArchivedRecord(conv),
        state: conv,
      };
    });
  }

  function deleteConversation({ conversationId }) {
    return withWriteLock(() => {
      const conv = loadConversation(conversationId);
      const deleted = conv.annotations.slice();
      const meta = {
        conversationId: conv.conversationId,
        conversationTitle: conv.conversationTitle,
        projectId: conv.projectId,
        projectName: conv.projectName,
        archived: Boolean(conv.archived),
        hostStatus: normalizeHostStatus(conv.hostStatus, 'active'),
      };
      if (deleted.length === 0) {
        return { deletedCount: 0, deleted: [], meta, state: conv };
      }
      conv.annotations = [];
      saveConversation(conv);
      return { deletedCount: deleted.length, deleted, meta, state: conv };
    });
  }

  function syncHostStatuses(statusMap = {}) {
    if (!statusMap || typeof statusMap !== 'object') return { updatedCount: 0, changedIds: [] };
    return withWriteLock(() => {
      const idx = readIndex();
      let indexDirty = false;
      const changedIds = [];
      for (const [cid, info] of Object.entries(statusMap)) {
        if (!info || typeof info !== 'object') continue;
        const summary = idx.conversations?.[cid];
        if (!summary) continue;
        const nextStatus = normalizeHostStatus(info.hostStatus, summary.hostStatus || 'active');
        const nextTitle = info.conversationTitle ? clipText(String(info.conversationTitle).trim(), MAX_TITLE_LEN) : '';
        const statusChanged = (summary.hostStatus || 'active') !== nextStatus;
        const titleChanged = Boolean(nextTitle && nextTitle !== summary.conversationTitle);
        if (!statusChanged && !titleChanged) continue;

        const conv = loadConversation(cid);
        if (conv.annotations.length === 0) continue;
        if (statusChanged) conv.hostStatus = nextStatus;
        if (titleChanged) conv.conversationTitle = nextTitle;
        conv.schemaVersion = SCHEMA_VERSION;
        const fp = convFilePath(cid);
        writeJsonAtomicSync(fp, conv);
        idx.conversations[cid] = summarizeConvForIndex(conv);
        indexDirty = true;
        changedIds.push(cid);
      }
      if (indexDirty) writeIndex(idx);
      return { updatedCount: changedIds.length, changedIds };
    });
  }

  function purgeDeletedHostConversations() {
    return withWriteLock(() => {
      const idx = readIndex();
      const deletedConvs = Object.values(idx.conversations || {}).filter((c) => c.hostStatus === 'deleted');
      if (deletedConvs.length === 0) return { purgedConversations: 0, purgedAnnotations: 0, snapshots: [] };
      const snapshots = [];
      let purgedAnnotations = 0;
      for (const summary of deletedConvs) {
        const conv = loadConversation(summary.conversationId);
        if (conv.annotations.length === 0) continue;
        snapshots.push({
          conversationId: conv.conversationId,
          conversationTitle: conv.conversationTitle,
          projectId: conv.projectId,
          projectName: conv.projectName,
          archived: Boolean(conv.archived),
          hostStatus: 'deleted',
          annotations: conv.annotations.slice(),
        });
        purgedAnnotations += conv.annotations.length;
        const fp = convFilePath(conv.conversationId);
        for (const target of [fp, `${fp}.bak`]) {
          try {
            if (fs.existsSync(target)) fs.unlinkSync(target);
          } catch {}
        }
        delete idx.conversations[conv.conversationId];
      }
      writeIndex(idx);
      return { purgedConversations: snapshots.length, purgedAnnotations, snapshots };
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

  function listConversations({ projectId = null, archived = 'all', limit = 100 } = {}) {
    const idx = readIndex();
    let list = Object.values(idx.conversations || {});
    if (projectId !== null && projectId !== undefined && projectId !== '') {
      const target = String(projectId);
      list = list.filter((c) => (target === '__unassigned__' ? !c.projectId : c.projectId === target));
    }
    if (archived === 'active') {
      list = list.filter((c) => !isConversationArchivedRecord(c));
    } else if (archived === 'archived') {
      list = list.filter((c) => isConversationArchivedRecord(c));
    }
    list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const max = Math.max(1, Math.min(convLimit, Number(limit) || 100));
    return list.slice(0, max);
  }

  function listProjects() {
    const convs = listConversations({ limit: Math.min(convLimit, 500) });
    const map = new Map();
    let archivedConvCount = 0;
    let archivedAnnotationCount = 0;
    let deletedHostConvCount = 0;
    for (const c of convs) {
      const pid = c.projectId || '__unassigned__';
      const pname = c.projectName || (c.projectId ? c.projectId : '未归属项目');
      const hostStatus = normalizeHostStatus(c.hostStatus, 'active');
      const convArchived = isConversationArchivedRecord(c);
      if (convArchived) {
        archivedConvCount += 1;
        archivedAnnotationCount += Number(c.annotationCount || 0);
      }
      if (hostStatus === 'deleted') deletedHostConvCount += 1;
      if (!map.has(pid)) {
        map.set(pid, {
          projectId: pid,
          projectName: pname,
          annotationCount: 0,
          commentCount: 0,
          unresolvedCount: 0,
          conversationCount: 0,
          activeAnnotationCount: 0,
          archivedConversationCount: 0,
          updatedAt: c.updatedAt || '',
          conversations: [],
        });
      }
      const p = map.get(pid);
      p.annotationCount += Number(c.annotationCount || 0);
      p.commentCount += Number(c.commentCount || 0);
      p.unresolvedCount += Number(c.unresolvedCount || 0);
      p.conversationCount += 1;
      if (convArchived) p.archivedConversationCount += 1;
      else p.activeAnnotationCount += Number(c.annotationCount || 0);
      if (String(c.updatedAt || '') > String(p.updatedAt || '')) p.updatedAt = c.updatedAt || '';
      p.conversations.push({
        conversationId: c.conversationId,
        conversationTitle: c.conversationTitle || `会话 ${c.conversationId.slice(0, 8)}`,
        archived: Boolean(c.archived),
        hostStatus,
        convArchived,
        annotationCount: Number(c.annotationCount || 0),
        commentCount: Number(c.commentCount || 0),
        commentedAnnotationCount: Number(c.commentedAnnotationCount || 0),
        highlightOnlyCount:
          typeof c.highlightOnlyCount === 'number'
            ? c.highlightOnlyCount
            : Math.max(0, Number(c.annotationCount || 0) - Number(c.commentedAnnotationCount || 0)),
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
      {
        annotationCount: 0,
        commentCount: 0,
        unresolvedCount: 0,
        conversationCount: 0,
        archivedConvCount,
        archivedAnnotationCount,
        deletedHostConvCount,
      }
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
    archived = 'all',
    limit = 200,
  } = {}) {
    const max = Math.max(1, Math.min(500, Number(limit) || 200));
    const targetConvs = conversationId
      ? [{ conversationId }]
      : listConversations({ projectId: projectId || null, archived, limit: 250 });

    const hits = [];
    for (const summary of targetConvs) {
      const conv = loadConversation(summary.conversationId);
      const convArchived = isConversationArchivedRecord(conv);
      if (conversationId) {
        if (archived === 'active' && convArchived) continue;
        if (archived === 'archived' && !convArchived) continue;
      }
      const hostStatus = normalizeHostStatus(conv.hostStatus, 'active');
      for (const ann of conv.annotations) {
        if (!matchAnnotationFilters(ann, { kind, color, query, onlyUnresolved })) continue;
        hits.push({
          conversationId: conv.conversationId,
          conversationTitle: conv.conversationTitle || `会话 ${conv.conversationId.slice(0, 8)}`,
          projectId: conv.projectId || '__unassigned__',
          projectName: conv.projectName || (conv.projectId ? conv.projectId : '未归属项目'),
          convArchived,
          archived: Boolean(conv.archived),
          hostStatus,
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
    archived = 'all',
    limit = 50,
  } = {}) {
    return queryAnnotations({ projectId, conversationId, kind, color, query, onlyUnresolved, archived, limit }).hits;
  }

  function createBackupSnapshot() {
    const convs = listConversations({ limit: convLimit }).map((c) => loadConversation(c.conversationId));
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
    clearByScope,
    restoreBatch,
    setConversationArchived,
    deleteConversation,
    syncHostStatuses,
    purgeDeletedHostConversations,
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
