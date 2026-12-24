#!/usr/bin/env node
// Release security, privacy, zero-dependency, and version-parity gate for Chat Annotator.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage']);
const TEXT_EXTS = new Set(['.js', '.mjs', '.cjs', '.json', '.css', '.md', '.sh', '.yml', '.yaml']);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else if (TEXT_EXTS.has(path.extname(ent.name))) out.push(full);
  }
  return out;
}

const errors = [];

// 1. JSON manifest validity + zero runtime dependencies + version parity
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin.json'), 'utf8'));
const mcpCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'mcp_config.json'), 'utf8'));
const sidecarCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'sidecars/daemon/sidecar.json'), 'utf8'));

if (!mcpCfg?.mcpServers?.['chat-annotator']) errors.push('mcp_config.json missing chat-annotator server');
if (!sidecarCfg?.command) errors.push('sidecars/daemon/sidecar.json missing command');
if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
  errors.push(`package.json must stay zero-runtime-dependency, found: ${Object.keys(pkg.dependencies).join(', ')}`);
}

const expectedVer = pkg.version;
if (plugin.version !== expectedVer) errors.push(`plugin.json version (${plugin.version}) != package.json (${expectedVer})`);

const injectorSrc = fs.readFileSync(path.join(ROOT, 'src/injector.mjs'), 'utf8');
const mcpSrc = fs.readFileSync(path.join(ROOT, 'src/mcp-server.mjs'), 'utf8');
const clientSrc = fs.readFileSync(path.join(ROOT, 'src/client/annotator-client.js'), 'utf8');
if (!injectorSrc.includes(`CLIENT_VERSION = '${expectedVer}'`)) errors.push('src/injector.mjs CLIENT_VERSION mismatch');
if (!mcpSrc.includes(`version: '${expectedVer}'`)) errors.push('src/mcp-server.mjs SERVER_INFO.version mismatch');
if (!clientSrc.includes(`BOOT.version || '${expectedVer}'`)) errors.push('src/client/annotator-client.js fallback version mismatch');

// 2. Privacy & security scan across all repo text files
const allFiles = walk(ROOT);
const PRIVACY_PATTERNS = [
  { name: 'hardcoded_macos_home', re: /\/Users\/[A-Za-z0-9._-]+\// },
  { name: 'hardcoded_linux_home', re: /\/home\/[A-Za-z0-9._-]+\// },
  { name: 'hardcoded_win_home', re: /[A-Z]:\\Users\\[A-Za-z0-9._-]+\\/ },
  { name: 'private_token_literal', re: /\b(?:ghp_[A-Za-z0-9]{20,}|npm_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})\b/ },
];

for (const fp of allFiles) {
  const rel = path.relative(ROOT, fp);
  if (rel === 'scripts/audit-release.mjs') continue;
  const content = fs.readFileSync(fp, 'utf8');
  for (const rule of PRIVACY_PATTERNS) {
    if (rule.re.test(content)) {
      errors.push(`[privacy:${rule.name}] found in ${rel}`);
    }
  }
  // Enforce zero innerHTML / eval / new Function in our own JS runtime under src/ (excluding bundled MCP App SDK html)
  if (rel.startsWith('src/') && !rel.endsWith('.html')) {
    if (/\.\s*innerHTML\s*=/.test(content)) errors.push(`[security:innerHTML] found in ${rel}`);
    if (/\beval\s*\(/.test(content)) errors.push(`[security:eval] found in ${rel}`);
    if (/\bnew\s+Function\s*\(/.test(content)) errors.push(`[security:new-Function] found in ${rel}`);
  }
}

if (errors.length > 0) {
  console.error('❌ Release audit failed:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(`✅ Release audit passed (v${expectedVer}, ${allFiles.length} files scanned, 0 leaks, 0 unsafe sinks, 0 runtime deps).`);
