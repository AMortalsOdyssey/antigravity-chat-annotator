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
  'README.zh-CN.md',
  'CHANGELOG.md',
  'CHANGELOG.zh-CN.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'LICENSE',
  'assets',
  'bin',
  'sidecars',
  'src',
];

function detectCliZh(args = []) {
  const idx = args.indexOf('--lang');
  if (idx >= 0 && args[idx + 1]) {
    return /^zh/i.test(String(args[idx + 1]));
  }
  const eq = args.find((a) => /^--lang=/i.test(String(a)));
  if (eq) return /^zh/i.test(eq.split('=')[1] || '');
  const envLocale = String(process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '');
  if (envLocale) return /^zh/i.test(envLocale);
  try {
    return /^zh/i.test(Intl.DateTimeFormat().resolvedOptions().locale || '');
  } catch {
    return false;
  }
}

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
  const rawArgs = process.argv.slice(2);
  const zh = detectCliZh(rawArgs);
  const cleaned = [];
  for (let i = 0; i < rawArgs.length; i++) {
    if (rawArgs[i] === '--lang') {
      i += 1;
      continue;
    }
    if (/^--lang=/i.test(rawArgs[i])) continue;
    cleaned.push(rawArgs[i]);
  }
  const [cmd = 'help', ...rest] = cleaned;
  if (cmd === 'install') {
    const noLauncher = rest.includes('--no-launcher');
    const res = installPlugin({ setupLauncher: !noLauncher });
    if (zh) {
      console.log(`✅ Chat Annotator v${res.version} 已安装到：${res.pluginDir}`);
      console.log(`   用户数据目录（升级/重装永久保留）：${res.dataDir}`);
      if (res.launcher?.ok && res.launcher.launcherPath) {
        console.log(`   独立无损启动器已就绪（自动附带 --remote-debugging-port=0）：${res.launcher.launcherPath}`);
      } else if (res.launcher?.ok && res.launcher.patchedShortcuts?.length) {
        console.log(`   已为 ${res.launcher.patchedShortcuts.length} 个 Antigravity 快捷方式补全 --remote-debugging-port=0。`);
      }
      const cdpPort = readCdpPort();
      if (!cdpPort) {
        const diag = getCdpDiagnostics({ dataDir: res.dataDir, cdpPort: null });
        if (diag.cdpSetupHint) console.log(`   ℹ️ 当前尚未检测到 CDP 端口 — ${diag.cdpSetupHint}`);
      }
      console.log('   请在 Antigravity 的 Plugins Manager 中启用或重载 Chat Annotator。');
    } else {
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
    }
    return;
  }
  if (cmd === 'update') {
    const pluginDir = resolvePluginInstallDir();
    const updater = createUpdateService({ pluginRoot: pluginDir });
    const res = await updater.applyUpdate();
    if (!res.ok) {
      console.error(zh ? `❌ 更新失败：${res.error || res.message}` : `❌ Update failed: ${res.error || res.message}`);
      process.exitCode = 1;
      return;
    }
    if (res.updated) {
      if (zh) {
        console.log(`✅ Chat Annotator 已更新：v${res.fromVersion} → v${res.toVersion}（已通过 ${res.integrityAlgorithm} 校验）`);
        console.log('   Antigravity 将自动热重载后台守护进程。');
      } else {
        console.log(`✅ Updated Chat Annotator: v${res.fromVersion} → v${res.toVersion} (verified via ${res.integrityAlgorithm})`);
        console.log('   Antigravity will automatically reload the sidecar daemon.');
      }
    } else {
      console.log(
        zh
          ? `ℹ️ ${res.message || `已是最新版本 (v${res.currentVersion})`}`
          : `ℹ️ ${res.message || `Already up to date (v${res.currentVersion})`}`
      );
    }
    return;
  }
  if (cmd === 'uninstall') {
    const purgeData = rest.includes('--purge-data');
    const res = uninstallPlugin({ purgeData, cleanupLauncher: true });
    if (zh) {
      console.log(`✅ 已移除插件目录：${res.removedPluginDir}`);
      if (res.launcherRemoved) console.log('   已清理独立启动器与快捷方式调试参数。');
      if (res.purgedData) console.log('⚠️ 用户数据目录已一并删除（--purge-data）。');
      else console.log(`💾 全部用户标注与偏好设置已完整保留在：${res.preservedDataDir}`);
    } else {
      console.log(`✅ Removed plugin directory: ${res.removedPluginDir}`);
      if (res.launcherRemoved) console.log('   Cleaned up standalone Chat Annotator launcher / shortcut flag.');
      if (res.purgedData) console.log('⚠️ User data directory was also removed (--purge-data).');
      else console.log(`💾 User annotations & settings preserved at: ${res.preservedDataDir}`);
    }
    return;
  }
  if (cmd === 'backup') {
    const store = createAnnotationStore();
    const snap = store.createBackupSnapshot();
    const outPath = path.resolve(rest[0] || `chat-annotator-backup-${new Date().toISOString().slice(0, 10)}.json`);
    writeJsonAtomicSync(outPath, snap, { keepBackup: false });
    console.log(
      zh
        ? `✅ 已导出 ${snap.conversations.length} 个会话与偏好设置至：${outPath}`
        : `✅ Exported ${snap.conversations.length} conversations + settings to: ${outPath}`
    );
    return;
  }
  if (cmd === 'doctor') {
    console.log(JSON.stringify(runDoctor(), null, 2));
    return;
  }

  console.log(
    zh
      ? `Antigravity Chat Annotator CLI（中英双语）

用法：
  npx antigravity-chat-annotator install [--no-launcher] 安装插件与独立 CDP 启动入口（~/.gemini/config/plugins/chat-annotator）
  npx antigravity-chat-annotator update                  检查 npm 新版、校验 SHA-512 完整性并安全原子升级
  npx antigravity-chat-annotator uninstall [--purge-data] 卸载插件（默认保留全部用户数据，加 --purge-data 一并删除）
  npx antigravity-chat-annotator backup [file.json]      导出全量高亮、评论与设置 JSON 备份
  npx antigravity-chat-annotator doctor                  诊断安装状态、数据完整性、CDP 端口与守护进程
  可附加 --lang en | --lang zh 手动指定输出语言。`
      : `Antigravity Chat Annotator CLI (English / 简体中文)

Usage:
  npx antigravity-chat-annotator install [--no-launcher] Install plugin + standalone CDP launcher (~/.gemini/config/plugins/chat-annotator)
  npx antigravity-chat-annotator update                 Check npm registry, verify SHA-512 integrity, and upgrade safely
  npx antigravity-chat-annotator uninstall [--purge-data] Remove plugin (preserves user data unless --purge-data)
  npx antigravity-chat-annotator backup [file.json]     Export full JSON backup of annotations & settings
  npx antigravity-chat-annotator doctor                 Inspect installation, data integrity, CDP port, and daemon health
  Pass --lang en | --lang zh to override CLI output language.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`Error: ${err?.message || err}`);
    process.exit(1);
  });
}
