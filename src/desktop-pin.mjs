// Cross-platform Always-On-Top Vector Desktop Pin Manager for Chat Annotator (zero external dependencies).
// - Pure Vector Semantic Block Rendering: ZERO Page.captureScreenshot flash, ZERO half-sliced letters,
//   razor-sharp vector zoom at any magnification (60%-240%), clean Focus-Blur <-> Clear-Original toggle,
//   hover-only top-right toolbar, right-click Copy Image only (no Reload), and Retina PNG clipboard copy.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MAX_PINNED_WINDOWS = 8;
const MACOS_JXA_PATH = path.join(__dirname, 'native', 'pin-macos.jxa');
const WINDOWS_PS1_PATH = path.join(__dirname, 'native', 'pin-windows.ps1');

const PIN_PALETTE = Object.freeze({
  amber: { lightFill: 'rgba(253, 230, 138, 0.70)', darkFill: 'rgba(245, 180, 48, 0.24)', lightText: '#78350f', darkText: '#fde68a', stroke: '#b45309', darkStroke: '#fbbf24' },
  sage: { lightFill: 'rgba(167, 243, 208, 0.66)', darkFill: 'rgba(16, 185, 129, 0.24)', lightText: '#064e3b', darkText: '#a7f3d0', stroke: '#047857', darkStroke: '#34d399' },
  cobalt: { lightFill: 'rgba(186, 230, 253, 0.70)', darkFill: 'rgba(56, 189, 248, 0.24)', lightText: '#0c4a6e', darkText: '#bae6fd', stroke: '#0369a1', darkStroke: '#38bdf8' },
  coral: { lightFill: 'rgba(254, 205, 211, 0.72)', darkFill: 'rgba(244, 63, 94, 0.25)', lightText: '#881337', darkText: '#fecdd3', stroke: '#be123c', darkStroke: '#fb7185' },
  violet: { lightFill: 'rgba(221, 214, 254, 0.70)', darkFill: 'rgba(139, 92, 246, 0.26)', lightText: '#4c1d95', darkText: '#ddd6fe', stroke: '#6d28d9', darkStroke: '#a78bfa' },
  orange: { lightFill: 'rgba(254, 215, 170, 0.70)', darkFill: 'rgba(249, 115, 22, 0.25)', lightText: '#7c2d12', darkText: '#fed7aa', stroke: '#c2410c', darkStroke: '#fb923c' },
  lime: { lightFill: 'rgba(217, 249, 157, 0.66)', darkFill: 'rgba(132, 204, 22, 0.23)', lightText: '#365314', darkText: '#d9f99d', stroke: '#4d7c0f', darkStroke: '#a3e635' },
  slate: { lightFill: 'rgba(226, 232, 240, 0.76)', darkFill: 'rgba(148, 163, 184, 0.24)', lightText: '#334155', darkText: '#e2e8f0', stroke: '#475569', darkStroke: '#94a3b8' },
});

const VALID_TAGS = new Set(['p', 'li', 'h', 'pre', 'quote']);

export function rgbaToWpfArgb(cssColor, fallback = '#B3FDE68A') {
  const s = String(cssColor || '').trim();
  const rgbaMatch = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgbaMatch) {
    const r = Math.round(clampNum(rgbaMatch[1], 0, 255, 0));
    const g = Math.round(clampNum(rgbaMatch[2], 0, 255, 0));
    const b = Math.round(clampNum(rgbaMatch[3], 0, 255, 0));
    const a = rgbaMatch[4] === undefined ? 255 : Math.round(clampNum(rgbaMatch[4], 0, 1, 1) * 255);
    const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');
    return `#${hex(a)}${hex(r)}${hex(g)}${hex(b)}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(s)) return `#FF${s.slice(1).toUpperCase()}`;
  if (/^#[0-9a-f]{8}$/i.test(s)) return s.toUpperCase();
  return fallback;
}

function resolveWindowsPowerShellPath(env = process.env) {
  const sysRoot = env?.SystemRoot || 'C:\\Windows';
  const full = path.join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try {
    if (fs.existsSync(full)) return full;
  } catch {}
  return 'powershell.exe';
}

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

function normalizeBlocks(rawBlocks, fallbackText) {
  const out = [];
  let totalChars = 0;
  const MAX_TOTAL_CHARS = 2400;

  if (Array.isArray(rawBlocks) && rawBlocks.length > 0) {
    for (const blk of rawBlocks.slice(0, 8)) {
      if (!blk || !Array.isArray(blk.runs) || blk.runs.length === 0) continue;
      const tag = VALID_TAGS.has(blk.tag) ? blk.tag : 'p';
      const codeLang = typeof blk.codeLang === 'string' ? blk.codeLang.replace(/[^a-z0-9_+#.-]/gi, '').slice(0, 24) : '';
      const runs = [];
      for (const r of blk.runs.slice(0, 120)) {
        if (!r || typeof r.text !== 'string' || !r.text) continue;
        const remaining = MAX_TOTAL_CHARS - totalChars;
        if (remaining <= 0) break;
        const text = r.text.length > remaining ? `${r.text.slice(0, remaining)}…` : r.text;
        totalChars += text.length;
        runs.push({
          text,
          hit: Boolean(r.hit),
          ...(r.bold ? { bold: true } : {}),
          ...(r.code ? { code: true } : {}),
          ...(r.italic ? { italic: true } : {}),
        });
      }
      if (runs.length > 0) {
        out.push({ tag, ...(codeLang ? { codeLang } : {}), runs });
      }
      if (totalChars >= MAX_TOTAL_CHARS) break;
    }
  }

  if (out.length === 0) {
    const clean = String(fallbackText || '').trim().slice(0, MAX_TOTAL_CHARS);
    if (clean) {
      out.push({ tag: 'p', runs: [{ text: clean, hit: true }] });
    }
  }
  return out;
}

export function normalizePinPayload(raw = {}) {
  const width = Math.round(clampNum(raw.width, 300, 640, 480));
  const height = Math.round(clampNum(raw.height, 84, 620, 160));
  const color = PIN_PALETTE[raw.color] ? raw.color : 'amber';
  const theme = raw.theme === 'dark' ? 'dark' : 'light';
  const lang = raw.lang === 'en' ? 'en' : 'zh';
  const text = String(raw.text || '').slice(0, 4000);
  const comment = String(raw.comment || '').trim().slice(0, 800);
  const conversationTitle = String(raw.conversationTitle || '').trim().slice(0, 120);
  const blocks = normalizeBlocks(raw.blocks, text);
  const hasContext = blocks.some((b) => b.runs.some((r) => !r.hit && r.text.trim().length > 0));

  return {
    width,
    height,
    color,
    theme,
    lang,
    text,
    comment,
    conversationTitle,
    blocks,
    hasContext,
    screenX: Number.isFinite(Number(raw.screenX)) ? Math.round(Number(raw.screenX)) : null,
    screenY: Number.isFinite(Number(raw.screenY)) ? Math.round(Number(raw.screenY)) : null,
  };
}

function renderInnerRunHtml(run) {
  const cls = [];
  if (run.bold) cls.push('pin-b');
  if (run.code) cls.push('pin-code');
  if (run.italic) cls.push('pin-i');
  const escaped = escapeHtml(run.text);
  return cls.length > 0 ? `<span class="${cls.join(' ')}">${escaped}</span>` : escaped;
}

function renderGroupedRunsHtml(runs) {
  const groups = [];
  for (const run of runs) {
    const isHit = Boolean(run.hit);
    const prev = groups[groups.length - 1];
    if (prev && prev.hit === isHit) {
      prev.items.push(run);
    } else {
      groups.push({ hit: isHit, items: [run] });
    }
  }
  return groups
    .map((g) => `<span class="${g.hit ? 'pin-hit' : 'pin-ctx'}">${g.items.map(renderInnerRunHtml).join('')}</span>`)
    .join('');
}

function renderBlocksHtml(blocks) {
  return blocks
    .map((blk) => {
      const inner = renderGroupedRunsHtml(blk.runs);
      const allHit = blk.runs.length > 0 && blk.runs.every((r) => r.hit);
      if (blk.tag === 'pre') {
        return `<pre class="pin-blk pin-blk-pre"><code>${inner}</code></pre>`;
      }
      if (blk.tag === 'li') {
        return `<div class="pin-blk pin-blk-li"${allHit ? ' data-all-hit="1"' : ''}><span class="pin-bullet" aria-hidden="true">•</span><div class="pin-li-body">${inner}</div></div>`;
      }
      if (blk.tag === 'h') {
        return `<div class="pin-blk pin-blk-h">${inner}</div>`;
      }
      if (blk.tag === 'quote') {
        return `<div class="pin-blk pin-blk-quote">${inner}</div>`;
      }
      return `<div class="pin-blk pin-blk-p">${inner}</div>`;
    })
    .join('');
}

/**
 * Generates a pure-vector, zero-innerHTML, Retina-crisp Spotlight Pin HTML document.
 * - Focus mode: highlighted runs crisp with semantic highlight pill; surrounding context runs softly Gaussian-blurred.
 * - Clear mode: removes blur cleanly with ZERO distortion — every character is native vector text.
 * - Wheel zoom: native WKWebView pageZoom + proportional NSPanel resize (infinite vector sharpness!).
 * - Hover-only toolbar (strictly driven by NSTrackingArea / pointerenter-mouseleave) & Copy Image only right-click menu.
 */
export function buildPinCardHtml(rawPayload = {}) {
  const p = normalizePinPayload(rawPayload);
  const isDark = p.theme === 'dark';
  const isEn = p.lang === 'en';
  const pal = PIN_PALETTE[p.color] || PIN_PALETTE.amber;
  const strokeColor = isDark ? pal.darkStroke : pal.stroke;
  const fillColor = isDark ? pal.darkFill : pal.lightFill;
  const hitTextColor = isDark ? pal.darkText : pal.lightText;

  const cardBg = isDark ? '#151821' : '#ffffff';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(15, 23, 42, 0.13)';
  const textColor = isDark ? '#f3f4f6' : '#18181b';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const codeBg = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.06)';
  const preBg = isDark ? '#1c202c' : '#f6f8fb';
  const barBg = isDark ? 'rgba(26, 29, 39, 0.92)' : 'rgba(255, 255, 255, 0.94)';

  const labels = isEn
    ? { focus: 'Focus', clear: 'Original', copyImg: 'Copy', copied: 'Copied', close: 'Close (Esc)', menuCopyImg: 'Copy Image' }
    : { focus: '聚焦', clear: '原图', copyImg: '复制', copied: '已复制', close: '关闭 (Esc)', menuCopyImg: '复制图片' };

  const initialMode = p.hasContext ? 'focus' : 'clear';
  const blocksHtml = renderBlocksHtml(p.blocks);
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
    text-rendering: optimizeLegibility;
    user-select: none;
  }
  .pin-shell {
    position: relative;
    width: 100%;
    min-height: 100%;
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    border: 1.5px solid ${cardBorder};
    background: ${cardBg};
    color: ${textColor};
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
    opacity: 0.92;
    z-index: 6;
    pointer-events: none;
  }
  .pin-content {
    padding: 18px 20px 20px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    font-size: 14.5px;
    line-height: 1.78;
    word-break: break-word;
    overflow-wrap: anywhere;
  }
  .pin-blk-h {
    font-size: 15.5px;
    font-weight: 700;
    line-height: 1.55;
  }
  .pin-blk-li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .pin-bullet {
    flex-shrink: 0;
    color: ${mutedColor};
    font-weight: 700;
    line-height: 1.78;
    transition: filter 130ms ease, opacity 130ms ease;
  }
  .pin-shell[data-mode="focus"] .pin-blk-li:not([data-all-hit="1"]) .pin-bullet {
    filter: blur(1.4px);
    opacity: 0.42;
  }
  .pin-li-body { flex: 1; min-width: 0; }
  .pin-blk-quote {
    padding-left: 11px;
    border-left: 3px solid ${cardBorder};
    color: ${mutedColor};
  }
  .pin-blk-pre {
    margin: 0;
    padding: 10px 12px;
    border-radius: 9px;
    background: ${preBg};
    border: 1px solid ${cardBorder};
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    line-height: 1.62;
    white-space: pre-wrap;
    overflow-x: hidden;
  }
  .pin-b { font-weight: 700; }
  .pin-i { font-style: italic; }
  .pin-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.89em;
    padding: 1px 5px;
    border-radius: 5px;
    background: ${codeBg};
  }
  /* Sharp vector highlighted runs */
  .pin-hit {
    color: ${hitTextColor};
    background: ${fillColor};
    border-radius: 4px;
    padding: 1px 3px;
    font-weight: 600;
    box-shadow: inset 0 0 0 1px ${strokeColor}40;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  .pin-shell[data-mode="clear"] .pin-hit {
    box-shadow: none;
  }
  /* Surrounding context runs: smooth vector Gaussian blur in Focus mode, razor-sharp native text in Original mode! */
  .pin-ctx {
    transition: filter 130ms ease, opacity 130ms ease;
  }
  .pin-shell[data-mode="focus"] .pin-ctx {
    filter: blur(2.1px);
    opacity: 0.44;
  }
  .pin-shell[data-mode="clear"] .pin-ctx {
    filter: none;
    opacity: 1;
  }
  .pin-comment {
    padding: 9px 20px 10px;
    border-top: 1px solid ${cardBorder};
    background: ${isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.028)'};
    color: ${textColor};
    font-size: 12.5px;
    line-height: 1.5;
    word-break: break-word;
    flex-shrink: 0;
  }
  /* Strict hover-only top-right floating toolbar (never shown when unhovered or during image capture!) */
  .pin-bar {
    position: fixed;
    top: 8px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px 4px;
    border-radius: 999px;
    border: 1px solid ${cardBorder};
    background: ${barBg};
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16);
    opacity: 0;
    pointer-events: none;
    transform: translateY(-2px);
    transition: opacity 120ms ease, transform 120ms ease;
    z-index: 20;
  }
  .pin-shell.is-hovered .pin-bar {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(0);
  }
  .pin-shell.is-capturing .pin-bar,
  .pin-shell.is-capturing .pin-zoom-pill {
    transition: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
  .pin-btn {
    border: none;
    background: transparent;
    color: ${mutedColor};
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
  .pin-btn:hover { background: ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}; color: ${textColor}; }
  .pin-btn[data-active="1"] {
    background: ${isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.09)'};
    color: ${textColor};
    font-weight: 600;
  }
  .pin-btn[data-close="1"] { width: 24px; padding: 0; }
  .pin-btn[data-close="1"]:hover { background: rgba(232, 74, 102, 0.18); color: #e84a66; }
  .pin-zoom-pill {
    position: fixed;
    left: 10px;
    bottom: 8px;
    padding: 2px 8px;
    border-radius: 999px;
    background: ${barBg};
    border: 1px solid ${cardBorder};
    color: ${mutedColor};
    font-size: 10.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    opacity: 0;
    transition: opacity 140ms ease;
    pointer-events: none;
    z-index: 18;
  }
  .pin-zoom-pill.is-shown { opacity: 0.94; }
</style>
</head>
<body>
<div class="pin-shell" id="pin-shell" data-mode="${initialMode}">
  <div class="pin-accent"></div>
  <div class="pin-bar" id="pin-bar">
    ${
      p.hasContext
        ? `<button type="button" class="pin-btn" id="btn-focus" data-active="${initialMode === 'focus' ? '1' : '0'}">${labels.focus}</button><button type="button" class="pin-btn" id="btn-clear" data-active="${initialMode === 'clear' ? '1' : '0'}">${labels.clear}</button>`
        : ''
    }
    <button type="button" class="pin-btn" id="btn-copy">${labels.copyImg}</button>
    <button type="button" class="pin-btn" id="btn-close" data-close="1" title="${escapeHtml(labels.close)}">×</button>
  </div>
  <div class="pin-content" id="pin-content">${blocksHtml}</div>
  ${p.comment ? `<div class="pin-comment" id="pin-comment">${escapeHtml(p.comment)}</div>` : ''}
  <div class="pin-zoom-pill" id="pin-zoom-pill">100%</div>
</div>
<script>
(function () {
  const shell = document.getElementById('pin-shell');
  const btnFocus = document.getElementById('btn-focus');
  const btnClear = document.getElementById('btn-clear');
  const btnCopy = document.getElementById('btn-copy');
  const btnClose = document.getElementById('btn-close');
  const zoomPill = document.getElementById('pin-zoom-pill');
  const L = ${safeLabelsJson};
  const BASE_W = ${p.width};

  function postHost(payload) {
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.agPin) {
        window.webkit.messageHandlers.agPin.postMessage(JSON.stringify(payload));
        return true;
      }
    } catch {}
    return false;
  }

  // Native NSTrackingArea hook (reliable hover show/hide even when another app is active)
  window.__agPinHover = function (on) {
    shell.classList.toggle('is-hovered', Boolean(on));
  };
  window.__agPinCapturing = function (on) {
    shell.classList.toggle('is-capturing', Boolean(on));
  };
  window.__agPinCopied = function () {
    btnCopy.textContent = L.copied;
    setTimeout(() => { btnCopy.textContent = L.copyImg; }, 1100);
  };
  // Double-rAF paint handshake so native macOS double-buffer cover only hides AFTER WebKit finishes vector paint (ZERO flash!)
  window.__agPinNotifyPainted = function (seq) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        postHost({ cmd: 'zoomPainted', seq });
      });
    });
  };

  // Fallback JS hover listeners (for non-macOS / Chromium preview)
  shell.addEventListener('pointerenter', () => shell.classList.add('is-hovered'));
  shell.addEventListener('mouseleave', () => shell.classList.remove('is-hovered'));

  function setMode(m) {
    shell.setAttribute('data-mode', m);
    if (btnFocus) btnFocus.setAttribute('data-active', m === 'focus' ? '1' : '0');
    if (btnClear) btnClear.setAttribute('data-active', m === 'clear' ? '1' : '0');
  }
  if (btnFocus) btnFocus.addEventListener('click', (ev) => { ev.stopPropagation(); setMode('focus'); });
  if (btnClear) btnClear.addEventListener('click', (ev) => { ev.stopPropagation(); setMode('clear'); });

  btnCopy.addEventListener('click', (ev) => {
    ev.stopPropagation();
    postHost({ cmd: 'copyImage' });
  });

  btnClose.addEventListener('click', (ev) => {
    ev.stopPropagation();
    postHost({ cmd: 'close' });
  });

  // Disable Safari/WKWebView default Reload menu; pop clean native menu with Copy Image ONLY
  document.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    postHost({ cmd: 'contextMenu', label: L.menuCopyImg });
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      postHost({ cmd: 'close' });
    }
  });

  // Smooth native window drag anywhere outside buttons
  let dragging = false;
  shell.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || ev.target.closest('button')) return;
    dragging = true;
    try { shell.setPointerCapture(ev.pointerId); } catch {}
    postHost({ cmd: 'dragStart' });
  });
  shell.addEventListener('pointermove', () => {
    if (dragging) postHost({ cmd: 'dragMove' });
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    postHost({ cmd: 'dragEnd' });
  };
  shell.addEventListener('pointerup', endDrag);
  shell.addEventListener('pointercancel', endDrag);

  // Scroll wheel -> LIQUID-SMOOTH TRUE VECTOR ZOOM (60% - 240%, multiplicative curve + 83fps native GPU glide!)
  // Smoothly adapts to both macOS trackpad micro-scrolls and discrete mouse wheel notches with zero chunky step jumps.
  let zoom = 1.0;
  let zoomTimer = null;
  let zoomCoalesce = null;
  let pendingZoom = 1.0;
  shell.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    if (!ev.deltaY) return;
    const isDiscrete = ev.deltaMode === 1 || Math.abs(ev.deltaY) >= 40;
    const raw = ev.deltaMode === 1
      ? -ev.deltaY * 0.032
      : isDiscrete
        ? Math.sign(-ev.deltaY) * Math.min(0.075, Math.abs(ev.deltaY) * 0.0014)
        : -ev.deltaY * 0.0042;
    const step = Math.max(-0.075, Math.min(0.075, raw));
    if (Math.abs(step) < 0.0004) return;
    const next = Math.max(0.6, Math.min(2.4, Math.round(zoom * Math.exp(step) * 1000) / 1000));
    if (next === zoom) return;
    zoom = next;
    pendingZoom = zoom;
    if (!zoomCoalesce) {
      zoomCoalesce = setTimeout(() => {
        zoomCoalesce = null;
        postHost({ cmd: 'zoom', scale: pendingZoom });
      }, 8);
    }
    if (zoomPill) {
      zoomPill.textContent = Math.round(zoom * 100) + '%';
      zoomPill.classList.add('is-shown');
      if (zoomTimer) clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => zoomPill.classList.remove('is-shown'), 850);
    }
  }, { passive: false });

  // Report exact natural rendered height so NSPanel fits complete lines with ZERO cropped characters!
  const reportFit = () => {
    const contentEl = document.getElementById('pin-content');
    const cmtEl = document.getElementById('pin-comment');
    const naturalH = Math.ceil((contentEl ? contentEl.scrollHeight : 96) + (cmtEl ? cmtEl.offsetHeight : 0) + 6);
    const clampedH = Math.max(76, Math.min(620, naturalH));
    postHost({ cmd: 'fitSize', width: BASE_W, height: clampedH });
  };
  if (document.readyState === 'complete') setTimeout(reportFit, 16);
  else window.addEventListener('load', () => setTimeout(reportFit, 16), { once: true });
})();
</script>
</body>
</html>`;
}

export function createDesktopPinManager({
  maxWindows = MAX_PINNED_WINDOWS,
  platform = process.platform,
  spawnImpl = spawn,
  dataDir = '',
  log = () => {},
} = {}) {
  const activePins = new Map();
  const limit = Math.max(1, Number(maxWindows) || MAX_PINNED_WINDOWS);
  const pidRegistryPath = dataDir ? path.join(dataDir, '.active-pins.json') : '';

  function persistPinPids() {
    if (!pidRegistryPath) return;
    try {
      const pids = [];
      for (const entry of activePins.values()) {
        const pid = Number(entry?.child?.pid || 0);
        if (Number.isInteger(pid) && pid > 1) pids.push(pid);
      }
      if (pids.length === 0) {
        if (fs.existsSync(pidRegistryPath)) fs.unlinkSync(pidRegistryPath);
      } else {
        fs.mkdirSync(path.dirname(pidRegistryPath), { recursive: true, mode: 0o700 });
        fs.writeFileSync(pidRegistryPath, JSON.stringify({ daemonPid: process.pid, pids, updatedAt: Date.now() }), { mode: 0o600 });
      }
    } catch {}
  }

  function safeKillPid(pid) {
    if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) return false;
    try {
      process.kill(pid, 'SIGTERM');
      return true;
    } catch {
      return false;
    }
  }

  function cleanupStalePins() {
    let cleaned = 0;
    // 1. Reap any persisted pin PIDs from a previous daemon run
    if (pidRegistryPath && fs.existsSync(pidRegistryPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(pidRegistryPath, 'utf8'));
        const pids = Array.isArray(raw?.pids) ? raw.pids : [];
        for (const p of pids) {
          if (safeKillPid(Number(p))) cleaned += 1;
        }
      } catch {}
      try {
        fs.unlinkSync(pidRegistryPath);
      } catch {}
    }
    // 2. On macOS, also reap any orphaned pin-macos.jxa processes (PPID=1) left behind by pre-v2.4.1 upgrades
    if (platform === 'darwin' && spawnImpl === spawn) {
      try {
        const out = execFileSync('ps', ['-eo', 'pid=,ppid=,command='], { encoding: 'utf8', timeout: 1500 });
        for (const line of String(out || '').split('\n')) {
          if (!line.includes('pin-macos.jxa')) continue;
          const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
          if (!m) continue;
          const pid = Number(m[1]);
          const ppid = Number(m[2]);
          if (ppid === 1 && safeKillPid(pid)) cleaned += 1;
        }
      } catch {}
    }
    if (cleaned > 0) {
      log(`[chat-annotator] cleaned up ${cleaned} stale desktop pin process(es)`);
    }
    return cleaned;
  }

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
    persistPinPids();
  }

  function writeTempPayload(obj) {
    const file = path.join(os.tmpdir(), `ag-pin-${process.pid}-${crypto.randomBytes(6).toString('hex')}.json`);
    fs.writeFileSync(file, JSON.stringify(obj), { encoding: 'utf8', mode: 0o600 });
    const t = setTimeout(() => {
      try {
        if (fs.existsSync(file)) fs.unlinkSync(file);
      } catch {}
    }, 45_000);
    t.unref?.();
    return file;
  }

  function pin(rawPayload = {}) {
    const norm = normalizePinPayload(rawPayload);
    const winW = norm.width;
    const winH = norm.height;
    const pinId = `pin_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    if (platform === 'darwin' && fs.existsSync(MACOS_JXA_PATH)) {
      evictOldestIfNeeded();
      const html = buildPinCardHtml(norm);
      const payloadFile = writeTempPayload({
        width: winW,
        height: winH,
        lang: norm.lang,
        screenX: norm.screenX,
        screenY: norm.screenY,
        parentPid: process.pid,
        html,
      });
      const child = spawnImpl('osascript', ['-l', 'JavaScript', MACOS_JXA_PATH, payloadFile], {
        stdio: 'ignore',
        detached: true,
      });
      child.unref?.();
      activePins.set(pinId, { child, createdAt: Date.now() });
      persistPinPids();
      log(`[chat-annotator] desktop pin spawned (id=${pinId}, pid=${child.pid || '?'}, size=${winW}x${winH})`);
      child.on?.('exit', (code, signal) => {
        activePins.delete(pinId);
        persistPinPids();
        if ((code && code !== 0) || (signal && signal !== 'SIGTERM')) {
          log(`[chat-annotator] macOS desktop pin exited (id=${pinId}, code=${code}, signal=${signal})`);
        }
      });
      child.on?.('error', (err) => {
        activePins.delete(pinId);
        persistPinPids();
        log(`[chat-annotator] macOS desktop pin error: ${err?.message || err}`);
      });
      return { ok: true, mode: 'desktop-macos', pinId, width: winW, height: winH };
    }

    if (platform === 'win32' && fs.existsSync(WINDOWS_PS1_PATH)) {
      evictOldestIfNeeded();
      const pal = PIN_PALETTE[norm.color] || PIN_PALETTE.amber;
      const strokeColor = norm.theme === 'dark' ? pal.darkStroke : pal.stroke;
      const fillColor = norm.theme === 'dark' ? pal.darkFill : pal.lightFill;
      const fillColorArgb = rgbaToWpfArgb(fillColor, norm.theme === 'dark' ? '#3DF5B430' : '#B3FDE68A');
      const hitTextColor = norm.theme === 'dark' ? pal.darkText : pal.lightText;
      const payloadObj = {
        ...norm,
        parentPid: process.pid,
        strokeColor,
        fillColor,
        fillColorArgb,
        hitTextColor,
        errorLogPath: dataDir ? path.join(dataDir, 'daemon.log') : '',
      };
      if (Number.isFinite(Number(rawPayload.selfTestMs)) && Number(rawPayload.selfTestMs) > 0 && typeof rawPayload.selfTestOut === 'string' && rawPayload.selfTestOut) {
        payloadObj.selfTestMs = Math.round(Number(rawPayload.selfTestMs));
        payloadObj.selfTestOut = rawPayload.selfTestOut;
      }
      const payloadFile = writeTempPayload(payloadObj);
      const psBin = resolveWindowsPowerShellPath();
      let child;
      try {
        child = spawnImpl(
          psBin,
          ['-STA', '-NoProfile', '-NonInteractive', '-InputFormat', 'None', '-ExecutionPolicy', 'Bypass', '-File', WINDOWS_PS1_PATH, payloadFile],
          {
            stdio: ['ignore', 'ignore', 'pipe'],
            detached: false,
            windowsHide: true,
          }
        );
      } catch (err) {
        log(`[chat-annotator] Windows desktop pin spawn failed: ${err?.message || err}`);
        return {
          ok: true,
          mode: 'inpage-fallback',
          pinId,
          width: winW,
          height: winH,
          payload: norm,
        };
      }
      let stderrBuf = '';
      let stderrLogged = false;
      const flushStderr = () => {
        if (stderrLogged) return;
        const msg = stderrBuf.trim();
        if (!msg) return;
        stderrLogged = true;
        log(`[chat-annotator] Windows desktop pin stderr (id=${pinId}): ${msg}`);
      };
      child.stderr?.on?.('data', (chunk) => {
        if (stderrBuf.length < 4096) stderrBuf += String(chunk).slice(0, 4096 - stderrBuf.length);
      });
      child.stderr?.on?.('end', flushStderr);
      child.stderr?.unref?.();
      child.unref?.();
      activePins.set(pinId, { child, createdAt: Date.now() });
      persistPinPids();
      log(`[chat-annotator] Windows desktop pin spawned (id=${pinId}, pid=${child.pid || '?'}, size=${winW}x${winH})`);
      child.on?.('exit', (code, signal) => {
        activePins.delete(pinId);
        persistPinPids();
        flushStderr();
        if ((code && code !== 0) || (signal && signal !== 'SIGTERM')) {
          log(`[chat-annotator] Windows desktop pin exited (id=${pinId}, code=${code}, signal=${signal})`);
        }
      });
      child.on?.('close', flushStderr);
      child.on?.('error', (err) => {
        activePins.delete(pinId);
        persistPinPids();
        log(`[chat-annotator] Windows desktop pin error: ${err?.message || err}`);
      });
      return { ok: true, mode: 'desktop-windows', pinId, width: winW, height: winH };
    }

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
    persistPinPids();
  }

  return {
    pin,
    closeAll,
    cleanupStalePins,
    getActiveCount: () => activePins.size,
  };
}
