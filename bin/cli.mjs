#!/usr/bin/env node
// Cross-platform CLI for installing, updating, uninstalling, backing up, and diagnosing Chat Annotator.
// Zero external dependencies; strictly preserves user data (~/.gemini/config/chat-annotator-data/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAnnotationStore, resolveDataDir, writeJsonAtomicSync } from '../src/store.mjs';
import { createUpdateService } from '../src/updater.mjs';
import { readCdpPort, resolvePortFilePath } from '../src/cdp-client.mjs';
import { getCdpDiagnostics, removeHostLauncher, setupHostLauncher } from '../src/host-bootstrap.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SOURCE_ROOT = path.resolve(__dirname, '..');

const RUNTIME_ENTRIES = [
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
];

export function resolvePluginInstallDir(overrideDir = null) {
  if (overrideDir) return path.resolve(overrideDir);
  if (process.env.CHAT_ANNOTATOR_PLUGIN_DIR) return path.resolve(process.env.CHAT_ANNOTATOR_PLUGIN_DIR);
  return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'chat-annotator');
}

export function installPlugin({
  sourceDir = SOURCE_ROOT,
  targetDir = resolvePluginInstallDir(),
  setupLauncher = false,
  dataDir = null,
} = {}) {
  const src = path.resolve(sourceDir);
  const dst = path.resolve(targetDir);
  fs.mkdirSync(dst, { recursive: true, mode: 0o755 });

  if (src !== dst) {
    for (const rel of RUNTIME_ENTRIES) {
      const from = path.join(src, rel);
      if (!fs.existsSync(from)) continue;
      const to = path.join(dst, rel);
      const st = fs.lstatSync(from);
      if (st.isDirectory()) {
        fs.rmSync(to, { recursive: true, force: true });
        fs.cpSync(from, to, { recursive: true });
      } else {
        fs.copyFileSync(from, to);
      }
    }
  }

  if (process.platform !== 'win32') {
    for (const relExec of ['bin/run-mcp.sh', 'bin/cli.mjs']) {
      const fp = path.join(dst, relExec);
      if (fs.existsSync(fp)) {
        try {
          fs.chmodSync(fp, 0o755);
        } catch {}
      }
    }
  }

  const plugin = JSON.parse(fs.readFileSync(path.join(dst, 'plugin.json'), 'utf8'));
  let launcher = null;
  if (setupLauncher) {
    try {
      launcher = setupHostLauncher({ dataDir });
    } catch (err) {
      launcher = { ok: false, error: err?.message || String(err) };
    }
  }
  return {
    ok: true,
    version: plugin.version,
    pluginDir: dst,
    dataDir: resolveDataDir(dataDir),
    launcher,
  };
}

export function uninstallPlugin({
  targetDir = resolvePluginInstallDir(),
  purgeData = false,
  dataDir = null,
  cleanupLauncher = false,
} = {}) {
  const dst = path.resolve(targetDir);
  const data = resolveDataDir(dataDir);
  let launcherRemoved = false;
  if (cleanupLauncher) {
    try {
      launcherRemoved = Boolean(removeHostLauncher({ dataDir: data })?.removed);
    } catch {}
  }
  if (fs.existsSync(dst)) {
    fs.rmSync(dst, { recursive: true, force: true });
  }
  if (purgeData && fs.existsSync(data)) {
    fs.rmSync(data, { recursive: true, force: true });
  }
  return {
    ok: true,
    removedPluginDir: dst,
    purgedData: Boolean(purgeData),
    preservedDataDir: purgeData ? null : data,
    launcherRemoved,
  };
}

export function runDoctor({ pluginDir = resolvePluginInstallDir(), dataDir = null } = {}) {
  const store = createAnnotationStore({ dataDir });
  const installed = fs.existsSync(path.join(pluginDir, 'plugin.json'));
  const pluginMeta = installed ? JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8')) : null;
  const projects = store.listProjects();
  const settings = store.getSettings();
  const portFile = resolvePortFilePath();
  const cdpPort = readCdpPort(portFile);
  const pidPath = path.join(store.rootDir, '.daemon.pid');
  let daemonPid = null;
  let daemonAlive = false;
  try {
    if (fs.existsSync(pidPath)) {
      const meta = JSON.parse(fs.readFileSync(pidPath, 'utf8'));
      daemonPid = meta?.pid || null;
      if (daemonPid) {
        process.kill(daemonPid, 0);
        daemonAlive = true;
      }
    }
  } catch {}
  const cdpDiag = getCdpDiagnostics({ dataDir: store.rootDir, cdpPort });
  return {
    nodeVersion: process.version,
    installed,
    version: pluginMeta?.version || null,
    pluginDir,
    dataDir: store.rootDir,
    settingsPersisted: settings._persisted,
    conversations: projects.totals.conversationCount,
    annotations: projects.totals.annotationCount,
    comments: projects.totals.commentCount,
    cdpPortFile: portFile,
    cdpPort,
    launcherConfigured: cdpDiag.launcherConfigured,
    bareHostRunning: cdpDiag.bareHostRunning,
    cdpSetupHint: cdpDiag.cdpSetupHint,
    daemonPid,
    daemonAlive,
  };
}

async function main() {
  const [cmd = 'help', ...rest] = process.argv.slice(2);
  if (cmd === 'install') {
    const noLauncher = rest.includes('--no-launcher');
    const res = installPlugin({ setupLauncher: !noLauncher });
    console.log(`✅ Chat Annotator v${res.version} installed at: ${res.pluginDir}`);
    console.log(`   User data directory (preserved across upgrades/reinstalls): ${res.dataDir}`);
    if (res.launcher?.ok && res.launcher.launcherPath) {
      console.log(`   Standalone launcher ready (adds --remote-debugging-port=0): ${res.launcher.launcherPath}`);
    } else if (res.launcher?.ok && res.launcher.patchedShortcuts?.length) {
      console.log(`   Updated ${res.launcher.patchedShortcuts.length} Antigravity shortcut(s) with --remote-debugging-port=0.`);
    }
    const cdpPort = readCdpPort();
    if (!cdpPort) {
      const diag = getCdpDiagnostics({ dataDir: res.dataDir, cdpPort: null });
      if (diag.cdpSetupHint) {
        console.log(`   ℹ️ CDP port not active yet — ${diag.cdpSetupHint}`);
      }
    }
    console.log('   Enable or reload Chat Annotator in Antigravity Plugins Manager if not already active.');
    return;
  }
  if (cmd === 'update') {
    const pluginDir = resolvePluginInstallDir();
    const updater = createUpdateService({ pluginRoot: pluginDir });
    const res = await updater.applyUpdate();
    if (!res.ok) {
      console.error(`❌ Update failed: ${res.error || res.message}`);
      process.exitCode = 1;
      return;
    }
    if (res.updated) {
      console.log(`✅ Updated Chat Annotator: v${res.fromVersion} → v${res.toVersion} (verified via ${res.integrityAlgorithm})`);
      console.log('   Antigravity will automatically reload the sidecar daemon.');
    } else {
      console.log(`ℹ️ ${res.message || `Already up to date (v${res.currentVersion})`}`);
    }
    return;
  }
  if (cmd === 'uninstall') {
    const purgeData = rest.includes('--purge-data');
    const res = uninstallPlugin({ purgeData, cleanupLauncher: true });
    console.log(`✅ Removed plugin directory: ${res.removedPluginDir}`);
    if (res.launcherRemoved) console.log('   Cleaned up standalone Chat Annotator launcher / shortcut flag.');
    if (res.purgedData) console.log('⚠️ User data directory was also removed (--purge-data).');
    else console.log(`💾 User annotations & settings preserved at: ${res.preservedDataDir}`);
    return;
  }
  if (cmd === 'backup') {
    const store = createAnnotationStore();
    const snap = store.createBackupSnapshot();
    const outPath = path.resolve(rest[0] || `chat-annotator-backup-${new Date().toISOString().slice(0, 10)}.json`);
    writeJsonAtomicSync(outPath, snap, { keepBackup: false });
    console.log(`✅ Exported ${snap.conversations.length} conversations + settings to: ${outPath}`);
    return;
  }
  if (cmd === 'doctor') {
    console.log(JSON.stringify(runDoctor(), null, 2));
    return;
  }

  console.log(`Antigravity Chat Annotator CLI

Usage:
  npx antigravity-chat-annotator install [--no-launcher] Install plugin + standalone CDP launcher (~/.gemini/config/plugins/chat-annotator)
  npx antigravity-chat-annotator update                 Check npm registry, verify SHA-512 integrity, and upgrade safely
  npx antigravity-chat-annotator uninstall [--purge-data] Remove plugin (preserves user data unless --purge-data)
  npx antigravity-chat-annotator backup [file.json]     Export full JSON backup of annotations & settings
  npx antigravity-chat-annotator doctor                 Inspect installation, data integrity, CDP port, and daemon health`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`Error: ${err?.message || err}`);
    process.exit(1);
  });
}
