// Cross-platform Always-On-Top Desktop Pin Manager for Chat Annotator (zero external dependencies).
// - macOS: native frameless NSPanel (NSFloatingWindowLevel + CanJoinAllSpaces) + WKWebView via built-in osascript JXA.
// - Windows: native frameless WPF Topmost Window with hardware BlurEffect + sharp RectangleGeometry focus cutout via built-in PowerShell.
// - Fallback (Linux / headless): signals client to render in-page draggable Spotlight Pin card.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MAX_PINNED_WINDOWS = 8;
export const MAX_PIN_PNG_BYTES = 4 * 1024 * 1024;
const MACOS_JXA_PATH = path.join(__dirname, 'native', 'pin-macos.jxa');
const WINDOWS_PS1_PATH = path.join(__dirname, 'native', 'pin-windows.ps1');

const PIN_PALETTE = Object.freeze({
  amber: { lightFill: 'rgba(245, 178, 38, 0.14)', darkFill: 'rgba(246, 194, 72, 0.16)', stroke: '#d98a16', darkStroke: '#f3b23a' },
  sage: { lightFill: 'rgba(34, 171, 118, 0.14)', darkFill: 'rgba(66, 208, 152, 0.16)', stroke: '#1a9464', darkStroke: '#38c993' },
  cobalt: { lightFill: 'rgba(56, 130, 246, 0.14)', darkFill: 'rgba(104, 168, 255, 0.16)', stroke: '#2b6ee0', darkStroke: '#62a3ff' },
  coral: { lightFill: 'rgba(232, 74, 102, 0.14)', darkFill: 'rgba(248, 118, 144, 0.16)', stroke: '#d43f5a', darkStroke: '#f56c85' },
});

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizePinPayload(raw = {}) {
  const width = Math.round(clampNum(raw.width, 220, 680, 420));
  const height = Math.round(clampNum(raw.height, 72, 460, 160));
  const color = PIN_PALETTE[raw.color] ? raw.color : 'amber';
  const theme = raw.theme === 'dark' ? 'dark' : 'light';
  const lang = raw.lang === 'en' ? 'en' : 'zh';
  const text = String(raw.text || '').slice(0, 4000);
  const comment = String(raw.comment || '').trim().slice(0, 800);
  const conversationTitle = String(raw.conversationTitle || '').trim().slice(0, 120);
  const pngBase64 = typeof raw.pngBase64 === 'string' && raw.pngBase64.length <= MAX_PIN_PNG_BYTES * 1.4 ? raw.pngBase64 : '';

  const focusRects = Array.isArray(raw.focusRects)
    ? raw.focusRects
        .slice(0, 48)
        .map((r) => {
          const x = clampNum(r?.x, 0, width, 0);
          const y = clampNum(r?.y, 0, height, 0);
          const w = clampNum(r?.width, 2, width, 0);
          const h = clampNum(r?.height, 4, height, 0);
          return w >= 2 && h >= 4 ? { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, width: Math.round(w * 10) / 10, height: Math.round(h * 10) / 10 } : null;
        })
        .filter(Boolean)
    : [];

  return {
    width,
    height,
    color,
    theme,
    lang,
    text,
    comment,
    conversationTitle,
    pngBase64,
    focusRects,
    screenX: Number.isFinite(Number(raw.screenX)) ? Math.round(Number(raw.screenX)) : null,
    screenY: Number.isFinite(Number(raw.screenY)) ? Math.round(Number(raw.screenY)) : null,
  };
}

/**
 * Generates a self-contained Retina Spotlight Pin HTML document.
 * Layer 1: softly Gaussian-blurred surrounding chat context.
 * Layer 2: razor-sharp <clipPath> spotlight cutout of highlighted words + delicate semantic frame.
 * Interactive hover bar: Focus / Clear / Text mode switch, Copy, Opacity, Close (Esc).
 */
export function buildPinCardHtml(rawPayload = {}) {
  const p = normalizePinPayload(rawPayload);
  const isDark = p.theme === 'dark';
  const isEn = p.lang === 'en';
  const pal = PIN_PALETTE[p.color] || PIN_PALETTE.amber;
  const strokeColor = isDark ? pal.darkStroke : pal.stroke;
  const fillColor = isDark ? pal.darkFill : pal.lightFill;
  const hasImage = Boolean(p.pngBase64);
  const hasFocus = p.focusRects.length > 0;

  const clipRectsSvg = p.focusRects
    .map((r) => {
      const rx = Math.max(0, r.x - 6);
      const ry = Math.max(0, r.y - 3);
      const rw = Math.min(p.width - rx, r.width + 12);
      const rh = Math.min(p.height - ry, r.height + 6);
      return `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="5" ry="5" />`;
    })
    .join('');

  const frameRectsSvg = p.focusRects
    .map((r) => {
      const rx = Math.max(0, r.x - 6);
      const ry = Math.max(0, r.y - 3);
      const rw = Math.min(p.width - rx, r.width + 12);
      const rh = Math.min(p.height - ry, r.height + 6);
      return `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="5" ry="5" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.25" stroke-opacity="0.76" />`;
    })
    .join('');

  const frostColor = isDark ? 'rgba(14, 16, 22, 0.34)' : 'rgba(255, 255, 255, 0.36)';
  const cardBg = isDark ? '#151821' : '#ffffff';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)';
  const textColor = isDark ? '#f3f4f6' : '#18181b';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const barBg = isDark ? 'rgba(24, 27, 36, 0.88)' : 'rgba(255, 255, 255, 0.92)';

  const labels = isEn
    ? { focus: 'Focus', clear: 'Clear', text: 'Text', copy: 'Copy', copied: 'Copied', close: 'Close (Esc)', opacityTip: 'Scroll to adjust opacity' }
    : { focus: '聚焦', clear: '原图', text: '文本', copy: '复制', copied: '已复制', close: '关闭 (Esc)', opacityTip: '滚轮可调透明度' };

  const initialMode = hasImage ? (hasFocus ? 'focus' : 'clear') : 'text';
  const imgHref = hasImage ? `data:image/png;base64,${p.pngBase64}` : '';
  const safeTextJson = JSON.stringify(p.text).replace(/</g, '\\u003c');
  const safeLabelsJson = JSON.stringify(labels).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'zh-CN'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Pinned Note</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
    user-select: none;
  }
  .pin-shell {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    border: 1.5px solid ${cardBorder};
    background: ${cardBg};
    overflow: hidden;
    cursor: grab;
  }
  .pin-shell:active { cursor: grabbing; }
  .pin-accent {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2.5px;
    background: ${strokeColor};
    opacity: 0.9;
    z-index: 6;
    pointer-events: none;
  }
  .pin-stage {
    position: relative;
    width: 100%;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: ${cardBg};
  }
  .pin-svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .pin-shell[data-mode="clear"] .pin-bg-blur {
    filter: none !important;
    opacity: 1 !important;
  }
  .pin-shell[data-mode="clear"] .pin-frost {
    opacity: 0 !important;
  }
  .pin-shell[data-mode="text"] .pin-svg {
    display: none;
  }
  .pin-text-view {
    display: none;
    width: 100%;
    height: 100%;
    padding: 18px 16px 14px;
    overflow-y: auto;
    color: ${textColor};
    font-size: 13.5px;
    line-height: 1.65;
    white-space: pre-wrap;
    word-break: break-word;
    user-select: text;
    cursor: text;
  }
  .pin-shell[data-mode="text"] .pin-text-view {
    display: block;
  }
  .pin-comment {
    padding: 8px 13px;
    border-top: 1px solid ${cardBorder};
    background: ${isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.03)'};
    color: ${textColor};
    font-size: 12px;
    line-height: 1.48;
    max-height: 76px;
    overflow-y: auto;
    word-break: break-word;
    flex-shrink: 0;
  }
  .pin-bar {
    position: absolute;
    top: 8px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 5px;
    border-radius: 999px;
    border: 1px solid ${cardBorder};
    background: ${barBg};
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16);
    opacity: 0;
    transform: translateY(-2px);
    transition: opacity 120ms ease, transform 120ms ease;
    z-index: 10;
  }
  .pin-shell:hover .pin-bar,
  .pin-bar:focus-within {
    opacity: 1;
    transform: translateY(0);
  }
  .pin-btn {
    border: none;
    background: transparent;
    color: ${textColor};
    height: 24px;
    padding: 0 8px;
    border-radius: 999px;
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
  }
  .pin-btn:hover { background: ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}; }
  .pin-btn[data-close="1"] { width: 24px; padding: 0; color: ${mutedColor}; }
  .pin-btn[data-close="1"]:hover { background: rgba(232, 74, 102, 0.18); color: #e84a66; }
  .pin-badge {
    position: absolute;
    left: 10px;
    bottom: 7px;
    padding: 2px 7px;
    border-radius: 999px;
    background: ${barBg};
    border: 1px solid ${cardBorder};
    color: ${mutedColor};
    font-size: 10px;
    opacity: 0;
    transition: opacity 120ms ease;
    pointer-events: none;
    z-index: 9;
  }
  .pin-shell:hover .pin-badge { opacity: 0.92; }
</style>
</head>
<body>
<div class="pin-shell" id="pin-shell" data-mode="${initialMode}">
  <div class="pin-accent"></div>
  <div class="pin-bar" id="pin-bar">
    ${hasImage ? `<button type="button" class="pin-btn" id="btn-mode">${initialMode === 'focus' ? labels.focus : labels.clear}</button>` : ''}
    <button type="button" class="pin-btn" id="btn-copy">${labels.copy}</button>
    <button type="button" class="pin-btn" id="btn-close" data-close="1" title="${escapeHtml(labels.close)}">×</button>
  </div>
  <div class="pin-stage">
    ${
      hasImage
        ? `<svg class="pin-svg" viewBox="0 0 ${p.width} ${p.height}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <filter id="pin-blur" x="-8%" y="-8%" width="116%" height="116%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        ${hasFocus ? `<clipPath id="pin-focus-clip">${clipRectsSvg}</clipPath>` : ''}
      </defs>
      <image class="pin-bg-blur" href="${imgHref}" x="0" y="0" width="${p.width}" height="${p.height}" filter="url(#pin-blur)" opacity="0.74" />
      <rect class="pin-frost" x="0" y="0" width="${p.width}" height="${p.height}" fill="${frostColor}" />
      ${
        hasFocus
          ? `<image href="${imgHref}" x="0" y="0" width="${p.width}" height="${p.height}" clip-path="url(#pin-focus-clip)" />
      <g class="pin-frames">${frameRectsSvg}</g>`
          : ''
      }
    </svg>`
        : ''
    }
    <div class="pin-text-view" id="pin-text">${escapeHtml(p.text)}</div>
    <div class="pin-badge" id="pin-badge">${escapeHtml(labels.opacityTip)}</div>
  </div>
  ${p.comment ? `<div class="pin-comment">${escapeHtml(p.comment)}</div>` : ''}
</div>
<script>
(function () {
  const shell = document.getElementById('pin-shell');
  const modeBtn = document.getElementById('btn-mode');
  const copyBtn = document.getElementById('btn-copy');
  const closeBtn = document.getElementById('btn-close');
  const badge = document.getElementById('pin-badge');
  const RAW_TEXT = ${safeTextJson};
  const L = ${safeLabelsJson};
  const HAS_IMAGE = ${hasImage ? 'true' : 'false'};
  const HAS_FOCUS = ${hasFocus ? 'true' : 'false'};

  function postHost(payload) {
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.agPin) {
        window.webkit.messageHandlers.agPin.postMessage(JSON.stringify(payload));
        return true;
      }
    } catch {}
    return false;
  }

  const modes = HAS_IMAGE ? (HAS_FOCUS ? ['focus', 'clear', 'text'] : ['clear', 'text']) : ['text'];
  let modeIdx = Math.max(0, modes.indexOf(shell.getAttribute('data-mode')));
  if (modeBtn) {
    modeBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      modeIdx = (modeIdx + 1) % modes.length;
      const next = modes[modeIdx];
      shell.setAttribute('data-mode', next);
      modeBtn.textContent = next === 'focus' ? L.focus : next === 'clear' ? L.clear : L.text;
    });
  }

  copyBtn.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const sent = postHost({ cmd: 'copy', text: RAW_TEXT });
    if (!sent && navigator.clipboard) {
      try { await navigator.clipboard.writeText(RAW_TEXT); } catch {}
    }
    copyBtn.textContent = L.copied;
    setTimeout(() => { copyBtn.textContent = L.copy; }, 1200);
  });

  closeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    postHost({ cmd: 'close' });
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      postHost({ cmd: 'close' });
    }
  });

  // Smooth native window drag anywhere outside buttons & text-selection mode
  let dragging = false;
  shell.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    if (ev.target.closest('button')) return;
    if (shell.getAttribute('data-mode') === 'text' && ev.target.closest('#pin-text')) return;
    dragging = true;
    try { shell.setPointerCapture(ev.pointerId); } catch {}
    postHost({ cmd: 'dragStart' });
  });
  shell.addEventListener('pointermove', () => {
    if (!dragging) return;
    postHost({ cmd: 'dragMove' });
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    postHost({ cmd: 'dragEnd' });
  };
  shell.addEventListener('pointerup', endDrag);
  shell.addEventListener('pointercancel', endDrag);

  // Scroll wheel adjusts translucent pin opacity (45% - 100%)
  let opacity = 1.0;
  shell.addEventListener('wheel', (ev) => {
    if (shell.getAttribute('data-mode') === 'text') return;
    ev.preventDefault();
    const step = ev.deltaY > 0 ? -0.06 : 0.06;
    opacity = Math.max(0.45, Math.min(1.0, Math.round((opacity + step) * 100) / 100));
    if (!postHost({ cmd: 'opacity', value: opacity })) {
      shell.style.opacity = String(opacity);
    }
    if (badge) badge.textContent = Math.round(opacity * 100) + '%';
  }, { passive: false });
})();
</script>
</body>
</html>`;
}

export function createDesktopPinManager({
  maxWindows = MAX_PINNED_WINDOWS,
  platform = process.platform,
  spawnImpl = spawn,
  log = () => {},
} = {}) {
  const activePins = new Map(); // id -> { child, createdAt }
  const limit = Math.max(1, Number(maxWindows) || MAX_PINNED_WINDOWS);

  function evictOldestIfNeeded() {
    while (activePins.size >= limit) {
      const oldestKey = activePins.keys().next().value;
      if (!oldestKey) break;
      const entry = activePins.get(oldestKey);
      activePins.delete(oldestKey);
      try {
        entry?.child?.kill?.('SIGTERM');
      } catch {}
    }
  }

  function writeTempPayload(obj) {
    const file = path.join(os.tmpdir(), `ag-pin-${process.pid}-${crypto.randomBytes(6).toString('hex')}.json`);
    fs.writeFileSync(file, JSON.stringify(obj), { encoding: 'utf8', mode: 0o600 });
    // Safety cleanup fallback in case helper crashes before unlinking
    const t = setTimeout(() => {
      try {
        if (fs.existsSync(file)) fs.unlinkSync(file);
      } catch {}
    }, 15_000);
    t.unref?.();
    return file;
  }

  function pin(rawPayload = {}) {
    const norm = normalizePinPayload(rawPayload);
    const commentExtraH = norm.comment ? 58 : 0;
    const winW = norm.width;
    const winH = Math.min(540, norm.height + commentExtraH);
    const pinId = `pin_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    if (platform === 'darwin' && fs.existsSync(MACOS_JXA_PATH)) {
      evictOldestIfNeeded();
      const html = buildPinCardHtml(norm);
      const payloadFile = writeTempPayload({
        width: winW,
        height: winH,
        screenX: norm.screenX,
        screenY: norm.screenY,
        html,
      });
      const child = spawnImpl('osascript', ['-l', 'JavaScript', MACOS_JXA_PATH, payloadFile], {
        stdio: 'ignore',
        detached: true,
      });
      child.unref?.();
      activePins.set(pinId, { child, createdAt: Date.now() });
      child.on?.('exit', () => activePins.delete(pinId));
      child.on?.('error', (err) => {
        activePins.delete(pinId);
        log(`[chat-annotator] macOS desktop pin error: ${err?.message || err}`);
      });
      return { ok: true, mode: 'desktop-macos', pinId, width: winW, height: winH };
    }

    if (platform === 'win32' && fs.existsSync(WINDOWS_PS1_PATH)) {
      evictOldestIfNeeded();
      const payloadFile = writeTempPayload({
        ...norm,
        winWidth: winW,
        winHeight: winH,
        strokeColor: (PIN_PALETTE[norm.color] || PIN_PALETTE.amber)[norm.theme === 'dark' ? 'darkStroke' : 'stroke'],
        fillColor: (PIN_PALETTE[norm.color] || PIN_PALETTE.amber)[norm.theme === 'dark' ? 'darkFill' : 'lightFill'],
      });
      const child = spawnImpl(
        'powershell.exe',
        ['-STA', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', WINDOWS_PS1_PATH, payloadFile],
        {
          stdio: 'ignore',
          detached: true,
          windowsHide: true,
        }
      );
      child.unref?.();
      activePins.set(pinId, { child, createdAt: Date.now() });
      child.on?.('exit', () => activePins.delete(pinId));
      child.on?.('error', (err) => {
        activePins.delete(pinId);
        log(`[chat-annotator] Windows desktop pin error: ${err?.message || err}`);
      });
      return { ok: true, mode: 'desktop-windows', pinId, width: winW, height: winH };
    }

    // Fallback for Linux or environments without native helper: return spotlight payload for in-page floating card
    return {
      ok: true,
      mode: 'inpage-fallback',
      pinId,
      width: winW,
      height: winH,
      payload: norm,
    };
  }

  function closeAll() {
    for (const [id, entry] of activePins.entries()) {
      activePins.delete(id);
      try {
        entry?.child?.kill?.('SIGTERM');
      } catch {}
    }
  }

  return {
    pin,
    closeAll,
    getActiveCount: () => activePins.size,
  };
}
