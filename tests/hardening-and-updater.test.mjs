import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAnnotationStore } from '../src/store.mjs';
import { resolvePortFileCandidates } from '../src/cdp-client.mjs';
import {
  compareSemver,
  isTrustedUpdateUrl,
  verifyBufferIntegrity,
  isUnsafeTarEntry,
  applyVerifiedTarball,
  createUpdateService,
} from '../src/updater.mjs';
import { installPlugin, uninstallPlugin, runDoctor } from '../bin/cli.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('store resilience: settings.json persistence, .bak recovery on corrupt conv file, index.json auto-rebuild, stale lock reaping, and full backup snapshot', () => {
  const dir = mkTmp('chat-ann-hardening-');
  try {
    const store = createAnnotationStore({ dataDir: dir });

    // 1. Settings persist outside plugin folder (immune to port changes & upgrades)
    const initial = store.getSettings();
    assert.equal(initial._persisted, false);
    assert.equal(initial.language, 'auto', 'default language must be auto');
    assert.equal(initial.autoHighlight, false, 'default mode must be non-intrusive Quick-Mark (autoHighlight=false)');
    assert.equal(initial.defaultStyle, 'marker');
    assert.equal(initial.updateMode, 'auto', 'v2.0.0 default updateMode must be auto');

    // Legacy v1.8 settings.json with unpicked autoHighlight=true & updateMode=notify migrates cleanly to Quick-Mark + auto update
    fs.writeFileSync(
      path.join(dir, 'settings.json'),
      JSON.stringify({ schemaVersion: 1, autoHighlight: true, defaultColor: 'amber', defaultStyle: 'marker', updateMode: 'notify' }),
      'utf8'
    );
    const migrated = store.getSettings();
    assert.equal(migrated.autoHighlight, false, 'legacy unpicked autoHighlight=true must migrate to Quick-Mark default');
    assert.equal(migrated.updateMode, 'auto', 'legacy unpicked updateMode=notify must migrate to auto default');

    const saved = store.saveSettings({
      language: 'en',
      autoHighlight: true,
      autoModeUserPicked: true,
      defaultStyle: 'watercolor',
      defaultColor: 'sage',
      updateMode: 'notify',
      updateModeUserPicked: true,
      styleUserPicked: true,
    });
    assert.equal(saved._persisted, true);
    assert.equal(saved.language, 'en');
    assert.equal(saved.autoHighlight, true, 'explicit user autoHighlight=true pick must be preserved');
    assert.equal(saved.defaultStyle, 'watercolor');
    assert.equal(saved.defaultColor, 'sage');
    assert.equal(saved.updateMode, 'notify', 'explicit user updateMode=notify pick must be preserved');

    // Fresh store instance reads persisted settings cleanly
    const store2 = createAnnotationStore({ dataDir: dir });
    const reloaded = store2.getSettings();
    assert.equal(reloaded._persisted, true);
    assert.equal(reloaded.language, 'en');
    assert.equal(reloaded.defaultStyle, 'watercolor');
    assert.equal(reloaded.updateMode, 'notify');

    // 2. Create 2 annotations so primary + .bak both exist
    const cid = 'conv-resilience-01';
    const a1 = store2.createAnnotation({
      conversationId: cid,
      conversationTitle: '韧性验证会话',
      projectId: 'proj-res',
      projectName: 'ResApp',
      color: 'amber',
      anchor: { exact: '第一条需要耐受断电的标注' },
    });
    store2.createAnnotation({
      conversationId: cid,
      color: 'cobalt',
      anchor: { exact: '第二条标注触发主文件与 bak 轮转' },
    });

    // Corrupt primary conversation JSON (simulate power loss / truncated write)
    const convFile = path.join(dir, 'conversations', `${cid}.json`);
    fs.writeFileSync(convFile, '{"broken_json": [', 'utf8');

    // Store MUST auto-recover from .bak AND quarantine the corrupt file!
    const recovered = store2.listAnnotations(cid);
    assert.equal(recovered.total, 1, 'must recover previous valid .bak state instead of losing all data');
    assert.equal(recovered.annotations[0].id, a1.annotation.id);
    const corruptFiles = fs.readdirSync(path.join(dir, 'corrupted'));
    assert.ok(corruptFiles.length >= 1, 'corrupt primary file should be quarantined for inspection');

    // 3. Corrupt index.json -> auto-rebuilds from conversations/*.json!
    fs.writeFileSync(path.join(dir, 'index.json'), 'CORRUPT!!!', 'utf8');
    try { fs.unlinkSync(path.join(dir, 'index.json.bak')); } catch {}
    const rebuiltConvs = store2.listConversations();
    assert.equal(rebuiltConvs.length, 1, 'index.json must auto-rebuild from conversations/*.json');
    assert.equal(rebuiltConvs[0].conversationId, cid);

    // 4. Stale lock held by dead PID is reaped cleanly without deadlock
    fs.writeFileSync(path.join(dir, '.store.lock'), JSON.stringify({ pid: 9999999, ts: Date.now() - 30000 }), 'utf8');
    store2.addComment({ conversationId: cid, annotationId: a1.annotation.id, body: '陈旧锁自动回收写入成功' });
    assert.equal(store2.listAnnotations(cid).annotations[0].comments.length, 1);

    // 5. Full backup snapshot includes both settings and conversations
    const snap = store2.createBackupSnapshot();
    assert.equal(snap.settings.defaultStyle, 'watercolor');
    assert.equal(snap.conversations.length, 1);
    assert.equal(snap.conversations[0].annotations[0].comments[0].body, '陈旧锁自动回收写入成功');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('updater security: SemVer compare, HTTPS trusted-host allowlist, SHA-512 SRI integrity verify & tamper rejection, and tar traversal guard', () => {
  assert.equal(compareSemver('1.8.0', '1.7.3'), 1);
  assert.equal(compareSemver('1.8.0', '1.8.0'), 0);
  assert.equal(compareSemver('1.8.0-beta.1', '1.8.0'), -1);
  assert.equal(compareSemver('2.0.0', '1.9.9'), 1);

  assert.equal(isTrustedUpdateUrl('https://registry.npmjs.org/chat-annotator/latest'), true);
  assert.equal(isTrustedUpdateUrl('https://api.github.com/repos/example/chat-annotator/releases/latest'), true);
  assert.equal(isTrustedUpdateUrl('http://registry.npmjs.org/chat-annotator/latest'), false, 'must reject HTTP');
  assert.equal(isTrustedUpdateUrl('https://evil.example.com/pkg.tgz'), false, 'must reject untrusted host');
  assert.equal(isTrustedUpdateUrl('https://user:pass@registry.npmjs.org/pkg.tgz'), false, 'must reject embedded credentials');
  assert.equal(isTrustedUpdateUrl('https://registry.npmjs.org:8443/pkg.tgz'), false, 'must reject non-443 port');

  const payload = Buffer.from('chat-annotator-verified-tarball-bytes', 'utf8');
  const goodSri = 'sha512-' + crypto.createHash('sha512').update(payload).digest('base64');
  const badSri = 'sha512-' + crypto.createHash('sha512').update('tampered').digest('base64');
  assert.equal(verifyBufferIntegrity(payload, { integrity: goodSri }).ok, true);
  assert.equal(verifyBufferIntegrity(payload, { integrity: badSri }).ok, false);
  assert.equal(verifyBufferIntegrity(payload, {}).ok, false, 'fail-closed when digest missing');

  assert.equal(isUnsafeTarEntry('package/plugin.json'), false);
  assert.equal(isUnsafeTarEntry('../evil.js'), true);
  assert.equal(isUnsafeTarEntry('package/../../etc/passwd'), true);
  assert.equal(isUnsafeTarEntry('/etc/passwd'), true);
  assert.equal(isUnsafeTarEntry('C:\\Windows\\system32\\cmd.exe'), true);
});

test('end-to-end npm tarball update + CLI install/uninstall strictly preserve user data dir', async () => {
  const work = mkTmp('chat-ann-upd-e2e-');
  const pluginDir = path.join(work, 'plugins', 'chat-annotator');
  const dataDir = path.join(work, 'chat-annotator-data');
  const stageSrc = path.join(work, 'release-pkg', 'package');

  try {
    // 1. Install current plugin + seed user annotations & settings into isolated dataDir
    const inst = installPlugin({ sourceDir: PLUGIN_ROOT, targetDir: pluginDir });
    assert.equal(inst.ok, true);
    const store = createAnnotationStore({ dataDir });
    store.saveSettings({ defaultStyle: 'underline', styleUserPicked: true });
    store.createAnnotation({
      conversationId: 'conv-keep-me',
      color: 'amber',
      anchor: { exact: '升级和重装绝对不能删除我的标注数据' },
      comment: '永久保留测试',
    });

    // 2. Build a real .tgz release tarball bumped to version 9.9.9
    installPlugin({ sourceDir: PLUGIN_ROOT, targetDir: stageSrc });
    const nextPlugin = JSON.parse(fs.readFileSync(path.join(stageSrc, 'plugin.json'), 'utf8'));
    nextPlugin.version = '9.9.9';
    fs.writeFileSync(path.join(stageSrc, 'plugin.json'), JSON.stringify(nextPlugin, null, 2));
    const nextPkg = JSON.parse(fs.readFileSync(path.join(stageSrc, 'package.json'), 'utf8'));
    nextPkg.version = '9.9.9';
    nextPkg.private = false;
    fs.writeFileSync(path.join(stageSrc, 'package.json'), JSON.stringify(nextPkg, null, 2));

    const tgzFile = path.join(work, 'chat-annotator-9.9.9.tgz');
    const tarBin = process.platform === 'win32' ? 'tar.exe' : 'tar';
    execFileSync(tarBin, ['-czf', tgzFile, '-C', path.join(work, 'release-pkg'), 'package']);
    const tgzBuf = fs.readFileSync(tgzFile);
    const sri = 'sha512-' + crypto.createHash('sha512').update(tgzBuf).digest('base64');

    // Mark installed pluginDir package.json as public to exercise full npm update flow
    const curPkg = JSON.parse(fs.readFileSync(path.join(pluginDir, 'package.json'), 'utf8'));
    curPkg.private = false;
    fs.writeFileSync(path.join(pluginDir, 'package.json'), JSON.stringify(curPkg, null, 2));

    const pkgName = curPkg.name || 'antigravity-chat-annotator';
    const mockFetch = async (url) => {
      if (url.endsWith('/latest')) {
        const body = JSON.stringify({
          name: pkgName,
          version: '9.9.9',
          dist: {
            tarball: `https://registry.npmjs.org/${pkgName}/-/${pkgName}-9.9.9.tgz`,
            integrity: sri,
          },
        });
        return { ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => Buffer.from(body) };
      }
      return { ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => tgzBuf };
    };

    const updater = createUpdateService({ pluginRoot: pluginDir, dataDir, fetchImpl: mockFetch });
    const res = await updater.applyUpdate();
    assert.equal(res.ok, true);
    assert.equal(res.updated, true);
    assert.equal(res.toVersion, '9.9.9');
    assert.equal(res.integrityAlgorithm, 'sha512');

    // Verify upgraded plugin version AND untouched user data + settings!
    const afterPlugin = JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8'));
    assert.equal(afterPlugin.version, '9.9.9');
    const docReport = runDoctor({ pluginDir, dataDir });
    assert.equal(docReport.version, '9.9.9');
    assert.equal(docReport.annotations, 1);
    assert.equal(docReport.comments, 1);
    assert.equal(docReport.settingsPersisted, true);

    // 3. Uninstall plugin WITHOUT --purge-data MUST preserve user data!
    const uninst = uninstallPlugin({ targetDir: pluginDir, dataDir, purgeData: false });
    assert.equal(uninst.ok, true);
    assert.equal(fs.existsSync(pluginDir), false);
    assert.equal(fs.existsSync(dataDir), true);
    assert.equal(createAnnotationStore({ dataDir }).listAnnotations('conv-keep-me').total, 1);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('Windows compatibility: mcp_config.json uses cross-platform node command and CDP discovers Roaming & Local AppData', () => {
  const mcpCfg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'mcp_config.json'), 'utf8'));
  assert.equal(mcpCfg.mcpServers['chat-annotator'].command, 'node', 'mcp_config.json must invoke node directly without /bin/bash');
  assert.deepEqual(mcpCfg.mcpServers['chat-annotator'].args, ['${PLUGIN_ROOT}/src/mcp-server.mjs']);

  const winCands = resolvePortFileCandidates('win32', {
    APPDATA: 'C:\\RoamingMock',
    LOCALAPPDATA: 'C:\\LocalMock',
  });
  assert.equal(winCands.length, 4);
  assert.ok(winCands.some((p) => p.includes('RoamingMock') && p.endsWith('DevToolsActivePort')));
  assert.ok(winCands.some((p) => p.includes('LocalMock') && p.endsWith('DevToolsActivePort')));
});
