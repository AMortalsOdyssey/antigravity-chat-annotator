#!/usr/bin/env node
// Persistent sidecar daemon for Chat Annotator (managed automatically by Antigravity plugin lifecycle).
// PID lock & rolling logs live strictly inside user data dir (~/.gemini/config/chat-annotator-data/),
// so upgrading or reinstalling the plugin NEVER breaks single-instance protection or deletes user data.
import fs from 'node:fs';
import path from 'node:path';
import { createInjector } from '../../src/injector.mjs';
import { createHostConversationClient } from '../../src/host-conversations.mjs';
import { createDesktopPinManager } from '../../src/desktop-pin.mjs';
import { maybePromptBareHostRelaunch } from '../../src/host-bootstrap.mjs';
import { resolveDataDir } from '../../src/store.mjs';
import { createUpdateService, CHECK_TTL_MS } from '../../src/updater.mjs';

const DATA_DIR = resolveDataDir();
const PID_FILE = path.join(DATA_DIR, '.daemon.pid');
const MAX_LOG_BYTES = 128 * 1024;

function createLogger() {
  const logPath = path.join(DATA_DIR, 'daemon.log');
  return (msg) => {
    const line = `[${new Date().toISOString()}] ${String(msg)}\n`;
    try {
      process.stderr.write(line);
    } catch {}
    try {
      fs.mkdirSync(path.dirname(logPath), { recursive: true, mode: 0o700 });
      try {
        const st = fs.statSync(logPath);
        if (st.size > MAX_LOG_BYTES) {
          const tail = fs.readFileSync(logPath, 'utf8').slice(-Math.floor(MAX_LOG_BYTES / 2));
          fs.writeFileSync(logPath, tail, { encoding: 'utf8', mode: 0o600 });
        }
      } catch {}
      fs.appendFileSync(logPath, line, { encoding: 'utf8', mode: 0o600 });
    } catch {}
  };
}

const log = createLogger();

// Crash resilience: log transient unexpected errors without leaving stale lockfiles
process.on('unhandledRejection', (reason) => {
  log(`[chat-annotator] unhandledRejection: ${reason?.stack || reason}`);
});
process.on('uncaughtException', (err) => {
  log(`[chat-annotator] uncaughtException: ${err?.stack || err}`);
});

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function acquirePidLock() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    if (fs.existsSync(PID_FILE)) {
      const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
      const prev = raw.startsWith('{') ? JSON.parse(raw)?.pid : parseInt(raw, 10);
      if (Number.isInteger(prev) && prev !== process.pid && isPidAlive(prev)) {
        return false;
      }
    }
  } catch {}
  try {
    fs.writeFileSync(PID_FILE, JSON.stringify({ pid: process.pid, startedAt: Date.now() }), { mode: 0o600 });
  } catch {}
  return true;
}

function releasePidLock() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
      const prev = raw.startsWith('{') ? JSON.parse(raw)?.pid : parseInt(raw, 10);
      if (prev === process.pid) fs.unlinkSync(PID_FILE);
    }
  } catch {}
}

if (!acquirePidLock()) {
  log('[chat-annotator] another daemon instance is already active; standing by');
  const keep = setInterval(() => {
    if (acquirePidLock()) {
      clearInterval(keep);
      boot();
    }
  }, 15000);
  process.on('SIGTERM', () => {
    clearInterval(keep);
    process.exit(0);
  });
  process.on('SIGINT', () => {
    clearInterval(keep);
    process.exit(0);
  });
} else {
  boot();
}

function boot() {
  const updater = createUpdateService({ dataDir: DATA_DIR, log });
  const hostConversations = createHostConversationClient({ log });
  const desktopPin = createDesktopPinManager({ dataDir: DATA_DIR, log });
  desktopPin.cleanupStalePins();
  const injector = createInjector({ dataDir: DATA_DIR, updater, hostConversations, desktopPin, log });
  injector.start(3500);
  log(`[chat-annotator] daemon started (pid=${process.pid}, store=${injector.store.rootDir}, hostSync=${hostConversations.isConfigured()})`);

  // Standalone onboarding: if Antigravity was launched bare (without --remote-debugging-port=0) and Obsidian Prism is not active,
  // offer a single polite one-time relaunch prompt per host PID so new users get zero-friction canvas highlights.
  const runBareHostCheck = () => {
    try {
      maybePromptBareHostRelaunch({ dataDir: DATA_DIR, log });
    } catch (err) {
      log(`[chat-annotator] bare-host check skipped: ${err?.message || err}`);
    }
  };
  const initialBareHostTimer = setTimeout(runBareHostCheck, 6_000);
  initialBareHostTimer.unref?.();
  const periodicBareHostTimer = setInterval(runBareHostCheck, 45_000);
  periodicBareHostTimer.unref?.();

  // Background fail-safe sync of archived/deleted host conversations + updated titles
  const runHostStatusSync = async () => {
    try {
      if (!hostConversations.isConfigured()) return;
      const res = await hostConversations.syncIntoStore(injector.store, { force: true });
      if (res?.updatedCount > 0) {
        log(`[chat-annotator] synced ${res.updatedCount} conversation lifecycle status updates from host`);
      }
    } catch {}
  };
  const initialHostSyncTimer = setTimeout(runHostStatusSync, 4_000);
  initialHostSyncTimer.unref?.();
  const periodicHostSyncTimer = setInterval(runHostStatusSync, 5 * 60 * 1000);
  periodicHostSyncTimer.unref?.();

  // Background update check respecting user updateMode ('off' | 'notify' | 'auto')
  const runBackgroundUpdateCheck = async () => {
    try {
      const st = injector.store.getSettings();
      if (st.updateMode === 'off') return;
      const check = await updater.checkForUpdate({ force: false });
      if (check?.updateAvailable && st.updateMode === 'auto') {
        await updater.applyUpdate();
      }
    } catch (err) {
      log(`[chat-annotator] background update check skipped: ${err?.message || err}`);
    }
  };
  const initialUpdTimer = setTimeout(runBackgroundUpdateCheck, 15_000);
  initialUpdTimer.unref?.();
  const periodicUpdTimer = setInterval(runBackgroundUpdateCheck, CHECK_TTL_MS);
  periodicUpdTimer.unref?.();

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearTimeout(initialBareHostTimer);
    clearInterval(periodicBareHostTimer);
    clearTimeout(initialHostSyncTimer);
    clearInterval(periodicHostSyncTimer);
    clearTimeout(initialUpdTimer);
    clearInterval(periodicUpdTimer);
    log(`[chat-annotator] shutting down on ${signal}`);
    try {
      desktopPin.closeAll();
    } catch {}
    try {
      await injector.stop();
    } catch {}
    releasePidLock();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGHUP', () => shutdown('SIGHUP'));
  if (process.platform === 'win32') {
    process.on('SIGBREAK', () => shutdown('SIGBREAK'));
  }

  const heartbeat = setInterval(() => {}, 60000);
  process.on('exit', () => {
    clearInterval(heartbeat);
    releasePidLock();
  });
}
