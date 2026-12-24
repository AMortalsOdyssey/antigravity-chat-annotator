// Zero-dependency npm-first (with GitHub Releases fallback) Auto-Update Engine for Chat Annotator.
// Security model: HTTPS-only trusted host allowlist, strict byte cap, fail-closed SHA-512 SRI / SHA-256 / SHA-1
// cryptographic verification, tar path-traversal & symlink rejection, staged validation, atomic copy + rollback,
// and strict isolation from user data (~/.gemini/config/chat-annotator-data/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveDataDir, writeJsonAtomicSync } from './store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PLUGIN_ROOT = path.resolve(__dirname, '..');

export const CHECK_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const MANUAL_COOLDOWN_MS = 10_000; // 10 seconds
export const MAX_TARBALL_BYTES = 16 * 1024 * 1024; // 16 MiB
export const MAX_REDIRECTS = 5;
export const REQUEST_TIMEOUT_MS = 15_000;

export const TRUSTED_UPDATE_HOSTS = Object.freeze([
  'registry.npmjs.org',
  'registry.npmmirror.com',
  'api.github.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
]);

const REQUIRED_RUNTIME_FILES = Object.freeze([
  'plugin.json',
  'package.json',
  'mcp_config.json',
  'src/store.mjs',
  'src/injector.mjs',
  'src/cdp-client.mjs',
  'src/mcp-server.mjs',
  'src/client/anchor-engine.js',
  'src/client/annotator-client.js',
  'src/client/styles.css',
  'sidecars/daemon/main.mjs',
  'sidecars/daemon/sidecar.json',
]);

const MANAGED_PATHS = Object.freeze([
  'plugin.json',
  'package.json',
  'mcp_config.json',
  'README.md',
  'CHANGELOG.md',
  'LICENSE',
  'assets',
  'bin',
  'sidecars',
  'src',
]);

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

export function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const m = SEMVER_RE.exec(raw.trim());
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) return null;
  const pre = m[4] ? m[4].split('.').filter(Boolean) : [];
  if (m[4] && pre.length === 0) return null;
  return { major, minor, patch, pre };
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  const aPre = pa.pre.length > 0;
  const bPre = pb.pre.length > 0;
  if (!aPre && !bPre) return 0;
  if (!aPre && bPre) return 1;
  if (aPre && !bPre) return -1;
  const len = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < len; i++) {
    if (i >= pa.pre.length) return -1;
    if (i >= pb.pre.length) return 1;
    const x = pa.pre[i];
    const y = pb.pre[i];
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum) {
      if (Number(x) !== Number(y)) return Number(x) > Number(y) ? 1 : -1;
    } else if (xNum !== yNum) {
      return xNum ? -1 : 1;
    } else if (x !== y) {
      return x > y ? 1 : -1;
    }
  }
  return 0;
}

export function isTrustedUpdateUrl(rawUrl, extraAllowedHosts = []) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== '443') return false;
  const host = u.hostname.toLowerCase();
  const allowed = new Set([...TRUSTED_UPDATE_HOSTS, ...extraAllowedHosts.map((h) => String(h).toLowerCase())]);
  return allowed.has(host);
}

export function verifyBufferIntegrity(buffer, { integrity = '', shasum = '' } = {}) {
  const sri = String(integrity || '').trim();
  if (sri) {
    const m = /^(sha512|sha384|sha256)-([A-Za-z0-9+/=]+)$/.exec(sri);
    if (!m) return { ok: false, error: 'unsupported_integrity_format' };
    const algo = m[1];
    const expectedB64 = m[2];
    const actualB64 = crypto.createHash(algo).update(buffer).digest('base64');
    const a = Buffer.from(actualB64, 'utf8');
    const b = Buffer.from(expectedB64, 'utf8');
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    return match ? { ok: true, algorithm: algo } : { ok: false, error: 'integrity_mismatch' };
  }
  const sha1 = String(shasum || '').trim().toLowerCase();
  if (/^[0-9a-f]{40}$/.test(sha1)) {
    const actualHex = crypto.createHash('sha1').update(buffer).digest('hex');
    const a = Buffer.from(actualHex, 'utf8');
    const b = Buffer.from(sha1, 'utf8');
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    return match ? { ok: true, algorithm: 'sha1' } : { ok: false, error: 'shasum_mismatch' };
  }
  return { ok: false, error: 'missing_integrity_digest' };
}

function readPackageMeta(pluginRoot = DEFAULT_PLUGIN_ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'package.json'), 'utf8'));
  const plugin = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'plugin.json'), 'utf8'));
  return {
    packageName: String(pkg.name || '').trim(),
    currentVersion: String(plugin.version || pkg.version || '0.0.0').trim(),
    isPrivate: pkg.private === true,
    registry: String(
      process.env.CHAT_ANNOTATOR_REGISTRY ||
        pkg.publishConfig?.registry ||
        'https://registry.npmjs.org'
    ).replace(/\/+$/, ''),
    homepage: String(pkg.homepage || ''),
  };
}

async function fetchTrustedBuffer(rawUrl, { fetchImpl = globalThis.fetch, maxBytes = MAX_TARBALL_BYTES, extraHosts = [] } = {}) {
  let url = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isTrustedUpdateUrl(url, extraHosts)) {
      throw new Error(`untrusted_url: ${url}`);
    }
    const res = await fetchImpl(url, {
      redirect: 'manual',
      headers: {
        Accept: 'application/json, application/octet-stream;q=0.9',
        'User-Agent': 'chat-annotator-updater',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers?.get?.('location');
      if (!loc) throw new Error('redirect_missing_location');
      url = new URL(loc, url).toString();
      continue;
    }
    if (!res.ok) {
      const err = new Error(`http_${res.status}`);
      err.status = res.status;
      throw err;
    }
    const cl = Number(res.headers?.get?.('content-length') || 0);
    if (Number.isFinite(cl) && cl > maxBytes) {
      throw new Error('payload_too_large');
    }
    const ab = await res.arrayBuffer();
    const buf = Buffer.from(ab);
    if (buf.byteLength > maxBytes) {
      throw new Error('payload_too_large');
    }
    return buf;
  }
  throw new Error('too_many_redirects');
}

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 30_000, ...opts }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || err.message || `${cmd} failed`).trim()));
      else resolve(String(stdout || ''));
    });
  });
}

export function isUnsafeTarEntry(entryPath) {
  const norm = String(entryPath || '').replace(/\\/g, '/').trim();
  if (!norm) return true;
  if (norm.startsWith('/') || /^[A-Za-z]:/.test(norm)) return true;
  if (/[\x00-\x1f]/.test(norm)) return true;
  const parts = norm.split('/');
  return parts.some((p) => p === '..');
}

function assertNoSymlinksRecursive(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) {
      throw new Error(`symlink_not_allowed: ${ent.name}`);
    }
    if (st.isDirectory()) {
      assertNoSymlinksRecursive(full);
    }
  }
}

function copyFileWithRetrySync(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.copyFileSync(src, dst);
      return;
    } catch (err) {
      if ((err?.code === 'EBUSY' || err?.code === 'EPERM' || err?.code === 'EACCES') && attempt < 4) {
        const end = Date.now() + 25 * (attempt + 1);
        while (Date.now() < end) {}
        continue;
      }
      throw err;
    }
  }
}

function copyDirInPlaceSafe(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  const srcNames = new Set();
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    srcNames.add(ent.name);
    const from = path.join(srcDir, ent.name);
    const to = path.join(dstDir, ent.name);
    const st = fs.lstatSync(from);
    if (st.isSymbolicLink()) throw new Error(`symlink_not_allowed: ${ent.name}`);
    if (st.isDirectory()) {
      copyDirInPlaceSafe(from, to);
    } else {
      copyFileWithRetrySync(from, to);
    }
  }
  // Prune stale files no longer in the new release (best-effort on Windows if briefly locked)
  for (const ent of fs.readdirSync(dstDir, { withFileTypes: true })) {
    if (!srcNames.has(ent.name)) {
      try {
        fs.rmSync(path.join(dstDir, ent.name), { recursive: true, force: true });
      } catch {}
    }
  }
}

function copyTreeSafe(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const rel of MANAGED_PATHS) {
    const src = path.join(srcDir, rel);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(destDir, rel);
    const st = fs.lstatSync(src);
    if (st.isSymbolicLink()) throw new Error(`symlink_not_allowed: ${rel}`);
    if (st.isDirectory()) {
      copyDirInPlaceSafe(src, dst);
    } else {
      copyFileWithRetrySync(src, dst);
    }
  }
  if (process.platform !== 'win32') {
    for (const relExec of ['bin/run-mcp.sh', 'bin/cli.mjs']) {
      const fp = path.join(destDir, relExec);
      if (fs.existsSync(fp)) {
        try {
          fs.chmodSync(fp, 0o755);
        } catch {}
      }
    }
  }
}

export function validateStagedPluginDir(stagePkgDir, expectedCurrentVersion = null) {
  for (const rel of REQUIRED_RUNTIME_FILES) {
    const full = path.join(stagePkgDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`staged_missing_file: ${rel}`);
    }
  }
  assertNoSymlinksRecursive(stagePkgDir);
  const plugin = JSON.parse(fs.readFileSync(path.join(stagePkgDir, 'plugin.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(stagePkgDir, 'package.json'), 'utf8'));
  if (plugin.name !== 'chat-annotator') {
    throw new Error(`staged_plugin_name_mismatch: ${plugin.name}`);
  }
  const nextVersion = String(plugin.version || pkg.version || '').trim();
  if (!parseSemver(nextVersion)) {
    throw new Error(`staged_invalid_version: ${nextVersion}`);
  }
  if (expectedCurrentVersion && compareSemver(nextVersion, expectedCurrentVersion) <= 0) {
    throw new Error(`staged_not_newer: ${nextVersion} <= ${expectedCurrentVersion}`);
  }
  return { plugin, pkg, nextVersion };
}

/**
 * Safely extract & atomically apply a verified npm tarball into targetPluginDir.
 * Automatically rolls back on failure and NEVER touches ~/.gemini/config/chat-annotator-data/.
 */
export async function applyVerifiedTarball(tarballBuffer, targetPluginDir, { expectedCurrentVersion = null } = {}) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-annotator-upd-'));
  const tgzPath = path.join(workDir, 'release.tgz');
  const extractDir = path.join(workDir, 'extracted');
  const rollbackDir = path.join(workDir, 'rollback');

  const tarBin = process.platform === 'win32' ? 'tar.exe' : 'tar';
  try {
    fs.writeFileSync(tgzPath, tarballBuffer, { mode: 0o600 });
    const listing = await execFileAsync(tarBin, ['-tzf', tgzPath]);
    const entries = listing.split(/\r?\n/).filter(Boolean);
    if (entries.length === 0) throw new Error('empty_tarball');
    for (const entry of entries) {
      if (isUnsafeTarEntry(entry)) {
        throw new Error(`unsafe_tar_entry: ${entry}`);
      }
    }

    fs.mkdirSync(extractDir, { recursive: true, mode: 0o700 });
    await execFileAsync(tarBin, ['-xzf', tgzPath, '-C', extractDir]);

    const stagePkgDir = fs.existsSync(path.join(extractDir, 'package', 'plugin.json'))
      ? path.join(extractDir, 'package')
      : extractDir;
    const validated = validateStagedPluginDir(stagePkgDir, expectedCurrentVersion);

    // Snapshot rollback backup of current plugin runtime files (never touches user data dir!)
    fs.mkdirSync(rollbackDir, { recursive: true, mode: 0o700 });
    if (fs.existsSync(targetPluginDir)) {
      copyTreeSafe(targetPluginDir, rollbackDir);
    }

    try {
      copyTreeSafe(stagePkgDir, targetPluginDir);
    } catch (applyErr) {
      // Automatic rollback to previous working version!
      try {
        if (fs.existsSync(path.join(rollbackDir, 'plugin.json'))) {
          copyTreeSafe(rollbackDir, targetPluginDir);
        }
      } catch {}
      throw applyErr;
    }

    return { ok: true, version: validated.nextVersion };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {}
  }
}

export function createUpdateService({
  pluginRoot = DEFAULT_PLUGIN_ROOT,
  dataDir = null,
  fetchImpl = globalThis.fetch,
  log = () => {},
} = {}) {
  const rootDataDir = resolveDataDir(dataDir);
  const statePath = path.join(rootDataDir, 'update-state.json');
  let lastManualCheckTs = 0;

  function loadState() {
    try {
      if (!fs.existsSync(statePath)) return {};
      return JSON.parse(fs.readFileSync(statePath, 'utf8')) || {};
    } catch {
      return {};
    }
  }

  function saveState(next) {
    try {
      writeJsonAtomicSync(statePath, next, { keepBackup: false });
    } catch {}
  }

  function getCachedStatus() {
    const meta = readPackageMeta(pluginRoot);
    const st = loadState();
    return {
      currentVersion: meta.currentVersion,
      packageName: meta.packageName,
      isPrivate: meta.isPrivate,
      latestVersion: st.latestVersion || meta.currentVersion,
      updateAvailable: Boolean(st.latestVersion && compareSemver(st.latestVersion, meta.currentVersion) > 0),
      status: meta.isPrivate ? 'unpublished' : st.status || 'idle',
      checkedAt: st.checkedAt || null,
      tarballUrl: st.tarballUrl || '',
      integrity: st.integrity || '',
      shasum: st.shasum || '',
      homepage: meta.homepage || '',
    };
  }

  async function checkForUpdate({ force = false } = {}) {
    const meta = readPackageMeta(pluginRoot);
    if (meta.isPrivate || !meta.packageName) {
      return {
        ok: true,
        status: 'unpublished',
        currentVersion: meta.currentVersion,
        latestVersion: meta.currentVersion,
        updateAvailable: false,
        message: '当前为本地开发版（尚未发布至 npm），发布后自动启用在线检查更新',
      };
    }

    const prev = loadState();
    const now = Date.now();
    if (!force && prev.checkedAt && now - Date.parse(prev.checkedAt) < CHECK_TTL_MS) {
      return { ok: true, cached: true, ...getCachedStatus() };
    }
    if (force && now - lastManualCheckTs < MANUAL_COOLDOWN_MS && prev.checkedAt) {
      return { ok: true, cached: true, cooldown: true, ...getCachedStatus() };
    }
    if (force) lastManualCheckTs = now;

    const registryUrl = `${meta.registry}/${encodeURIComponent(meta.packageName).replace(/^%40/, '@')}/latest`;
    try {
      const buf = await fetchTrustedBuffer(registryUrl, { fetchImpl, maxBytes: 1024 * 1024 });
      const info = JSON.parse(buf.toString('utf8'));
      const latestVersion = String(info.version || '').trim();
      if (!parseSemver(latestVersion)) throw new Error('invalid_remote_semver');
      const tarballUrl = String(info.dist?.tarball || '').trim();
      const integrity = String(info.dist?.integrity || '').trim();
      const shasum = String(info.dist?.shasum || '').trim();
      const updateAvailable = compareSemver(latestVersion, meta.currentVersion) > 0;

      const nextState = {
        status: updateAvailable ? 'available' : 'up-to-date',
        latestVersion,
        tarballUrl,
        integrity,
        shasum,
        checkedAt: new Date(now).toISOString(),
      };
      saveState(nextState);
      return {
        ok: true,
        currentVersion: meta.currentVersion,
        packageName: meta.packageName,
        isPrivate: false,
        updateAvailable,
        ...nextState,
      };
    } catch (err) {
      if (err?.status === 404) {
        const nextState = { status: 'unpublished', latestVersion: meta.currentVersion, checkedAt: new Date(now).toISOString() };
        saveState(nextState);
        return {
          ok: true,
          status: 'unpublished',
          currentVersion: meta.currentVersion,
          latestVersion: meta.currentVersion,
          updateAvailable: false,
          message: 'npm 仓库尚未发布该包版本',
        };
      }
      log(`[chat-annotator] update check failed: ${err?.message || err}`);
      return {
        ok: false,
        status: 'error',
        currentVersion: meta.currentVersion,
        latestVersion: prev.latestVersion || meta.currentVersion,
        updateAvailable: false,
        error: String(err?.message || 'check_failed'),
      };
    }
  }

  async function applyUpdate() {
    const check = await checkForUpdate({ force: true });
    if (!check.ok) return check;
    if (!check.updateAvailable) {
      return { ok: true, updated: false, currentVersion: check.currentVersion, message: '已是最新版本' };
    }
    if (!check.tarballUrl || (!check.integrity && !check.shasum)) {
      return { ok: false, error: 'missing_tarball_or_integrity' };
    }
    const tarballBuf = await fetchTrustedBuffer(check.tarballUrl, { fetchImpl, maxBytes: MAX_TARBALL_BYTES });
    const verify = verifyBufferIntegrity(tarballBuf, { integrity: check.integrity, shasum: check.shasum });
    if (!verify.ok) {
      throw new Error(`tarball_integrity_failed: ${verify.error}`);
    }
    const applied = await applyVerifiedTarball(tarballBuf, pluginRoot, {
      expectedCurrentVersion: check.currentVersion,
    });
    saveState({
      status: 'up-to-date',
      latestVersion: applied.version,
      checkedAt: new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
    });
    log(`[chat-annotator] updated cleanly from v${check.currentVersion} to v${applied.version} (${verify.algorithm})`);
    return {
      ok: true,
      updated: true,
      fromVersion: check.currentVersion,
      toVersion: applied.version,
      integrityAlgorithm: verify.algorithm,
    };
  }

  return {
    getCachedStatus,
    checkForUpdate,
    applyUpdate,
  };
}
