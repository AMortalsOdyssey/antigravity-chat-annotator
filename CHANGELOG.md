# Changelog

**English** | [简体中文](CHANGELOG.zh-CN.md)

## v2.7.4 — Fix Windows Desktop Pin Window Dragging & Harden Fallback Card Drag

### Bug Fixes
- **Windows Native WPF Desktop Pin Dragging (`src/native/pin-windows.ps1`)**:
  - Set `$scroll.Focusable = $false` so WPF's `ScrollViewer` no longer consumes `MouseLeftButtonDown` (`e.Handled = true`) before bubbling to window drag logic.
  - Switched dragging to tunneling `PreviewMouseLeftButtonDown` with `Test-IsInteractiveSource` (handling both `Visual`/`Visual3D` and `FrameworkContentElement`/`ContentElement` such as highlighted `Run` nodes) so toolbar buttons, scrollbars, thumbs, and menu items remain interactive while any body click drags smoothly.
  - Added `Transparent` backgrounds on `$rootGrid`/`$contentPanel`/`$scroll`, `Cursors::SizeAll` on `$outer`, `Cursors::Arrow` + `Hidden` visibility on `$bar` (avoiding hover layout reflow and keeping toolbar visible while dragging), logged `DragMove()` exceptions, and added a pure-WPF pointer-capture fallback drag (`Start-ManualDrag` / `Stop-ManualDrag` with `CompositionTarget.TransformFromDevice` DPI scaling, zero startup `csc.exe`, 100% pure ASCII).
  - Moved `Esc` close handling to `PreviewKeyDown` so it keeps working after clicking toolbar buttons.
- **In-Page Fallback Pin Drag Hardening (`src/client/annotator-client.js`, `src/client/styles.css`)**:
  - Added `user-select: none`, `-webkit-user-select: none`, and `touch-action: none` on `.ag-ann-inpage-pin`, `ev.preventDefault()` on `pointerdown`, `lostpointercapture` cleanup, and zoom-scaled `clampPosition` dimensions.
- **Regression Tests (`tests/desktop-pin.test.mjs`)**:
  - Added static contract assertions for `pin-windows.ps1`, Chromium E2E drag assertions for `.ag-ann-inpage-pin`, and `win32` CI self-test checks covering `scrollFocusable`, `bodyDraggable`, `buttonExcluded`, synthetic `PreviewMouseLeftButtonDownEvent`, and Win32 `GetWindowRect` movement.

## v2.7.3 — Keep Nav Dots, Margin Badges & Watercolor Layer Beneath Fullscreen Host Modals

### Bug Fixes
- **Canvas Overlay Stacking Order (`src/client/styles.css`, `src/client/annotator-client.js`, `src/client/anchor-engine.js`)**:
  - Decoupled `#ag-chat-annotator-margin-layer` from the top-level interactive `#ag-chat-annotator-portal` (`z-index: 2147483000`) and mounted it directly on `document.body` while sharing light/dark CSS tokens and syncing `data-theme`.
  - Lowered canvas decoration layers so they stay cleanly beneath fullscreen table/chart modals (`z-index: 5000`), sidebars/splitters (`z-index: 20–50`), and host toasts (`z-index: 7000`), matching the native navigator rail dots: `#ag-chat-annotator-paint-layer` (`9979` → `15`), `#ag-chat-annotator-margin-layer` / `.ag-ann-margin-layer` (`9981` → `16`), `.ag-ann-nav-dot` (`2147483001` → `1`), and `.ag-ann-margin-badge` (`z-index: 2`).
  - Expanded internal UI guards to `isInsideOwnUi()` (covering `#ag-chat-annotator-portal`, `#ag-chat-annotator-margin-layer`, and `#ag-chat-annotator-paint-layer`) and added `ag-chat-annotator-margin-layer` to `anchor-engine.js` `IGNORED_IDS` so margin badges stay clickable without triggering outside-click dismissal.
  - Added a Chromium E2E layering regression test in `tests/onboarding-jump-session.test.mjs`.

## v2.7.2 — Fix Cross-Session Jump Navigation, Click-Open Drawer Auto-Collapse & Windows PS 5.1 Pin

### Bug Fixes
- **Cross-Session Highlight Navigation (`src/client/annotator-client.js`)**:
  - Updated `navigateToConversation()` to click the nested `<a href="/c/<cascadeId>">` inside sidebar rows (where Antigravity attaches its real `ButtonLink.onActivate` handler) instead of the inert outer `div[data-testid="conversation-row-sidebar"]`.
  - Added a TanStack Router fallback (`findHostRouter()` scanning candidate React fiber roots in priority order) for virtualized/collapsed sidebar sessions not mounted in the DOM, plus a guarded HTTP/HTTPS `history.pushState` + `popstate` fallback.
  - Fixed an async-render race on cached target sessions where `pendingJump` cleared and fired `toastNotVisible` before message text mounted; bypassed re-anchor throttling while targeting a pending jump and added scheduled post-switch sync retries (`140 / 420 / 950ms`).
- **Drawer Auto-Collapse After Click / Leave (`src/client/annotator-client.js`)**:
  - Clicking the **Notes** pill (including gentle clicks on the hover-open drag bridge) now keeps `drawerHoverMode = true` so moving the cursor away always collapses the drawer smoothly instead of silently locking it open; clicking card jumps also preserves auto-collapse mode.
  - Fixed direct leaves from the pill outside the drawer, prevented `drawer.mouseleave` from swallowing edge exits, added instant collapse on outside `mousedown` and `window.blur`, and auto-blurred drawer `<select>` filters on change / outside pointer movement so they cannot trap the drawer open (while keeping search `<input>` focus guard intact).
- **Windows PowerShell 5.1 Desktop Pin Fixes (`src/native/pin-windows.ps1`, `src/desktop-pin.mjs`, included from post-v2.7.1 commits)**:
  - Passed `-InputFormat None -NonInteractive` with `CREATE_NO_WINDOW`, fixed the PS 5.1 label constructor bug, dropped startup `csc.exe` dependency, and logged stderr for easier diagnosis.

## v2.7.1 — Fix Invisible Windows WPF Desktop Pin & Stabilize macOS CI

### Bug Fixes
- **Windows Desktop Pin Visibility & Hardening (`src/native/pin-windows.ps1`, `src/desktop-pin.mjs`)**:
  - Fixed a silent no-window bug on Windows caused by spawning PowerShell with `windowsHide: true`, `detached: true`, and `-WindowStyle Hidden`, which applied Win32 `STARTF_USESHOWWINDOW = SW_HIDE` to WPF's first `$win.ShowDialog()` call. Removed `-WindowStyle Hidden`, resolved the full `powershell.exe` path, and added an explicit double-reveal sequence (`Show` → visibility bounce → Win32 `ShowWindow(SW_SHOW)` / `SetWindowPos(HWND_TOPMOST)` + `Dispatcher.Run()`).
  - Converted `pin-windows.ps1` to 100% pure ASCII (`[char]` escapes for UI labels and bullets) to prevent codepage corruption on Chinese Windows PowerShell 5.1, added explicit `Thickness`/`CornerRadius` helpers, `ScrollViewer` overflow protection, multi-line `Run` wrapping, full 8-color `fillColorArgb` + `hitTextColor` support, `try/catch` error logging into `daemon.log`, and graceful `inpage-fallback` if spawning fails.
  - Added a real Windows WPF self-test in `tests/desktop-pin.test.mjs` executed on `windows-latest` CI.
- **Drawer Focus Guard & macOS CI Stability**:
  - Removed the discrete `visibility` transition from `.ag-ann-drawer[data-open="1"]` and added a `focusin` handler to cancel pending hover-close timers immediately when focusing drawer inputs.
  - Unified `tests/hover-drawer.test.mjs` on `tests/helpers/chrome.mjs` with double-`rAF` flush and focus diagnostics, and relaxed the shared-CI 500 KB fallback scan budget in `tests/archive-and-stress.test.mjs`.

## v2.7.0 — 8-Color Editorial Dual-Token Palette, Textbook Watercolor & Tinted Brushes, and Locate-Only List Jump

### Palette, Brushes & Readability
- **Expanded 4 → 8 Semantic Colors (`1`–`8`)**: Added **Violet (`Idea`)**, **Orange (`Todo`)**, **Lime (`Draft`)**, and **Slate (`Note`)** alongside **Amber (`Key`)**, **Sage (`OK`)**, **Cobalt (`Check`)**, and **Coral (`Issue`)** across in-chat highlights, Desktop Spotlight Pins, MCP tools, and the MCP App Hub.
- **Editorial Dual-Token Harmony (Light & Dark)**: Paired soft translucent pastel backgrounds/strokes with deep same-hue foreground ink in Light mode, and translucent jewel washes with luminous pastel text in Dark mode — fixing dark-on-red readability and unifying text + stroke color across all 4 brushes (`Marker`, textbook lower-band `Watercolor` combining `::highlight()` text tint with the SVG wash, `Underline`, and `Wavy`).
- **Dynamic Brush Previews & Responsive 8-Swatch Popover**: Updated brush dropdown samples to reflect the active `data-color`, tuned wavy underline offset to `3px`, and widened the popover header to `416px` with clean two-row wrapping so all 8 swatches, brush selector, and action buttons stay crisp without crowding.

### Interaction Refinement
- **Locate-Only Annotation List Click**: Clicking a note quote or `↑` button in the Notes drawer or Wide Overview (including cross-conversation jumps) now cleanly scrolls the passage to center and flashes the highlight without opening the detail popover (any stale popover closes automatically). Clicking the explicit comment icon (`💬`), clicking the highlight directly in chat, or clicking a margin badge still opens the inline edit/comment popover.

## v2.6.5 — Draggable 3-Edge Magnetic Notes Pill, Hover-Open Drag Bridge & Dynamic Find-Bar Auto-Dodge

### Interaction & Adaptive Layout
- **Hover-Open In-Place Drag Bridge (Plan B)**: When hovering the **Notes** pill expands the drawer in place, the pill stays visibly grab-ready (`cursor: grab`, subtle grip dots) while the cursor remains within `16px` of the hover origin — press & slide (`>4px`) to immediately tuck the drawer away and drag the pill, click (`≤4px`) to pin the drawer open, or move `>16px` into the drawer to instantly unlock `×` and all drawer controls with zero misclicks.
- **3-Edge Magnetic Docking (`right` / `left` / `top`)**: Drag the pill anywhere inside the active split pane with live frosted snap preview; releasing snaps smoothly onto the nearest of the **Right**, **Left**, or **Top** edges (never floating over center chat content), persists `fabDock: { edge, ratio }` to `settings.json`, and anchors the drawer automatically to the docked edge.
- **Future-Proof Dynamic `⌘F / Ctrl+F` Auto-Dodge**: Uses selector-agnostic live geometry detection + `ResizeObserver` (zero hardcoded heights) to detect overlapping Find bars or top floating overlays of any height (including Find+Replace growth or future Antigravity UI changes), gliding smoothly out of the way and returning automatically once dismissed without altering your saved dock position.

## v2.6.4 — Full English & Chinese Bilingual Repository, npm Package, CLI & MCP Messages

### Internationalization & Documentation
- **Complete Bilingual Docs (GitHub & npm)**: Promoted native English documentation to `README.md` and `CHANGELOG.md` alongside full Simplified Chinese counterparts (`README.zh-CN.md` & `CHANGELOG.zh-CN.md`), and made `CONTRIBUTING.md` and `SECURITY.md` bilingual. All bilingual docs are bundled inside the published npm tarball and copied on `install`.
- **Locale-Aware Bilingual CLI (`bin/cli.mjs`)**: Automatically detects `zh` vs `en` from system locale (with optional `--lang zh|en` flag) for `install`, `update`, `uninstall`, `backup`, and `help` output while keeping `doctor` machine-readable JSON.
- **Bilingual Plugin & MCP Metadata**: Updated `plugin.json` (`description` and `suggestedPrompts`) and `src/mcp-server.mjs` summaries/fallbacks so both English and Chinese users get clear native experiences out of the box.

## v2.6.3 — Global `⌥D` / `Alt+D` & `⌥/Alt + Click` Hover Delete (Composer-Safe)
- Added window-capture `⌥D` (macOS, supporting both `∂` and `KeyD`) / `Alt+D` (Windows/Linux) hover delete that works **even while the cursor stays focused inside the chat composer** — zero character pollution, focus preserved, IME `isComposing` safe, and 100% pass-through when not hovering a highlight.
- Added one-handed `⌥/Alt + Click` on any highlighted text for instant deletion without opening the edit popover (6-second Undo).
- Preserved bare `D` / `Backspace` / `Delete` outside editable inputs and synchronized all bilingual tooltips, toasts, and docs.

## v2.6.2 — Restore Antigravity Sidebar Drag-to-Split (`role="menu"` Fix)
- Removed static `role="menu"` from the hidden Quick-Clear dropdown (`ag-ann-clear-menu`) and attached it dynamically only while expanded, preventing Antigravity's sidebar drag-to-split engine (`Xee`) from blocking pane dragging.

## v2.6.1 — Native `navigateTo(stepIndex)` Jump Inside Aggregated Nav Bars & Refined Rail Ticks
- Upgraded `tryNavigatorTurnJump()` to invoke Antigravity's native `navigateTo(startStepIndex)` for 1-step teleportation directly to any turn inside collapsed chapter bars (with DOM click & paginated loading fallbacks).
- Refined side-rail markers into subtle `4.5×4.5px` dots for single turns and `2.5×10px` vertical ticks for aggregated groups.

## v2.6.0 — Standalone Cold-Start Onboarding, Exact `turnIndex` Jump & Session Name Cards
- Added zero-dependency `src/host-bootstrap.mjs` to auto-configure standalone CDP launchers across macOS, Windows, and Linux without requiring Obsidian Prism, plus a gentle one-time bare-host relaunch prompt.
- Recorded exact `turnIndex` / `stepIndex` / `sectionTitle` / `insideCollapsible` per annotation (with automatic backfill on visible legacy marks), multi-stage jump with `<details>` reveal and paginated loading, and Session Name headers across all cards & popovers.

## v2.5.4 — npm OIDC Trusted Publishing (`--provenance`) & Windows CI Stress Budget
- Activated GitHub Actions OIDC Trusted Publishing with SLSA provenance attestations and tuned Windows NTFS atomic-write stress test timing budgets.

## v2.5.3 — Split-Pane Anchored Drawer & Adaptive Width
- Anchored `positionDrawer()` strictly inside the active horizontal/vertical split pane with adaptive width (`248px–364px`) and compact narrow-pane layout (`data-compact="1"`).

## v2.5.2 — CoreAnimation Double-Buffered Zero-Flash Vector Zoom on macOS
- Added a transparent CoreAnimation `coverLayer` + double-rAF `zoomPainted` handshake in `pin-macos.jxa` to eliminate the single-frame flash when committing `WKWebView.pageZoom`.

## v2.5.1 — 83fps GPU Smooth Wheel Zoom for Desktop Spotlight Pins
- Upgraded macOS desktop pin zoom to ~83fps `CATransform3DMakeScale` exponential damping with automatic `WKWebView.pageZoom` vector settle after 75ms, plus smoother multiplicative curves and WPF `CubicEase` animations on Windows.

## v2.5.0 — Silky Hover-Expand / Leave-Collapse Drawer on Top-Right FAB
- Upgraded the top-right **Notes** pill to expand on hover (`85ms` intent delay) and collapse on leave (`240ms` grace) with GPU spring transitions, input/dropdown locks, and `550ms` close anti-bounce.

## v2.4.1 — Zero-Ghost-Window Guards & macOS JXA Copy-Image Crash Fix
- Hardened `pin-macos.jxa` and `desktop-pin.mjs` with mouse-transparent startup, 2.5s unrendered self-destruct, `WKNavigationDelegate` crash cleanup, 8s parent/DOM heartbeats, and `.active-pins.json` orphan reaping; fixed JXA `SIGABRT` crashes on JS callbacks and 2× Retina PNG copy.

## v2.4.0 — Unified Drawer Quick-Clear (Highlights & Comments) Across All Scopes
- Added a unified **Clear ▾** menu across **This Chat / This Project / All** to independently clear highlight-only marks or commented notes with Archived protection and 8-second atomic Undo.

## v2.3.0 – v2.3.2 — Pure-Vector Semantic Desktop Pin & Performance Hardening
- Rebuilt desktop pinning from screenshot capture to pure-vector semantic blocks (zero flash, zero half-cut text, lossless `60%–240%` zoom, Focus/Original toggle, hover-only controls, right-click Copy Image only).
- Eliminated `reanchorRuns` spin loop (from 1,612 down to locked `1`), cut `buildTextIndex` latency by ~49%, fixed hover `×` jitter and host capture selection clearing.

## v2.1.0 – v2.2.0 — Desktop Spotlight Pin, Archived/Deleted Lifecycle & Stress Hardening
- Introduced always-on-top Desktop Spotlight Pin with Gaussian-blurred context, collapsible **Archived** drawer synced with host conversation lifecycle, and hard memory/disk/RPC caps tested against 10,000-highlight floods and 10 MB selections.

## v1.8.0 – v2.0.0 — Open-Source Release, Split-Pane Support, Click-Badge Default & Bilingual Windows Support
- Open-sourced under MIT on GitHub & npm with isolated `~/.gemini/config/chat-annotator-data/` storage, `.bak` self-healing, SHA-512 SRI auto-updates (`auto` default), horizontal/vertical split-pane rendering, minimalist Click-Badge default mode, full EN/ZH i18n, and Windows compatibility.

## v1.0.0 – v1.7.3 — Core Zero-DOM Highlighter, Native Quote Reuse, Wide Hub & Official MCP App
- Built the core `CSS.highlights` + W3C `TextQuoteSelector` engine, native Lexical `Quote ⌘L` pill reuse, zero-jitter Drawer + Wide Hub + Official MCP App (`ui://chat-annotator/hub.html`), 4 semantic colors × 4 brushes, and native Quote/Side auto-cancel.
