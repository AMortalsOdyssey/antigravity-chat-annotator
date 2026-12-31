# Antigravity Chat Annotator

[![npm version](https://img.shields.io/npm/v/antigravity-chat-annotator.svg)](https://www.npmjs.com/package/antigravity-chat-annotator)
[![CI](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/actions/workflows/ci.yml/badge.svg)](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22.0.0-brightgreen.svg)](package.json)

**English** | [简体中文](README.zh-CN.md)

A **zero-DOM-mutation highlighter, inline comment workbench, desktop spotlight pin, and cross-project overview hub** for Antigravity chat — built for developers, product managers, researchers, and power users running long AI conversations.

> **macOS / Windows / Linux** · **Built-in English & Chinese UI** · **Zero runtime dependencies** (pure Node.js ≥ 22 built-ins) · **Isolated user data** · **SHA-512 verified auto-updates**

## Demo (24s Walkthrough)

[![Watch 24s demo](assets/demo-preview.jpg)](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/releases/download/v2.7.3/antigravity-chat-annotator-demo-en.mp4)

[▶ Watch 24s HD Demo Video (MP4)](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/releases/download/v2.7.3/antigravity-chat-annotator-demo-en.mp4)

## Quick Install

Requirements: **Node.js ≥ 22.0.0** and **Antigravity** desktop app (macOS / Windows / Linux).

```bash
# Install into ~/.gemini/config/plugins/chat-annotator (also sets up standalone launcher)
npx antigravity-chat-annotator@latest install

# Inspect installation, CDP port, data persistence, and daemon health
npx antigravity-chat-annotator doctor

# Manually check and atomically upgrade (verifies npm SHA-512 SRI, preserves user data)
npx antigravity-chat-annotator update

# Export a full JSON backup of all highlights, comments, and preferences
npx antigravity-chat-annotator backup ./chat-annotator-backup.json

# Uninstall plugin files (preserves all user data by default; pass --purge-data to delete data too)
npx antigravity-chat-annotator uninstall
```

After installation, enable **Chat Annotator** in Antigravity's **Plugins Manager** (already-enabled installs hot-reload automatically).

### Standalone Zero-Friction Onboarding (No Obsidian Prism Required)

> **Transparency note**: Attaching over local CDP (`--remote-debugging-port=0`) grants broad local access to the running Antigravity app — review the source before enabling it, pass `install --no-launcher` to skip launcher/shortcut edits, and switch automatic updates to `Notify` or `Off` anytime in Settings.

This plugin is **100% standalone with zero external dependencies**. Since Antigravity `v2.33.0`, local canvas plugins require Antigravity to launch with `--remote-debugging-port=0`. Chat Annotator handles this automatically (and coexists silently if you already use Obsidian Prism):

1. **Lossless Launcher Setup**: `install` creates a non-invasive wrapper launcher on macOS (`~/Applications/Antigravity (Chat Annotator).app`, leaving the official app signature untouched), patches desktop/Start Menu shortcuts on Windows with `--remote-debugging-port=0`, and installs a `.desktop` entry on Linux (pass `--no-launcher` to skip; `uninstall` cleanly reverts it).
2. **One-Click Relaunch Prompt**: If the daemon detects Antigravity running without a CDP port, it shows at most one gentle prompt per process to relaunch cleanly with canvas annotations enabled (or launch manually via `open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0`).

## Key Features

- **Distraction-Free Click-Badge Mode + 4 Brushes (Optional Instant Highlight)**: Default **Click Badge** mode never interferes with double-clicking, copying, or native quotes — selecting text floats a crisp `26×26px` (`42×42px` hit area) mark button to highlight in one click. Switch anytime in Settings (`⚙`) or the popover dropdown (`▾`) between Click Badge / Instant Drag modes and **Marker / Soft Watercolor / Underline / Wavy** brushes, with full **horizontal & vertical split-pane** support.
- **Composer-Safe Instant Delete (`⌥D / Alt+D`, `⌥/Alt + Click`, Hover `×`)**: Hover any highlight to reveal an enlarged `×` delete pill. Press **`⌥D` (macOS) / `Alt+D` (Windows/Linux)** or **`⌥/Alt + Click`** to delete immediately **even while your cursor is focused inside the chat composer** (never types stray characters, respects IME composition). Outside text inputs, bare **`D` / `Backspace` / `Delete`** also deletes instantly — all with **6-second Undo**.
- **Native Lexical `Quote ⌘L` Reuse & Zero Conflict**: Write inline review comments as you read long specs, then click **Quote to Agent** to batch-insert all quotes and notes directly into the composer as **native official Quote pills** with click-to-jump support. Selecting text and using native `Quote ⌘L` or `Side Question ⌘E` automatically cancels unwanted instant highlights.
- **Pure-Vector "Pin to Desktop" Spotlight Cards**: Pin any takeaway, code snippet, or table right onto your desktop (always-on-top across apps & spaces on macOS native `NSPanel` and Windows native WPF `Topmost`; draggable in-page fallback on Linux). Highlights stay **100% razor-sharp while surrounding context gets soft Gaussian blur**, with **83fps GPU smooth wheel zoom (`60%–240%`)** + zero-flash CoreAnimation double-buffering, one-click **Focus / Original** toggle, hover-only controls, and **Copy 2× Retina PNG Image** to clipboard.
- **100-Turn Instant Navigation, Side-Rail Ticks & Locate-Only List Clicks**: Every highlight records its exact `turnIndex` and `stepIndex`. Color-coded micro ticks appear along the left navigation rail (supporting both single turns and collapsed chapter bars); clicking any note quote or `↑` teleports directly to the original passage via native `navigateTo(stepIndex)` (with automatic `<details>` reveal and paginated history fallback) and flashes it **without popping open the detail card** — click `💬`, the highlight itself, or a margin badge whenever you want to edit or comment.
- **Draggable 3-Edge Magnetic Pill + Hover Drag Bridge + Dynamic `⌘F/Ctrl+F` Auto-Dodge**: Hover the **Notes** pill to expand the drawer in place — while your cursor stays within `16px`, the pill stays grab-ready so pressing & dragging `>4px` collapses the drawer and snaps magnetically to the **Right / Left / Top** edge of the active split pane (persisted to `settings.json`, drawer auto-follows); moving `>16px` immediately unlocks all drawer controls (`×`, search, filters). Whenever a floating `⌘F / Ctrl+F` Find bar (or any top floating overlay of any height) overlaps the pill, it dynamically measures the live bounding box + `ResizeObserver` and smoothly glides out of the way, returning automatically once closed.
- **Zero-Jitter Hover Drawer + Wide Hub + Official MCP App**: Hover the **Notes** pill for a GPU-spring drawer (`⌥⇧M` / click to pin), expand to a centered **Wide Overview (`⌥⇧O`)**, or browse from Antigravity's native **MCP App (`Annotations`)** in the sidebar/aux pane. Filter by **This Chat / This Project / All**, search across sessions, one-click **Clear Highlights / Clear Comments** per scope (with 8-second atomic Undo), and manage **Archived / Deleted** conversations in a collapsible fold.
- **Built-In English & Chinese Bilingual Experience**: UI, MCP App Hub, CLI, Desktop Pin controls, and documentation all natively support **Auto / English / 中文** with platform-aware shortcut labels (`⌘/⌥` on macOS, `Ctrl+/Alt+` on Windows/Linux).
- **8 Editorial Dual-Token Semantic Colors**: Harmonized same-hue foreground ink + soft background/stroke in both Light and Dark modes across all 4 brushes (`Marker`, textbook lower-band `Watercolor`, `Underline`, `Wavy`): `1` Amber (`Key`) · `2` Sage (`OK`) · `3` Cobalt (`Check`) · `4` Coral (`Issue`) · `5` Violet (`Idea`) · `6` Orange (`Todo`) · `7` Lime (`Draft`) · `8` Slate (`Note`).
- **Stress-Tested & Leak-Free**: Enforces hard caps (500/chat, 2,000 chats, 25,000 total, 4,000 chars/quote, 60 writes/sec rate limit, 32-chat LRU cache, 1.5M-char O(N) anchor index cap) and zero ghost-window guards.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| Hover highlight + `⌥D` / `Alt+D` (or `⌥/Alt + Click`) | **Global instant delete** (works even when cursor is inside the chat composer, IME-safe, 6s Undo) |
| Hover highlight + `D` / `Backspace` / `Delete` | Instant delete when focus is outside inputs (6s Undo) |
| Select text + `1`–`8` | One-key highlight by color (`Key` / `OK` / `Check` / `Issue` / `Idea` / `Todo` / `Draft` / `Note`) |
| Select text + `C` (or `Option/Alt + C`) | Highlight and open inline comment card |
| Select text + `P` | Pin selection to desktop as a Spotlight card |
| `Option/Alt + H` | Quick-highlight selection with default color |
| `Option/Alt + Shift + M` | Pin/collapse the right-side Notes drawer |
| `Option/Alt + Shift + O` | Open/close the centered Wide Overview hub |
| `⌘/Ctrl + Enter` | Save comment only (without touching composer) |
| `⇧ + ⌘/Ctrl + Enter` | Save comment & insert native `Quote` pill into composer |
| `Esc` | Close active popover, wide hub, drawer, or cancel jump |

## Persistence, Security & Auto-Updates

- **Strict User-Data Isolation**: All annotations, settings, and rolling `.bak` backups live in `~/.gemini/config/chat-annotator-data/` (`0700` dir, `0600` files) — completely separate from the plugin directory so reinstalls, auto-updates, and Antigravity app upgrades **never lose your notes or preferences**.
- **Self-Healing Atomic Storage**: Shared cross-process `O_EXCL` file locking with stale-lock reaping, `tmp` + `fsync` + `.bak` + atomic `rename`, automatic `index.json` rebuild, and corrupt-file quarantine to `corrupted/`.
- **Zero-Dependency Auto-Updates (Default On)**: Defaults to **`auto`** across macOS, Windows, and Linux (switchable to `Notify` / `Off` in `⚙` Settings). Enforces HTTPS allowlists, fail-closed **SHA-512 SRI** verification, tar path-traversal/symlink rejection, Windows lock-resilient upgrades, and automatic rollback.
- **Privacy & Hardening**: Zero runtime dependencies, zero `innerHTML` / `eval` / `new Function`, strictly local-first — nothing is ever uploaded to external servers. See [SECURITY.md](SECURITY.md) & [CHANGELOG.md](CHANGELOG.md).

## Local Development & Verification

```bash
npm run audit:release   # Privacy, security, zero-dep & version-parity gate
npm test                # Full unit, resilience, CDP, MCP & Chromium E2E suite
npm run install:plugin  # Sync to local ~/.gemini/config/plugins/chat-annotator
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

[MIT](LICENSE) © 2026 AMortalsOdyssey
