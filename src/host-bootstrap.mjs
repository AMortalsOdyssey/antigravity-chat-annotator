// Cross-platform zero-friction cold-start onboarding for Chat Annotator (zero external dependencies).
// Enables standalone users (without Obsidian Prism) to launch Antigravity with --remote-debugging-port=0:
//   - macOS: non-invasive wrapper app ~/Applications/Antigravity (Chat Annotator).app (never alters official app signature)
//   - Windows: idempotently maintains --remote-debugging-port=0 on Desktop / Start Menu Antigravity.lnk shortcuts
//   - Linux: creates ~/.local/share/applications/antigravity-chat-annotator.desktop
//   - Daemon: detects bare Antigravity instances (missing CDP flag) and shows at most one polite relaunch prompt per host PID,
//     automatically deferring if Obsidian Prism's daemon is active so two plugins never double-prompt.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { readCdpPort } from './cdp-client.mjs';
import { resolveDataDir } from './store.mjs';

export const CDP_FLAG = '--remote-debugging-port=0';
export const MAC_WRAPPER_NAME = 'Antigravity (Chat Annotator).app';
export const LINUX_DESKTOP_NAME = 'antigravity-chat-annotator.desktop';

function defaultRunCmd(file, args = [], opts = {}) {
  return execFileSync(file, args, {
    encoding: 'utf8',
    timeout: opts.timeout ?? 6000,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    ...opts,
  });
}

function encodePowerShell(script) {
  return Buffer.from(String(script), 'utf16le').toString('base64');
}

function isPidAlive(pid, killFn = process.kill) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    killFn(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

export function isZhLocale(env = process.env) {
  const raw = String(env.LC_ALL || env.LC_MESSAGES || env.LANG || '').toLowerCase();
  if (raw.startsWith('zh')) return true;
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale || '';
    return loc.toLowerCase().startsWith('zh');
  } catch {
    return false;
  }
}

export function findAntigravityApp({ platform = process.platform, homeDir = os.homedir(), env = process.env, existsSync = fs.existsSync } = {}) {
  if (platform === 'darwin') {
    const candidates = ['/Applications/Antigravity.app', path.join(homeDir, 'Applications', 'Antigravity.app')];
    for (const c of candidates) {
      if (existsSync(c)) return c;
    }
    return '/Applications/Antigravity.app';
  }
  if (platform === 'win32') {
    const localApp = env.LOCALAPPDATA || path.join(homeDir, 'AppData', 'Local');
    const progFiles = env.ProgramFiles || 'C:\\Program Files';
    const candidates = [
      path.join(localApp, 'Programs', 'Antigravity', 'Antigravity.exe'),
      path.join(localApp, 'Antigravity', 'Antigravity.exe'),
      path.join(progFiles, 'Antigravity', 'Antigravity.exe'),
    ];
    for (const c of candidates) {
      if (existsSync(c)) return c;
    }
    return candidates[0];
  }
  const candidates = ['/usr/bin/antigravity', '/usr/local/bin/antigravity', '/opt/Antigravity/antigravity', path.join(homeDir, '.local', 'bin', 'antigravity')];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return 'antigravity';
}

function launcherStatePath(dataDir) {
  return path.join(resolveDataDir(dataDir), '.launcher-state.json');
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeJsonSafe(filePath, obj) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(filePath, `${JSON.stringify(obj, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  } catch {}
}

function buildMacWrapperScript(targetApp) {
  const escapedApp = String(targetApp).replace(/"/g, '\\"');
  return `#!/bin/bash
set -euo pipefail
TARGET_APP="${escapedApp}"
if [ ! -d "$TARGET_APP" ]; then
  TARGET_APP="/Applications/Antigravity.app"
fi
unset ELECTRON_RUN_AS_NODE

HAS_PORT=0
HOST_RUNNING=0
while IFS= read -r line; do
  case "$line" in
    *"Antigravity.app/Contents/MacOS/Antigravity"*)
      HOST_RUNNING=1
      case "$line" in
        *"--remote-debugging-port"*) HAS_PORT=1 ;;
      esac
      ;;
  esac
done < <(ps -eo command= 2>/dev/null || true)

if [ "$HOST_RUNNING" -eq 1 ] && [ "$HAS_PORT" -eq 0 ]; then
  /usr/bin/osascript -e 'tell application "Antigravity" to quit' >/dev/null 2>&1 || true
  for _ in $(seq 1 30); do
    if ! pgrep -f "Antigravity.app/Contents/MacOS/Antigravity" >/dev/null 2>&1; then
      break
    fi
    sleep 0.25
  done
fi

exec /usr/bin/open -na "$TARGET_APP" --args ${CDP_FLAG} "$@"
`;
}

function buildMacInfoPlist(hasIcon) {
  const iconEntry = hasIcon ? '  <key>CFBundleIconFile</key>\n  <string>AppIcon</string>\n' : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Antigravity (Chat Annotator)</string>
  <key>CFBundleDisplayName</key>
  <string>Antigravity (Chat Annotator)</string>
  <key>CFBundleIdentifier</key>
  <string>io.github.amortalsodyssey.chat-annotator.launcher</string>
  <key>CFBundleVersion</key>
  <string>1.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>launch</string>
  <key>LSUIElement</key>
  <true/>
${iconEntry}</dict>
</plist>
`;
}

export function setupHostLauncher({
  dataDir = null,
  homeDir = os.homedir(),
  platform = process.platform,
  env = process.env,
  runCmd = defaultRunCmd,
} = {}) {
  const resolvedDataDir = resolveDataDir(dataDir);
  const stateFile = launcherStatePath(resolvedDataDir);

  if (platform === 'darwin') {
    const targetApp = findAntigravityApp({ platform, homeDir, env });
    const wrapperDir = path.join(homeDir, 'Applications', MAC_WRAPPER_NAME);
    const macosDir = path.join(wrapperDir, 'Contents', 'MacOS');
    const resDir = path.join(wrapperDir, 'Contents', 'Resources');
    fs.mkdirSync(macosDir, { recursive: true, mode: 0o755 });
    fs.mkdirSync(resDir, { recursive: true, mode: 0o755 });

    let hasIcon = false;
    try {
      const srcRes = path.join(targetApp, 'Contents', 'Resources');
      if (fs.existsSync(srcRes)) {
        const icns = fs.readdirSync(srcRes).find((f) => f.endsWith('.icns'));
        if (icns) {
          fs.copyFileSync(path.join(srcRes, icns), path.join(resDir, 'AppIcon.icns'));
          hasIcon = true;
        }
      }
    } catch {}

    const launchPath = path.join(macosDir, 'launch');
    fs.writeFileSync(launchPath, buildMacWrapperScript(targetApp), { encoding: 'utf8', mode: 0o755 });
    fs.chmodSync(launchPath, 0o755);
    fs.writeFileSync(path.join(wrapperDir, 'Contents', 'Info.plist'), buildMacInfoPlist(hasIcon), {
      encoding: 'utf8',
      mode: 0o644,
    });

    const state = { platform, kind: 'macos-wrapper', launcherPath: wrapperDir, targetApp, updatedAt: new Date().toISOString() };
    writeJsonSafe(stateFile, state);
    return { ok: true, ...state };
  }

  if (platform === 'win32') {
    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$wsh = New-Object -ComObject WScript.Shell
$roots = @(
  [Environment]::GetFolderPath('Desktop'),
  [Environment]::GetFolderPath('Programs'),
  (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')
) | Where-Object { $_ -and (Test-Path $_) }
$updated = @()
foreach ($r in $roots) {
  Get-ChildItem -Path $r -Filter '*Antigravity*.lnk' -Recurse -Depth 2 -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $sc = $wsh.CreateShortcut($_.FullName)
      if ($sc.TargetPath -match 'Antigravity\\.exe$') {
        $argsStr = [string]$sc.Arguments
        if ($argsStr -notmatch '--remote-debugging-port') {
          $sc.Arguments = (($argsStr.Trim() + ' ${CDP_FLAG}').Trim())
          $sc.Save()
          $updated += $_.FullName
        }
      }
    } catch {}
  }
}
$updated | ConvertTo-Json -Compress
`;
    let patchedShortcuts = [];
    try {
      const out = String(
        runCmd('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(psScript)], {
          timeout: 12_000,
        }) || ''
      ).trim();
      if (out) {
        const parsed = JSON.parse(out);
        patchedShortcuts = Array.isArray(parsed) ? parsed : typeof parsed === 'string' ? [parsed] : [];
      }
    } catch (err) {
      return { ok: false, platform, kind: 'windows-shortcuts', error: err?.message || String(err), patchedShortcuts: [] };
    }
    const prev = readJsonSafe(stateFile);
    const merged = Array.from(new Set([...(Array.isArray(prev?.patchedShortcuts) ? prev.patchedShortcuts : []), ...patchedShortcuts]));
    const state = { platform, kind: 'windows-shortcuts', patchedShortcuts: merged, updatedAt: new Date().toISOString() };
    writeJsonSafe(stateFile, state);
    return { ok: true, ...state };
  }

  // Linux .desktop entry
  const targetBin = findAntigravityApp({ platform, homeDir, env });
  const appsDir = path.join(homeDir, '.local', 'share', 'applications');
  fs.mkdirSync(appsDir, { recursive: true, mode: 0o755 });
  const desktopPath = path.join(appsDir, LINUX_DESKTOP_NAME);
  const desktopBody = `[Desktop Entry]
Type=Application
Name=Antigravity (Chat Annotator)
Comment=Launch Antigravity with Chat Annotator local CDP bridge (${CDP_FLAG})
Exec="${targetBin}" ${CDP_FLAG} %U
Icon=antigravity
Terminal=false
Categories=Development;Utility;
`;
  fs.writeFileSync(desktopPath, desktopBody, { encoding: 'utf8', mode: 0o644 });
  const state = { platform, kind: 'linux-desktop', launcherPath: desktopPath, targetBin, updatedAt: new Date().toISOString() };
  writeJsonSafe(stateFile, state);
  return { ok: true, ...state };
}

export function removeHostLauncher({
  dataDir = null,
  homeDir = os.homedir(),
  platform = process.platform,
  runCmd = defaultRunCmd,
} = {}) {
  const resolvedDataDir = resolveDataDir(dataDir);
  const stateFile = launcherStatePath(resolvedDataDir);
  const state = readJsonSafe(stateFile);
  let removed = false;

  if (platform === 'darwin') {
    const wrapperDir = state?.launcherPath || path.join(homeDir, 'Applications', MAC_WRAPPER_NAME);
    if (fs.existsSync(wrapperDir)) {
      fs.rmSync(wrapperDir, { recursive: true, force: true });
      removed = true;
    }
  } else if (platform === 'win32') {
    const shortcuts = Array.isArray(state?.patchedShortcuts) ? state.patchedShortcuts : [];
    if (shortcuts.length > 0) {
      const jsonList = JSON.stringify(shortcuts);
      const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$wsh = New-Object -ComObject WScript.Shell
$items = '${jsonList.replace(/'/g, "''")}' | ConvertFrom-Json
foreach ($p in $items) {
  if (Test-Path $p) {
    try {
      $sc = $wsh.CreateShortcut($p)
      $sc.Arguments = (([string]$sc.Arguments) -replace '(?i)(?:^|\\s)--remote-debugging-port=0(?=\\s|$)', ' ').Trim()
      $sc.Save()
    } catch {}
  }
}
`;
      try {
        runCmd('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(psScript)], {
          timeout: 12_000,
        });
        removed = true;
      } catch {}
    }
  } else {
    const desktopPath = state?.launcherPath || path.join(homeDir, '.local', 'share', 'applications', LINUX_DESKTOP_NAME);
    if (fs.existsSync(desktopPath)) {
      fs.unlinkSync(desktopPath);
      removed = true;
    }
  }

  try {
    if (fs.existsSync(stateFile)) fs.unlinkSync(stateFile);
  } catch {}
  return { ok: true, removed };
}

export function isObsidianPrismDaemonActive({
  homeDir = os.homedir(),
  existsSync = fs.existsSync,
  readFileSync = fs.readFileSync,
  killFn = process.kill,
} = {}) {
  try {
    const pidFile = path.join(homeDir, '.gemini', 'config', 'plugins', 'obsidian-prism', '.daemon.pid');
    if (!existsSync(pidFile)) return false;
    const raw = String(readFileSync(pidFile, 'utf8') || '').trim();
    if (!raw) return false;
    const pid = raw.startsWith('{') ? Number(JSON.parse(raw)?.pid) : parseInt(raw, 10);
    return isPidAlive(pid, killFn);
  } catch {
    return false;
  }
}

export function detectBareAntigravityHost({ platform = process.platform, runCmd = defaultRunCmd } = {}) {
  try {
    if (platform === 'darwin' || platform === 'linux') {
      const out = String(runCmd('ps', ['-eo', 'pid=,command='], { timeout: 3000 }) || '');
      const lines = out.split(/\r?\n/);
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        const m = line.match(/^(\d+)\s+(.+)$/);
        if (!m) continue;
        const pid = Number(m[1]);
        const cmd = m[2];
        const isMainMac =
          platform === 'darwin' &&
          cmd.includes('/Antigravity.app/Contents/MacOS/Antigravity') &&
          !cmd.includes('Helper') &&
          !cmd.includes('--type=');
        const isMainLinux =
          platform === 'linux' &&
          /(?:^|\/)antigravity(?:\s|$)/i.test(cmd) &&
          !cmd.includes('--type=') &&
          !cmd.includes('chat-annotator') &&
          !cmd.includes('node ');
        if (!isMainMac && !isMainLinux) continue;
        const hasCdpFlag = /--remote-debugging-port(?:=|\s+)\d+/i.test(cmd);
        const exePath = cmd.split(/\s+--/)[0].trim();
        return { running: true, pid, hasCdpFlag, exePath };
      }
      return { running: false, pid: null, hasCdpFlag: false, exePath: '' };
    }

    if (platform === 'win32') {
      const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$procs = Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" | Where-Object { $_.CommandLine -and ($_.CommandLine -notmatch '--type=') }
$first = $procs | Select-Object -First 1 ProcessId,ExecutablePath,CommandLine
if ($first) { $first | ConvertTo-Json -Compress }
`;
      const out = String(
        runCmd('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(psScript)], {
          timeout: 5000,
        }) || ''
      ).trim();
      if (!out) return { running: false, pid: null, hasCdpFlag: false, exePath: '' };
      const parsed = JSON.parse(out);
      const cmd = String(parsed.CommandLine || '');
      return {
        running: true,
        pid: Number(parsed.ProcessId) || null,
        hasCdpFlag: /--remote-debugging-port(?:=|\s+)\d+/i.test(cmd),
        exePath: String(parsed.ExecutablePath || ''),
      };
    }
  } catch {}
  return { running: false, pid: null, hasCdpFlag: false, exePath: '' };
}

function defaultPromptRelaunch({ platform = process.platform, env = process.env, runCmd = defaultRunCmd } = {}) {
  const zh = isZhLocale(env);
  const title = 'Chat Annotator';
  const msg = zh
    ? '检测到 Antigravity 当前未使用本地调试桥接参数（--remote-debugging-port=0）启动，画布高亮与抽屉暂无法挂载。\\n\\n是否立即温和重启 Antigravity 以启用划词高亮？'
    : 'Antigravity is running without --remote-debugging-port=0, so canvas highlights cannot attach yet.\\n\\nGracefully relaunch Antigravity now to activate Chat Annotator?';
  const okBtn = zh ? '温和重启并启用' : 'Relaunch & Enable';
  const cancelBtn = zh ? '稍后再说' : 'Later';

  try {
    if (platform === 'darwin') {
      const script = `display dialog "${msg}" with title "${title}" buttons {"${cancelBtn}", "${okBtn}"} default button "${okBtn}" giving up after 60`;
      const out = String(runCmd('/usr/bin/osascript', ['-e', script], { timeout: 65_000 }) || '');
      return out.includes(`button returned:${okBtn}`);
    }
    if (platform === 'win32') {
      const psScript = `
Add-Type -AssemblyName PresentationFramework
$res = [System.Windows.MessageBox]::Show('${msg.replace(/\\n/g, '`n').replace(/'/g, "''")}', '${title}', 'YesNo', 'Information')
Write-Output $res
`;
      const out = String(
        runCmd('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(psScript)], {
          timeout: 65_000,
        }) || ''
      ).trim();
      return out === 'Yes';
    }
    // Linux: zenity optional
    runCmd('zenity', ['--question', `--title=${title}`, `--text=${msg.replace(/\\n/g, '\n')}`, `--ok-label=${okBtn}`, `--cancel-label=${cancelBtn}`], {
      timeout: 65_000,
    });
    return true;
  } catch {
    return false;
  }
}

function defaultRelaunchHost({ platform = process.platform, host = {}, homeDir = os.homedir(), env = process.env } = {}) {
  const cleanEnv = { ...env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;

  if (platform === 'darwin') {
    const appPath = host.exePath?.includes('.app/')
      ? `${host.exePath.split('.app/')[0]}.app`
      : findAntigravityApp({ platform, homeDir, env });
    const sh = `
/usr/bin/osascript -e 'tell application "Antigravity" to quit' >/dev/null 2>&1 || true
for _ in $(seq 1 32); do
  if ! pgrep -f "Antigravity.app/Contents/MacOS/Antigravity" >/dev/null 2>&1; then break; fi
  sleep 0.25
done
/usr/bin/open -na "${appPath.replace(/"/g, '\\"')}" --args ${CDP_FLAG}
`;
    const child = spawn('/bin/bash', ['-c', sh], { detached: true, stdio: 'ignore', env: cleanEnv });
    child.unref();
    return true;
  }
  if (platform === 'win32') {
    const exePath = host.exePath || findAntigravityApp({ platform, homeDir, env });
    const psScript = `
Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }
for ($i = 0; $i -lt 32; $i++) {
  if (-not (Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue)) { break }
  Start-Sleep -Milliseconds 250
}
Start-Process -FilePath '${exePath.replace(/'/g, "''")}' -ArgumentList '${CDP_FLAG}'
`;
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(psScript)],
      { detached: true, stdio: 'ignore', windowsHide: true, env: cleanEnv }
    );
    child.unref();
    return true;
  }
  const bin = host.exePath || findAntigravityApp({ platform, homeDir, env });
  const sh = `
kill -TERM ${Number(host.pid) || 0} 2>/dev/null || true
for _ in $(seq 1 24); do
  if ! kill -0 ${Number(host.pid) || 0} 2>/dev/null; then break; fi
  sleep 0.25
done
nohup "${bin.replace(/"/g, '\\"')}" ${CDP_FLAG} >/dev/null 2>&1 &
`;
  const child = spawn('/bin/sh', ['-c', sh], { detached: true, stdio: 'ignore', env: cleanEnv });
  child.unref();
  return true;
}

export function maybePromptBareHostRelaunch({
  dataDir = null,
  homeDir = os.homedir(),
  platform = process.platform,
  env = process.env,
  log = () => {},
  cdpPortReader = () => readCdpPort(),
  detectHostFn = () => detectBareAntigravityHost({ platform }),
  isPrismActiveFn = () => isObsidianPrismDaemonActive({ homeDir }),
  promptFn = () => defaultPromptRelaunch({ platform, env }),
  relaunchFn = (host) => defaultRelaunchHost({ platform, host, homeDir, env }),
} = {}) {
  if (env.CHAT_ANNOTATOR_NO_RELAUNCH_PROMPT === '1' || env.CI === 'true') {
    return { prompted: false, reason: 'disabled-by-env' };
  }
  if (cdpPortReader()) {
    return { prompted: false, reason: 'cdp-ready' };
  }
  if (isPrismActiveFn()) {
    return { prompted: false, reason: 'obsidian-prism-active' };
  }
  const host = detectHostFn();
  if (!host?.running) {
    return { prompted: false, reason: 'host-not-running' };
  }
  if (host.hasCdpFlag) {
    return { prompted: false, reason: 'host-has-flag' };
  }

  const stateFile = path.join(resolveDataDir(dataDir), '.relaunch-prompt-state.json');
  const prev = readJsonSafe(stateFile);
  if (prev && Number(prev.lastPromptedHostPid) === Number(host.pid)) {
    return { prompted: false, reason: 'already-prompted-for-pid', hostPid: host.pid };
  }

  writeJsonSafe(stateFile, {
    lastPromptedHostPid: host.pid,
    lastPromptedAt: new Date().toISOString(),
  });

  log(`[chat-annotator] detected bare Antigravity host (pid=${host.pid}) without ${CDP_FLAG}; prompting one-time relaunch`);
  const accepted = Boolean(promptFn(host));
  if (accepted) {
    log(`[chat-annotator] user approved relaunch with ${CDP_FLAG}`);
    relaunchFn(host);
    return { prompted: true, accepted: true, relaunched: true, hostPid: host.pid };
  }
  return { prompted: true, accepted: false, relaunched: false, hostPid: host.pid };
}

export function getCdpDiagnostics({
  dataDir = null,
  homeDir = os.homedir(),
  platform = process.platform,
  cdpPort = null,
  detectHostFn = () => detectBareAntigravityHost({ platform }),
} = {}) {
  const resolvedDataDir = resolveDataDir(dataDir);
  const state = readJsonSafe(launcherStatePath(resolvedDataDir));
  const launcherConfigured =
    platform === 'darwin'
      ? fs.existsSync(state?.launcherPath || path.join(homeDir, 'Applications', MAC_WRAPPER_NAME))
      : platform === 'win32'
        ? Boolean(state?.patchedShortcuts?.length)
        : fs.existsSync(state?.launcherPath || path.join(homeDir, '.local', 'share', 'applications', LINUX_DESKTOP_NAME));

  const host = cdpPort ? { running: true, pid: null, hasCdpFlag: true } : detectHostFn();
  const bareHostRunning = Boolean(!cdpPort && host.running && !host.hasCdpFlag);

  let cdpSetupHint = null;
  if (!cdpPort) {
    if (platform === 'darwin') {
      cdpSetupHint = `Launch via ~/Applications/${MAC_WRAPPER_NAME} or run: open -a "/Applications/Antigravity.app" --args ${CDP_FLAG}`;
    } else if (platform === 'win32') {
      cdpSetupHint = `Add ${CDP_FLAG} to your Antigravity shortcut Target, or run: npx antigravity-chat-annotator install`;
    } else {
      cdpSetupHint = `Launch Antigravity with: antigravity ${CDP_FLAG}`;
    }
  }

  return {
    launcherConfigured,
    launcherPath: state?.launcherPath || null,
    bareHostRunning,
    hostPid: host.pid || null,
    cdpSetupHint,
  };
}
