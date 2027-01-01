# Changelog

[English](CHANGELOG.md) | **简体中文**

## v2.7.4 — 修复 Windows 置顶图钉窗口无法拖动并加固页内降级卡片拖拽

### 问题修复
- **修复 Windows 原生 WPF 置顶卡片无法拖动（`src/native/pin-windows.ps1`）**：
  - 将 `$scroll.Focusable` 设为 `$false`，解决 WPF `ScrollViewer` 默认聚焦吞掉 `MouseLeftButtonDown`（标记 `e.Handled = true`）导致冒泡到 `$win` 的 `DragMove()` 无法触发的问题。
  - 改用隧道事件 `PreviewMouseLeftButtonDown` 与兼容 `Visual`/`Visual3D` 及 `FrameworkContentElement`/`ContentElement`（如高亮 `Run` 文本）的 `Test-IsInteractiveSource` 判断，排除工具栏按钮、滚动条、滑块与菜单项，正文任意位置均可拖动。
  - 为 `$rootGrid`/`$contentPanel`/`$scroll` 补充 `Transparent` 背景，`$outer` 设 `Cursors::SizeAll` 光标，`$bar` 设 `Cursors::Arrow` 并由 `Collapsed` 改为 `Hidden`（消除悬停重排，拖拽期间保持显示）；不再静默吞掉 `DragMove()` 异常，并在抛错时自动回退到纯 WPF 指针捕获拖拽（`Start-ManualDrag` / `Stop-ManualDrag` + `CompositionTarget.TransformFromDevice` DPI 换算，启动零 `csc.exe`，保持 100% 纯 ASCII）。
  - 将 `Esc` 关闭改为 `PreviewKeyDown`，确保点击工具栏按钮后仍可用快捷键关闭。
- **加固页内降级悬浮卡片拖拽（`src/client/annotator-client.js`、`src/client/styles.css`）**：
  - 为 `.ag-ann-inpage-pin` 增加 `user-select: none`、`-webkit-user-select: none` 与 `touch-action: none`；`pointerdown` 补 `ev.preventDefault()`，监听 `lostpointercapture`，并按当前 `scale` 计算边界钳制尺寸。
- **回归测试（`tests/desktop-pin.test.mjs`）**：
  - 补充 `pin-windows.ps1` 静态契约检查、页内降级卡片 Chromium E2E 拖拽位移断言，以及 `windows-latest` CI `win32` 实机自检（`scrollFocusable`、`bodyDraggable`、`buttonExcluded`、合成 `PreviewMouseLeftButtonDownEvent` 与 Win32 `GetWindowRect` 位移验证）。

## v2.7.3 — 修复左侧导航红点、页边徽章与水彩层穿透全屏表格/图表弹窗

### 问题修复
- **画布装饰层解耦与层叠顺序修正（`src/client/styles.css`、`src/client/annotator-client.js`、`src/client/anchor-engine.js`）**：
  - 将 `#ag-chat-annotator-margin-layer` 从顶层交互容器 `#ag-chat-annotator-portal`（`z-index: 2147483000`）解耦，改为直接挂载在 `document.body` 下并共享明暗双主题 CSS 变量、同步 `data-theme`。
  - 下调画布装饰层级，使其在展开全屏表格/图表弹窗（`z-index: 5000`）、侧栏/顶栏/分屏线（`z-index: 20–50`）与宿主 Toast（`z-index: 7000`）时与原生导航黑点一致保持在下方：`#ag-chat-annotator-paint-layer`（`9979` → `15`）、`#ag-chat-annotator-margin-layer` / `.ag-ann-margin-layer`（`9981` → `16`）、`.ag-ann-nav-dot`（`2147483001` → `1`），并为 `.ag-ann-margin-badge` 设置 `z-index: 2`。
  - 统一将插件自有 UI 守卫扩为 `isInsideOwnUi()`（覆盖 `portal`、`margin-layer` 与 `paint-layer`），并将 `ag-chat-annotator-margin-layer` 加入 `anchor-engine.js` 的 `IGNORED_IDS`，保证正常阅读态下点击右侧评论徽章不会误触发外部点击关闭。
  - 在 `tests/onboarding-jump-session.test.mjs` 新增全屏表格/图表弹窗层叠 Chromium E2E 回归测试。

## v2.7.2 — 修复跨会话高亮跳转、点击抽屉移开不收起与 Windows PS 5.1 置顶

### 问题修复
- **修复跨 Session 高亮跳转失效（`src/client/annotator-client.js`）**：
  - `navigateToConversation()` 改为优先点击侧栏行内部真正绑定 `ButtonLink.onActivate` 的 `<a href="/c/<cascadeId>">`，解决旧版仅点击无事件监听的外层 `div[data-testid="conversation-row-sidebar"]` 导致无响应的问题。
  - 当侧栏虚拟滚动列表未挂载目标会话（或项目折叠）时，新增宿主 TanStack Router 兜底（`findHostRouter()` 按优先级逐个扫描候选 React fiber），并保留受协议保护的 HTTP/HTTPS `history.pushState` + `popstate` 回退。
  - 修复目标会话命中本地缓存但正文仍在异步渲染时的 `pendingJump` 提前失败竞态与重锚节流问题，补齐切会话后 `140 / 420 / 950ms` 重试同步。
- **修复点击「标记」后鼠标移开抽屉不收起（`src/client/annotator-client.js`）**：
  - 点击「标记」按钮（含悬停展开拖拽桥上的轻点）统一保持 `drawerHoverMode = true` 移开自动收起，不再静默转为永久固定态；点击卡片跳转时也确保处于自动收起态。
  - 补齐从悬浮按钮直接移出抽屉外自动收起、点击外部聊天区域立即收起、`window.blur` 自动收起、修复 `drawer.mouseleave` 误吞边缘移出，并在 `<select>` 筛选改选或鼠标移出后自动 blur 防锁死（完整保留搜索框 `<input>` 聚焦输入期间防误收）。
- **合入 v2.7.1 后的 Windows PowerShell 5.1 桌面置顶修复（`src/native/pin-windows.ps1`、`src/desktop-pin.mjs`）**：
  - 补充 `-InputFormat None -NonInteractive` 与 `CREATE_NO_WINDOW`，修复 PS 5.1 标签构造 bug、移除启动期 `csc.exe` 依赖并记录 stderr 日志。

## v2.7.1 — 修复 Windows 桌面置顶无反应（隐身启动）并稳定 macOS CI

### 问题修复
- **修复 Windows 点击图钉置顶无窗口显示（`src/native/pin-windows.ps1`、`src/desktop-pin.mjs`）**：
  - 根因：`windowsHide: true` + `detached: true` 叠加 `-WindowStyle Hidden` 会向进程传入 Win32 `STARTF_USESHOWWINDOW = SW_HIDE`，吞掉 WPF 首次 `$win.ShowDialog()` 的显示指令，导致窗口后台运行却始终不可见。现已移除 `-WindowStyle Hidden`、解析完整 `powershell.exe` 路径，并在脚本内使用双阶段显式显示（`Show` → 可见性重置 → Win32 `ShowWindow(SW_SHOW)` / `SetWindowPos(HWND_TOPMOST)` + `Dispatcher.Run()`）。
  - 将 `pin-windows.ps1` 全部转为纯 ASCII（中文按钮与符号改用 `[char]` 编码，彻底杜绝中文 Windows PowerShell 5.1 编码乱码），补齐显式 `Thickness`/`CornerRadius` 构造、`ScrollViewer` 溢出保护、多行 `Run` 自动换行、8 色 `fillColorArgb` + `hitTextColor`、异常写入 `daemon.log` 以及启动失败自动回退页内悬浮卡片（`inpage-fallback`）。
  - 在 `tests/desktop-pin.test.mjs` 新增真实 Windows WPF 自检测试，由 GitHub Actions `windows-latest` CI 直接实测验证。
- **抽屉聚焦防收起与 macOS CI 稳定性修复**：
  - 移除 `.ag-ann-drawer[data-open="1"]` 的离散 `visibility` 过渡，并补齐 `focusin` 立即取消悬停关闭定时器。
  - `tests/hover-drawer.test.mjs` 统一复用 `helpers/chrome.mjs` 并补充双 `rAF` 刷新与聚焦诊断信息；适当放宽 `tests/archive-and-stress.test.mjs` 在共享 CI 上的 500 KB 基准耗时上限。

## v2.7.0 — 8 色杂志级双色相调色板、教材感水彩与文字同色笔刷，以及列表点击仅定位不弹窗

### 配色、笔刷与可读性升级
- **语义色由 4 色扩充至 8 色（快捷键 `1`–`8`）**：在原有的 **琥珀（重点） / 青苔（确认） / 钴蓝（待查） / 珊瑚（问题）** 基础上，新增 **紫罗兰（灵感） / 暖橙（待办） / 青柠（思路） / 岩灰（备注）**，同步覆盖页内高亮、桌面置顶卡片、MCP 工具与 MCP App 总览看板。
- **HTML 报告同款双色相配对（亮 / 暗双模式）**：亮色模式下采用「柔和浅彩底/笔触 + 同色系深色文字」，暗色模式下采用「通透宝石底色 + 柔和亮彩文字」，彻底告别红底黑字不清的问题，并让全部 4 种笔刷（**背景色 / 教材下沿水彩笔 / 下划线 / 波浪线**）文字与笔触色彩统一（水彩笔通过 `::highlight()` 着色文字 + SVG 下半带水彩双层叠绘实现）。
- **动态笔刷预览与 8 色弹层头自适应**：笔刷下拉预览随当前 `data-color` 动态着色，波浪线下移至 `3px` 更舒展，弹层宽度微调至 `416px` 并启用头部双行弹性换行，8 颗色点、笔刷下拉与操作按钮排布清爽零重叠。

### 交互精简
- **列表点击仅定位不弹详情窗**：在右侧抽屉或宽屏总览中点击标记正文或 `↑` 定位按钮（含跨会话跳转）时，仅平滑滚动居中并闪烁高亮该原文（自动收起遗留旧弹层），不再自动打开详情编辑浮层；需要查看/补充评论时，可点击卡片上的 `💬` 评论图标、正文内的高亮或页边角标打开详情弹层。

## v2.6.5 — 「标记」按钮支持悬停原位拖动、三边磁吸停靠与 `⌘F/Ctrl+F` 搜索栏动态避让

### 交互与自适应布局升级
- **悬停原位拖拽桥（方案 B 增强版）**：鼠标悬停「标记」按钮原地展开抽屉后，在光标未移出原落点 `16px` 期间，按钮保持柔和可抓起态（`cursor: grab` + 极简 6 点手柄）浮于原位——直接按下滑动（`>4px`）自动收起抽屉并拖动按钮；原地轻点（`≤4px`）固定展开抽屉；鼠标挪出 `16px` 进入抽屉后立刻隐藏按钮并解锁 `×` 关闭与全部面板操作，彻底告别想挪按钮却误点关闭的痛点。
- **三边磁吸停靠（右边 / 左边 / 最上方）与持久化**：拖动时在当前分屏边缘实时展示半透明虚线磁吸预览槽，松手以弹簧动效吸附至最近的 **右边 / 左边 / 顶边**（绝不悬浮挡住正文），位置以 `fabDock: { edge, ratio }` 持久化写入 `settings.json`，抽屉展开方向与位置同步自动跟随停靠边。
- **面向未来版本的 `⌘F / Ctrl+F` 动态避让**：不硬编码高度或单一选择器，结合语义/浮动 `<input>` 几何碰撞检测、`focusin/focusout` + `⌘F/Esc` 零轮询触发与 `ResizeObserver` 动态追踪——无论搜索栏是单行 `40px`、展开替换 `90px` 或未来宿主改版高度变化，按钮都会平滑让位并在搜索栏关闭后自动归位，且不污染已保存的停靠位置。

## v2.6.4 — GitHub 仓库、npm 包、CLI 与 MCP 全链路中英双语升级

### 双语化与开源文档完善
- **GitHub & npm 全套中英双语文档**：`README.md` 与 `CHANGELOG.md` 升级为英文主版并置顶语言切换栏，同步提供完整中文版 `README.zh-CN.md` 与 `CHANGELOG.zh-CN.md`；`CONTRIBUTING.md` 与 `SECURITY.md` 全面改为中英双语对照，所有双语文档均随 npm 包一并分发与安装。
- **CLI 命令行中英双语自动适配（`bin/cli.mjs`）**：根据系统语言环境自动切换中/英文输出（支持 `--lang en` / `--lang zh` 手动指定），覆盖 `install`、`update`、`uninstall`、`backup` 与帮助文档（`doctor` 保持纯 JSON 输出）。
- **插件清单与 MCP 返回双语化**：`plugin.json`（描述与推荐提示词）及 `src/mcp-server.mjs` 摘要/空结果文案同步升级为中英双语友好格式。

## v2.6.3 — 支持 `⌥D` / `Alt+D` 与 `⌥/Alt + 点击` 悬停全局秒删（彻底解决光标在输入框内无法快捷键删除问题）

### 交互效率升级
- **全局悬停速删 `⌥D`（macOS）/ `Alt+D`（Windows/Linux）**：
  - 在 `window` 捕获阶段拦截组合键（兼容 macOS `Option+D` 产生的 `∂` 字符与物理 `KeyD`），当鼠标悬停在任意高亮（或刚点标完成）时，**即使光标仍停留在底部聊天输入框中，也能一键删除该高亮并支持 6 秒撤销**，同时彻底阻止向输入框写入 `d` / `∂` 且自动避让中文输入法组词态（`isComposing`）；未悬停高亮时 100% 透传零干扰。
- **单手 `⌥/Alt + 点击` 高亮瞬删**：按住 `Option` / `Alt` 直接点击任意已高亮文本即可原地秒删（不弹编辑框，支持 6 秒撤销）。
- **保留原有单键体验与双语提示同步**：光标不在编辑框时仍保留单键 `D` / `Backspace` / `Delete` 与悬停 `×` 删除；同步更新中英文悬停提示、删除按钮 tooltip、Toast 与 README 快捷键文档。

## v2.6.2 — 修复隐藏清空菜单残留 `role="menu"` 导致 Antigravity 侧栏会话无法拖拽分屏

### 关键兼容性修复
- **恢复 Antigravity 左侧会话拖拽分屏（左/右/上/下并排）**：
  - 修复 `v2.4.0`（`1dc20ae`）引入的持久抽屉内 `ag-ann-clear-menu` 在隐藏（`display: none`）状态下仍保留 `role="menu"` 属性，触发 Antigravity 侧栏拖拽引擎（`Xee`）中 `document.querySelector('[role="menu"]')` 全局守卫从而拦截所有侧栏会话拖拽的问题。
  - 改为仅在「清空 ▾」下拉菜单真正展开可见时动态挂接 `role="menu"`，收起菜单、切入设置页或关闭抽屉时立即移除，确保任何时候均不干扰宿主拖拽分屏。

## v2.6.1 — 聚合竖线条原生 `navigateTo(stepIndex)` 一步直达 & 左侧导航标记样式微调

### 精准跳转与视觉打磨
- **聚合竖线条内部任意轮次 O(1) 原生直达**：`tryNavigatorTurnJump()` 优先调用 Antigravity 左侧导航原生 `navigateTo(startStepIndex)`，即使目标标记被折叠聚合在顶部竖线条（如 `23 turns` 章节聚合条）的第 15 轮中，也能 1 次直接精准瞬移加载对应轮次（保留纯 DOM 按钮点击与渐进式 `Load older messages` 双层兜底）。
- **左侧导航条标记按形态精细化**：单轮圆点旁调整为克制柔和的 `4.5×4.5px` 微光圆点，顶部聚合竖线条旁改为 `2.5×10px` 同形态极细竖色标（同一聚合段内多条高亮自动去重），与官方导航条视觉更融洽且零交互干扰。

## v2.6.0 — 独立零门槛冷启动引导、长会话精确 `turnIndex` 导航直达与全入口 Session Name 展示

### 核心能力升级与问题修复
- **独立零门槛冷启动（不依赖 Obsidian Prism）**：
  - 新增跨平台零依赖模块 `src/host-bootstrap.mjs` 并接入 CLI 与守护进程：`install` 默认自动为 macOS 创建不改官方签名的无损启动器 `~/Applications/Antigravity (Chat Annotator).app`、为 Windows 桌面/开始菜单快捷方式补全 `--remote-debugging-port=0`、为 Linux 创建 `.desktop` 入口（`--no-launcher` 可跳过，`uninstall` 自动还原）；守护进程检测到裸启动且未安装 Obsidian Prism 时每进程最多弹出一次温和重启引导，与 Obsidian Prism 零冲突静默共存。
- **长会话精确 `turnIndex` 记录、老标记自动回填与 O(1) 导航直达**：
  - 修复超长分页会话中点击早期标记提示「该原文当前未展开或不在视口中」的问题：每个新标记精确采集与官方左侧导航同源的 `turnIndex`、`stepIndex`、`turnTotal`、`sectionTitle` 与 `insideCollapsible`，已存在老标记命中解析后自动回填。
  - 跳转升级为多阶段自动定位：优先展开匹配的闭合 `<details>`，其次经 Antigravity 左侧导航 O(1) 直达对应轮次（跨章节自动展开章节组），无 `turnIndex` 的老标记先按创建时间戳快查再平滑渐进触发 `Load older messages`（带实时进度与取消按钮），同步支持跨会话直达长会话早期标记。
  - 在抽屉、宽屏总览、弹层与 MCP App 卡片展示 `#N` 轮次徽标，并在左侧导航条旁以零 DOM 侵入浮层点亮对应轮次的语义色高亮圆点。
- **全入口标记展示 Session Name & 自动纠偏项目名**：
  - 为抽屉（「本会话 / 本项目 / 全部」）、宽屏总览、原文弹层、悬浮提示与 MCP App 的每条标记卡片顶部新增单行省略 Session Name；优先从顶栏面包屑与侧栏项目头提取干净的 `projectName` 与 `conversationTitle`，并自动自愈历史 UUID 项目名。

## v2.5.4 — 启用 npm OIDC 溯源自动发布 & 修复 Windows CI 原子写入压测阈值

### 发布工程与跨平台 CI 加固
- **启用 GitHub Actions OIDC Trusted Publishing（`--provenance`）**：首次通过 npm OIDC 无静态 Token 免密渠道完成官方发布并附带密码学构建溯源认证，同时激活 npm Trusted Publisher 配置。
- **修复 `windows-latest` CI 压测偶发超时**：为 `tests/archive-and-stress.test.mjs` 中 500 次连续 `fsync + .bak + rename` 原子写入压测按平台放宽 Windows NTFS + Defender 实时扫描的时间预算（`win32` 90s / POSIX 保持 15s），使 Ubuntu / macOS / Windows 三平台 CI 全绿。

## v2.5.3 — 分屏模式下抽屉精准锚定在当前活跃分屏内并自适应宽高

### 问题修复与响应式适配
- **修复分屏状态下抽屉展开到右侧另一分屏的定位问题**：
  - `positionDrawer()` 不再硬编码贴靠整窗最右边缘（`right: 12px`），而是严格锚定在**当前活跃分屏窗格的右上角**（直接从该分屏的「标记」悬浮按钮原地展开），支持横向分屏（左/右分屏）、纵向分屏（上/下分屏）与多格平铺，拖动分屏分割线或切换活跃窗格时实时跟随。
- **分屏自适应宽高与窄屏紧凑布局**：
  - 根据活跃分屏宽度动态缩放抽屉宽度（宽屏 `364px`、中等分屏按约 `60%` 比例自适应、窄分屏平滑收缩至 `248px–332px` 并自动启用 `data-compact="1"` 紧凑排版），纵向分屏自动限制在当前窗格高度内（超矮窗格自动在视口内保底展开），确保任何分屏比例下都不越界、不遮挡相邻分屏、0px 溢出。

## v2.5.2 — 消除 macOS 桌面置顶缩放结束时的单帧闪烁（双缓冲遮罩 + 双 rAF 提交）

### 视觉无闪烁优化
- **双缓冲零闪烁矢量提交（`pin-macos.jxa` + `desktop-pin.mjs`）**：
  - 修复 `v2.5.1` 在滚轮停稳后从 GPU `CATransform3D` 切换为 `WKWebView.pageZoom` 时，因 WebKit 跨进程重绘存在 `~20ms` 异步窗口而出现的单帧闪烁。
  - 新增纯 CoreAnimation `CALayer` 双缓冲遮罩层（100% 鼠标/滚轮透明、零额外视图开销）：提交 `pageZoom` 前先截取当前画面覆于顶层，在遮罩背后完成 `transform` 复位与 `pageZoom` 矢量重绘，待 WebKit 经双 `requestAnimationFrame` 回传 `zoomPainted` 确认新帧上屏后再瞬间揭幕，全程零白闪、零跳变、丝滑且保持视网膜级矢量清晰。

## v2.5.1 — 桌面置顶卡片滚轮缩放升级为 83fps 纯 GPU 平滑插值 + 停滚矢量锐化

### 缩放手感丝滑度升级
- **macOS `pin-macos.jxa` 双阶段混合矢量缩放**：彻底消除滚轮缩放「一帧一帧硬跳、窗口与文字不同步撕裂」的卡顿感：
  - **滚动过程**：采用约 `83fps`（`12ms`）指数阻尼缓动循环驱动 `CATransform3DMakeScale` 纯 GPU 图层缩放（`CATransaction.setDisableActions(true)` 同步窗口与内容帧、锁定中心锚点零漂移、滚动期间零 WebKit 重排阻塞）。
  - **停滚锐化**：滑动停止 `75ms` 后自动提交 `WKWebView.pageZoom` 矢量重绘，在 `60%–240%` 任意倍率下保持视网膜级矢量清晰度。
- **精细乘法缩放曲线（macOS / Windows / 页内回退统一升级）**：将离散滚轮单格步幅由粗放的 `12%` 线性跳变优化为柔和的 `~7%` 乘法指数曲线并保留 `0.001` 级精度与 `8ms` 高频采样，鼠标滚轮和触控板微滑都如液体般连贯；Windows WPF 同步升级 `140ms CubicEase EaseOut` 硬件补间动画。

## v2.5.0 — 右上角「标记」悬浮按钮悬停自动展开、移出丝滑收起（GPU 弹簧微动效）

### 交互与动效升级
- **悬停展开 / 移出收起抽屉**：鼠标悬停右上角「标记」悬浮按钮（`85ms` 防误触意图延迟）即平滑展开右侧标记抽屉，鼠标移出抽屉后经 `240ms` 容错缓冲自动丝滑收起，无需反复点开和点 `×`；若直接点击悬浮按钮或按 `⌥⇧M` / `Alt+Shift+M`，则进入固定展开态方便长时间浏览。
- **锚点 GPU 弹簧展开与同步交接动画**：抽屉改为持久壳 + 纯 GPU `transform` / `opacity` 双向可中断过渡（以右上角悬浮按钮位置为形变锚点，展开 `300ms cubic-bezier(0.22, 1, 0.36, 1)` 弹簧舒展、收起 `220ms cubic-bezier(0.4, 0, 0.2, 1)` 轻快回收），悬浮按钮同步柔滑让位与归位；收起静止后自动卸载 `backdrop-filter` 与 `will-change`，零后台合成开销，并完整兼容 `prefers-reduced-motion`。
- **完整防误收与防回弹保护**：在抽屉搜索框输入或操作项目/会话下拉框期间自动锁定不误收；收起动画中途鼠标移回立即平滑逆转重展；点击 `×` 或按 `Esc` 关闭后自带 `550ms` 防回弹冷却，绝不因光标留在右上角而弹回。

## v2.4.1 — 彻底根治桌面置顶透明幽灵窗拦截鼠标选字 & 修复 macOS 复制图片崩溃

### 问题修复与底层加固
- **根治「偶尔在页面某区域无法划选文字」问题（macOS 桌面置顶零幽灵窗守卫）**：
  - 修复历史版本 `pin-macos.jxa` 在 WebKit 内容进程异常、加载空白或守护进程升级重启后，可能遗留透明 `NSPanel` 悬停在屏幕上方拦截鼠标事件的问题。
  - `pin-macos.jxa` 启动阶段默认保持 `ignoresMouseEvents = true` 与 `alphaValue = 0.01`，直到 `WKWebView` 完成渲染并回传 `fitSize` 才切换为可见可交互；2.5 秒未完成渲染自动自毁退出。
  - 新增 `WKNavigationDelegate`（`webViewWebContentProcessDidTerminate:` / 导航失败回调）与 8 秒周期性父进程 + DOM 存活心跳：一旦 WebContent 崩溃、页面变白或宿主守护进程退出，立即设为鼠标穿透并终止进程，杜绝任何透明幽灵窗残留。
  - `src/desktop-pin.mjs` 持久化活跃置顶 PID（`.active-pins.json`），守护进程退出时自动调用 `closeAll()` 回收，启动时自动清理历史孤儿置顶进程（含升级前遗留的 `PPID=1` 进程）；Windows `pin-windows.ps1` 同步加入父进程心跳自退出。
- **修复 macOS 置顶卡片悬停显隐与点击「复制 / 复制图片」触发 `SIGABRT` 崩溃**：
  - 修复 JXA 下 `evaluateJavaScriptCompletionHandler(code, $())` 传入空 `$()` 导致悬停或快照时抛出 `NSInternalInconsistencyException` 崩溃的问题，统一传入有效 JS 回调。
  - 修复 JXA 下 `NSBitmapImageRep.representationUsingTypeProperties` 因 `$.NSBitmapImageFileTypePNG` 未定义且传入 `$()` 空参数抛出异常的问题，改用稳定数值枚举 `4` + `$.NSDictionary.dictionary`，实现稳定的 2× Retina PNG 剪贴板复制。

## v2.4.0 — 抽屉新增三栏目「一键清空高亮 / 一键清空评论」（支持本会话 / 本项目 / 全部 + 原子撤销）
- **三栏目统一极简「清空 ▾」下拉菜单**：在侧边抽屉次栏右侧新增常驻 `清空 ▾` 入口，覆盖 **本会话 / 本项目 / 全部** 三个栏目，并自动联动项目/会话下拉筛选条件与实时数量统计：
  - **一键清空高亮**：仅清除当前范围内的纯高亮（无评论标记），完整保留所有带评论的笔记。
  - **一键清空评论**：清除当前范围内所有带评论的标记，完整保留纯高亮。
  - 在「本项目」与「全部」范围下默认仅作用于活跃会话，自动保护「已归档」历史记录不被误清。
- **全链路原子持久化与 8 秒一键撤销（Undo）**：
  - `src/store.mjs` 与 `src/injector.mjs` 新增锁保护的 `clearByScope` 与 `restoreBatch` 接口，清空结果实时广播至所有打开的分屏并同步刷新高亮层；点击顶部/底部提示条「撤销」即可跨多会话原子恢复全部被清空的高亮或评论。
  - 中英文双语文案与亮/暗双主题液态玻璃菜单完整适配。

## v2.3.2 — 修复同步轮询清空重锚冷却、消除 `stderr` 管道 SIGPIPE 隐患与全路径图钉点击加固
- **彻底封死重锚空转漏洞**：修复 `syncConversation()` 每 2.5 秒重建窗格元数据对象时漏拷贝 `lastFullReanchorTs` 与 `lastChildCount`、导致未匹配标注仍每 2.5 秒重锚一次的回归，现长驻运行 `reanchorRuns` 恒定维持在 `1`。
- **消除 `osascript` 偶发无反应与 `SIGPIPE` 隐患**：
  - `src/native/pin-macos.jxa` 恢复同步 `panel.orderFrontRegardless`，避免 macOS `WKWebView` 在离屏 `NSPanel` 上延迟执行 JS / `fitSize` 导致窗口迟迟不显现。
  - `src/desktop-pin.mjs` 恢复 `stdio: 'ignore'` 消除 3 秒关闭 `stderr` 管道可能触发 `SIGPIPE` 杀进程的风险，并在 `daemon.log` 记录置顶拉起与异常退出事件。
  - 为划词图钉按钮（`.ag-ann-quick-pin`）与已有高亮弹层图钉按钮（`.ag-ann-pop-pin`）补齐 `svg { pointer-events: none }`、`window` 捕获期 `pointerdown + mousedown` 双保险与客户端 `lastPinDebug` 诊断轨迹。

## v2.3.1 — 页面流畅度大幅优化、修复悬停 `×` 删除失效与遮挡选区、根治图钉点击无响应与多屏层级
- **彻底解决页面卡顿与掉帧**：
  - 修复未匹配/折叠/滚动出屏标注导致的无限重锚死循环（此前每次微弱 DOM 变动均触发全量 3.5 万字 TreeWalker 扫描与全页样式重算，实测 26 分钟内累计高达 1,612 次；现增加结构变化检测与 2.5s 冷却门控，且高亮集合未变化时跳过 `CSS.highlights` 写入）。
  - `anchor-engine.js` 的 `collectTextNodes` 改用 `SHOW_ELEMENT | SHOW_TEXT` O(1) 整棵子树拒绝，索引构建提速 4–6 倍。
  - 优化 `scroll` 捕获监听：无水彩笔与无评论徽章时滚动路径实现零 DOM 读写、零 `getBoundingClientRect` 布局抖动；移除常驻悬浮「标记」按钮上的 `backdrop-filter: blur(20px)` 消除滚屏持续 GPU 重绘；`splitRootObserver` 仅响应真正的分屏结构增删，`themeObserver` 移除对 `<html> style` 的监听。
- **修复悬停删除按钮 `×` 点击无效果与遮挡文字选区**：
  - 修复 `mousemove` 在 `ev.buttons !== 0` 时未放行 `quickDelEl`、导致按下鼠标微抖 1px 即把 `×` 销毁在 `click` 之前的竞态；新增捕获期 `pointerdown` 左键即删与幂等防重保护。
  - 将 `×` 按钮改定位至首行外侧右上角并收紧热区（`22×22px` + `4px` 外扩），不再压在多行段落正文中间阻断划词选择。
- **根治图钉置顶点击无响应与闪一下消失**：
  - 在 `window` 捕获期 `pointerdown` 优先拦截图钉与高亮按钮，并对选区范围做不可变快照，彻底规避宿主 Antigravity 捕获期清选区导致按钮被 `selectionchange` 提前销毁而无反应的问题。
  - macOS 原生 `pin-macos.jxa` 升级为 `NSStatusWindowLevel` + 显式 `globalThis.__agPinKeepAlive` 防止 JSC GC 回收委托/定时器，并按 Quartz→AppKit 全局坐标正确识别双屏/副屏定位；`desktop-pin.mjs` 补齐原生进程 `stderr` 异常日志捕获。

## v2.3.0 — 桌面置顶彻底重构为「纯矢量语义块悬浮卡」（零闪烁、不截字、矢量无损缩放、复制图片）
- **告别页面闪烁与拍照延迟**：彻底移除 `Page.captureScreenshot` 像素截屏，改为毫秒级提取选中词句所在完整语义块（`<p>` / `<li>` / `<pre>` / `<blockquote>` / 标题）的纯矢量 AST，点击图钉后宿主页面零闪烁、零抖动，直接弹出悬浮窗。
- **彻底根治“文字被截断一半”**：自动按完整语义段落与句末标点边界对齐并自适配窗口高度，四周保留舒适留白，上下左右不再出现切到半个字或截断邻行的现象。
- **滚轮改为真·矢量无损缩放（移除透明度调节）**：取消滚轮透明度，鼠标放上滚轮即可 `60%–240%` 丝滑缩放整张置顶窗（macOS 原生 `WKWebView.pageZoom` + `NSPanel` 同步缩放、Windows WPF 原生 `ScaleTransform`），放大至 `240%` 依然纤毫毕现零锯齿。
- **「聚焦 / 原图」零失真丝滑切换**：聚焦模式下选中词句 100% 锐利且带语义高光、周边上下文柔和羽化高斯模糊；切至「原图」直接解除模糊呈现完整原生清晰矢量排版，绝不失真。
- **严格悬停显隐工具条 + 纯净右键「复制图片」**：macOS 接入原生 `NSTrackingArea`（切到其他应用时依然精准响应移入/移出），右上角按钮仅在鼠标悬停时浮现；禁用默认 Safari `Reload` 菜单，右键仅保留唯一项 **「复制图片」**；点击右上角「复制」或右键「复制图片」均先隐藏控制条再将当前画面以 **2× 视网膜 PNG 图片**写入系统剪贴板，可直接粘贴至飞书/微信/文档。

## v2.2.0 — 「钉在桌面」全局置顶聚焦浮窗（高亮清晰框出 + 周边柔和模糊）
- **飞书截图置顶同款体验（真 OS 级桌面置顶，切应用/跨桌面始终悬浮）**：
  - **划词双钮 & 弹层一键置顶**：划选对话中的任意词句、代码或公式，右上角并行浮现「**高亮**」与「**图钉置顶（`P`）**」两枚极简圆形按钮；点击已有高亮的编辑弹层顶部也新增图钉按钮，可将高亮原文与评论一并钉到桌面。
  - **高亮清晰框出 + 周边柔和模糊（Spotlight Focus）**：通过 CDP 视网膜级截图自动截取选区及周围语境；默认呈现「**聚焦模式**」——被划选的词句以 2× 锐利清晰度呈现并带语义色纤细高光框，周围无关上下文柔和羽化高斯模糊（不抢注意力又保留语境）。
  - **极简悬停控制条**：支持任意区域拖拽、滚轮调透明度（`45%–100%`）、一键在 **`聚焦` / `原图` / `文本`** 三态间切换、一键复制原文、`Esc` / `×` 关闭；同时最多保留 8 张置顶窗口防止进程与内存失控。
- **零外部依赖跨平台原生实现**：
  - **macOS**：内置 `osascript` JXA 启动原生无边框 `NSPanel`（`NSFloatingWindowLevel` + `CanJoinAllSpaces` + 无 Dock 图标）+ 透明圆角 `WKWebView`。
  - **Windows**：内置 PowerShell 启动原生无边框 WPF `Topmost` 悬浮窗，采用硬件 `BlurEffect` + `RectangleGeometry` 聚焦裁切实现同款高亮聚焦模糊效果。
  - **Linux / 预览环境**：自动优雅降级为页内可拖拽置顶浮窗卡片。

## v2.1.0 — 会话归档/删除折叠抽屉、宿主生命周期同步与高负载防泄漏/防打爆工程加固
- **归档 / 已删会话统一收拢至可折叠「已归档」抽屉（覆盖全部高亮与评论）**：
  - **自动识别宿主归档与已删会话（Fail-safe）**：新增 [src/host-conversations.mjs](src/host-conversations.mjs)，守护进程通过 Antigravity 官方 `ConversationService` 后台定期核对已标注会话状态与最新标题（仅在明确 404/`not_found` 时标为 `deleted`，网络/超时绝不误判）。
  - **插件内自主归档与整会话删除**：抽屉（本会话次栏 / 本项目 / 全部）、宽屏总览与官方 MCP App 均支持一键**归档/还原整组会话标注**与**删除整会话全部高亮和评论**（均支持 6 秒撤销 Undo，清空最后一条后自动回收磁盘文件）。
  - **可折叠「已归档」二级抽屉**：无论宿主归档、宿主已删还是插件内手动归档的会话，都会自动收拢至列表底部的折叠区（默认收起零干扰，搜索命中时自动展开），清晰区分「已归档 / 原会话已删」状态徽章；已删会话隐藏无效跳转按钮防止死链，并内置「清空已删残留」一键清理（支持撤销）。
- **防内存泄漏、防溢出与防磁盘写放大全面加固（已通过极限压测）**：
  - **存储容量与磁盘硬保护**：`src/store.mjs` 新增全局会话上限（`2,000`）、全局标注上限（`25,000`）、单会话上限（`500`）、单条评论上限（`100`）、文本/评论 `4,000` 字符截断保护、`corrupted/` 目录自动裁剪（上限 `30` 文件），并引入 `index.json` `mtime+size` 内存缓存与超过 `100` 会话自动切换紧凑序列化，同时修复全量备份 300 条截断问题。
  - **防算法退化与渲染防爆**：`src/client/anchor-engine.js` 为 `buildTextIndex` 增加规范化文本流懒缓存（消除 500 条未命中回溯时的 O(A×N) 冻屏，500K 文本压测耗时从秒级降至毫秒级），新增 `150 万字符` 索引上限与 `64` 候选上限；水彩笔单帧上限 `240` 条 SVG 路径防止 DOM 膨胀。
  - **浏览器零泄漏 & 服务端防洪水**：浏览器 `convAnnotationsById` 升级为 `32` 会话 LRU 缓存（固定挂载分屏、切换千次不涨内存），`collapsedGroups` 上限 `200`，`destroy()` 完整回收全部定时器/Pending RPC/Maps/Sets；CDP RPC 注入器新增每窗格 `60 次/秒` 写操作突发限流、Bundle 内存缓存与 `contextFrames` 上限；MCP Server 新增 `512 KB` 单行输入长度防护。

## v2.0.0 — 全量文案与逻辑精简润色、中英文多语言支持、Windows 全链路兼容与默认自动更新
- **全量面板文案与交互逻辑精简**：
  - 统一状态术语为清晰的「未完成 / 已完成」（`Open / Done`），消除此前抽屉、气泡与总览混用「待处理 / 已解决 / 未解决」带来的歧义。
  - 修复抽屉顶部标题口径，按当前范围精确显示「本会话标记 / 本项目标记 / 全部标记」（`This Chat / This Project / All Notes`）。
  - 精简设置页说明文案为单行清晰提示（按当前模式动态说明），收紧间距使 6 组设置项在标准屏幕下一屏完整呈现且全部按钮保持 `>= 34px` 舒适热区；快捷键提示按操作系统自动显示（macOS `⌘/⌥` vs Windows/Linux `Ctrl+/Alt+`）。
- **原生中英文双语体系（页面内 + 官方 MCP App）**：
  - 抽屉 `⚙` 设置面板新增「界面语言（`自动 / 中文 / EN`）」，切换即实时刷新抽屉、设置、悬浮「标记」胶囊、点击弹层与居中宽屏总览的全部文案（零重建 DOM、零抖动），自动持久化到 `settings.json`。
  - 官方左侧栏/侧面板 MCP App（`Annotations`）同步升级中英双语支持，默认跟随宿主 `locale` / 浏览器语言，顶栏内置 `EN / 中文` 一键切换，并移除全部 `innerHTML` 改用纯 DOM 构建。
- **Windows 全平台兼容**：
  - `mcp_config.json` 移除 macOS/Linux 专属 `/bin/bash`，改用跨平台直启 `node ${PLUGIN_ROOT}/src/mcp-server.mjs`。
  - CDP 端口发现新增 Windows `%LOCALAPPDATA%\Antigravity\DevToolsActivePort` 及 `User/` 路径候选；守护进程补齐 Windows `SIGBREAK` 优雅退出。
  - 原子持久化写入（`src/store.mjs`）新增 Windows 文件锁占用（`EPERM/EBUSY/EACCES`）重试；自动更新引擎（`src/updater.mjs`）自动选用 `tar.exe` 并改用抗文件占用原地安全覆盖（替代直接 `rmSync`）；CI 流水线新增 `windows-latest` 三平台矩阵验证。
- **默认开启自动更新（`updateMode: 'auto'`）**：
  - 自动更新模式默认调整为「自动更新」（仍保留 `自动更新 / 提醒 / 关闭` 三档切换），旧版未手动调整过更新模式的配置文件自动无痛迁移至 `auto`；所有用户数据与设置持续独立隔离在 `~/.gemini/config/chat-annotator-data/`，升级零丢数据。

## v1.9.0 — 极简「点标高亮」默认模式、放大悬浮标记/删除热区与双击防误触
- **默认切回无打扰「点标高亮」模式（支持 Setting 一键切换）**：日常双击选词、划选复制或原生引用时不再自动高亮，仅在选区右上角浮现一枚极简圆形**一键标记按钮**（带当前默认语义色笔尖图标），点一下立刻按默认颜色与笔刷高亮；复制（`⌘C`）、取消选区、滚动或点击原生 `Quote ⌘L` / `Side Question ⌘E` 时静默退场，键盘党仍可直接按 `1`–`4` 上色或 `C` 写评论。旧版未手动改过模式的 `settings.json` 自动无痛迁移至「点标高亮」，随时可在抽屉 `⚙` 设置切回「划过即高亮」。
- **双击防误触保护**：即使手动开启「划过即高亮」模式，双击选词（`detail >= 2`）仍仅展示迷你标记钮而不误触发高亮，日常复制变量名或单词零干扰。
- **放大标记钮与删除 `×` 视觉及点击热区**：右上角一键标记按钮（`.ag-ann-quick-mark`）与悬停删除 `×` 按钮（`.ag-ann-quick-del`）统一升级为 **`26×26px` 视觉圆钮 + `42×42px` 扩展点击热区**（`::before { inset: -8px }`），鼠标从高亮移向 `×` 的容差半径拓宽至 `52px`，点击命中更轻松顺手。
- **新版 Antigravity 兼容性验证与加固**：已在新版 Antigravity（`Chrome/152`、端口变更场景）完成实机全链路验证，同步扩展 `positionDrawerTop()` 顶栏探测选择器。

## v1.8.1 — 横向/纵向并排分屏多窗格同步高亮与独立交互修复
- **多窗格并发感知与同步渲染**：全面移除单窗格限制，自动发现 `[data-split-root]` 下全部可见 `[data-tiling-pane]` / `[data-testid="conversation-view"]` 窗格，并行加载并同步锚定所有分屏会话的高亮（横向并排、纵向并排、多宫格与同会话双开分屏全部同时显示）。
- **按窗格独立裁剪水彩图层与评论气泡**：水彩笔 SVG 图层升级为全视口按窗格独立 `<clipPath>` 裁剪（避开各自输入框与分屏边界，绝不串屏）；每个分屏窗格在自身右缘独立渲染评论计数气泡；接入 `ResizeObserver` 与 `[data-split-root]` 监听，新增/关闭分屏或拖拽分割线即时响应。
- **任意分屏窗格独立交互**：无需先切焦点，直接在任意分屏窗格内划词高亮、点击改色/换笔刷/评论、悬停按 `D`/`Backspace` 或点 `×` 速删、点击 Quote 胶囊兜底跳转以及发给 Agent 引用，全部精准路由到对应窗格的会话与输入框；抽屉与悬浮「标记」胶囊随交互平滑跟随当前活动窗格。

## v1.8.0 — 生产级工程化加固、抗升级持久化、npm 自动更新引擎与开源发布前置
- **抗重装 / 抗 Antigravity 升级持久化强化**：
  - 用户偏好设置（划词模式、默认颜色、默认笔刷、原生 Quote 留痕、更新策略）同步原子持久化至独立目录 `~/.gemini/config/chat-annotator-data/settings.json`（`0600`），彻底告别浏览器端口变化丢配置。
  - `src/store.mjs` 新增**跨进程写锁**（隔离守护进程与 MCP Server 并发写、自动回收陈旧锁）、**`fsync` + `.bak` 滚动备份**、**损坏 JSON 自动从 `.bak` 恢复并隔离残损文件至 `corrupted/`**、**`index.json` 缺失/损坏自动全盘扫描重建**，以及 `createBackupSnapshot` 一键全量备份。
  - `.daemon.pid` 从插件安装目录迁移至 `~/.gemini/config/chat-annotator-data/.daemon.pid`，插件覆盖升级/重装期间绝不丢失单实例保护，且守护进程补齐全局未捕获异常防崩兜底。
- **零依赖 npm 自动更新引擎与跨平台 CLI**：
  - 新增 `src/updater.mjs`：纯 Node >= 22 内置模块实现 npm 官方源（兼容 GitHub Releases 兜底）检查与更新，强制 HTTPS 域名白名单、`16 MiB` 大小限制、**SHA-512 SRI 密码学校验**、tar 路径穿越与软链拒绝、临时沙箱验证与失败自动回滚，绝不触碰用户数据目录；抽屉 `⚙` 设置新增版本与自动更新控制卡（`关闭 / 提醒更新 / 自动更新` + `检查更新 / 立即更新`）。
  - 新增 `bin/cli.mjs`：`install` / `update` / `uninstall`（默认保留用户数据）/ `backup` / `doctor` 一键运维命令。
- **GitHub 开源与 npm 发布前置工程**：
  - 新增 `scripts/audit-release.mjs`（`npm run audit:release`）隐私/安全/零依赖/版本一致性自动化门禁，清理测试文件内所有本机路径与内部名称；补齐 `.gitignore`、`LICENSE`（MIT）、`SECURITY.md`、`CONTRIBUTING.md` 及 `.github/workflows/ci.yml` + `release.yml`（Tag 自动发 npm `--provenance` + GitHub Release）。

## v1.7.3 — 抽屉全按钮点击命中率与响应体验全面重构
- **消除顶栏拖拽区死区与层级遮挡**：Portal 提升至 `z-index: 2147483000`，抽屉动态避开 Antigravity 顶栏拖拽区（`top >= 48px`），并对抽屉、弹层及内部全部按钮/输入框显式声明 `-webkit-app-region: no-drag`，同时隔离 `mousedown` / `pointerdown` 冒泡防止宿主抢焦点。
- **杜绝“点边缘失效 / 按下跑偏”**：统一为所有按钮设置 `user-select: none`、`touch-action: manipulation` 与子节点 `pointer-events: none`（确保图标/文字不截获目标）；移除小按钮 `:active { transform: scale(...) }` 收缩导致的 `mouseup` 滑出问题，改为清晰背景按压态。
- **全按钮放大至舒适热区**：顶栏图标钮 `32×32`、范围与标签栏 `30px`、次栏胶囊与清理钮 `28px`、色块筛选 `28px`、卡片操作钮 `30×30`、底栏与一键统一按钮 `36px`；设置页「原生 Quote ⌘L 留痕高亮」升级为**整行可点开关**（`min-height: 56px`）。
- **全部交互控件持久化 + 即时响应防竞态**：抽屉次栏、底栏与设置页全部按钮改为一次挂载原地更新（绝不在点击途中清空重建 DOM）；切换范围/标签/颜色改为同步即时高亮，并通过递增请求序号（`scopedReqSeq`）彻底消除快速连点竞态。

## v1.7.2 — 原生 `Quote ⌘L` / `Side Question ⌘E` 双保险自动取消（捕获全路径 + DOM 结果观测）
- **Layer 1 全路径事件捕获**：升级至 `window` 捕获阶段同时监听 `pointerdown` / `mousedown` / `click` / `keydown`，遍历 `event.composedPath()` 兼容 Shadow DOM、任意非 `<button>` 容器及带空格快捷键文本（如 `Quote ⌘ L`）。
- **Layer 2 DOM 结果兜底观测**：自动高亮后挂起 20 秒轻量 `MutationObserver`，一旦监测到输入框新增原生 `quote-scope-pill` 或侧边追问面板（`side-question-panel` / `side-question-quote-pill`）打开/写入引用，无论触发渠道（按钮点击、菜单快捷键或宿主自定义事件）均立即静默撤销本次自动高亮。

## v1.7.1 — 点击原生 `Quote ⌘L` / `Side Question ⌘E` 自动取消划词高亮
- **原生引用/侧边追问意图识别**：在「划过直接高亮」模式下，划选文字后若点击 Antigravity 原生 **`Quote ⌘L`** 或 **`Side Question ⌘E`** 按钮（或按 **`⌘L` / `⌘E`**），在原生操作完成后自动静默撤销刚刚生成的高亮、清除右上角 `×` 按钮与提示，不留下多余高亮（若在 `55ms` 防抖或 RPC 进行中触发也会直接拦截，且绝不误删已有评论或更早的标记）。
- **默认关闭「原生 `Quote ⌘L` 留痕高亮」**：避免原生引用时主动追加高亮，设置项仍保留在抽屉 `⚙` 面板供按需开启。

## v1.7.0 — 柔和淡彩水彩笔重构、默认背景色与悬停/快捷键一键速删
- **默认笔刷切回「背景色」，水彩笔保留为备选并大幅柔和化**：
  - 新装及未手动改过笔刷的用户默认使用均匀通透的「背景色（`marker`）」；抽屉设置（`⚙`）与小窗下拉（`▾`）中仍可随时切换为水彩笔、下划线或波浪线。
  - **水彩笔重构**：移除此前叠加造成的深色中缝与过重边缘，改为单层低对比粉彩渐变（亮色边缘 `0.27–0.32` → 中心 `0.17–0.21`）叠加 `0.55px` 柔和纸面羽化；增强同行矩形按垂直中心合并与公式行高夹紧，跨加粗、`<code>`、KaTeX 公式连续渲染为一条平整柔和的淡彩带，不再断层遮字。
- **极速删除闭环（悬停强调 + 右上角迷你 `×` + `D` / `Backspace` 瞬删）**：
  - 鼠标悬停任意高亮时，立即呈现柔光强调并在该行高亮右上角浮现 `18px × 18px` 迷你 `×` 删除钮（带 `220ms` 移入缓冲防闪烁）；点击 `×` 或直接按键盘 **`D` / `Backspace` / `Delete`** 即可瞬删（输入焦点在编辑框时自动屏蔽防误触，且仍支持 6 秒撤销 Toast）。
  - 划选自动高亮完成后，新高亮右上角立刻挂出该迷你 `×` 按钮（持续 `4.8s` 或鼠标移入保持），误划后原地一点或按 `D` 即可撤回式秒删。

## v1.6.0 — 零抖动抽屉、Quote 跳转修复、划过即水彩高亮与笔刷设置面板
- **彻底修复抽屉与宽屏总览切换抖动**：改为持久外框壳 + 局部原地更新（`ensureDrawerShell` / `ensureHubShell`），入场动画仅在首次打开播放一次，切换 Tab、筛选颜色或输入搜索词时不再重建 DOM、不重置滚动位置与输入框焦点。
- **修复 Quote 胶囊跳转与原生 Quote 干扰**：
  - 插件插入官方 Lexical `contextScopeItemMention` 时保持 `textBlock.content` 为**纯净原文**（彻底去除此前混入的 `[重点]\n` 前缀），评论与跨会话来源改为紧跟在胶囊后的独立文本节点。
  - 原生 `Quote ⌘L` 留痕高亮延迟 `180ms` 异步落盘，绝不在原生点击前触碰 DOM/选区；Quote 胶囊本身排除在高亮点击之外。
  - 新增**捕获阶段只读快照 + 160ms 被动兜底跳转**：点击任意 Quote 胶囊（含历史带 `[重点]` 前缀的旧胶囊）时，若原生已自行滚动则零干扰退让；若未滚动则自动定位原文并闪烁高亮（支持 `prefers-reduced-motion`）。
- **「划过直接高亮」模式 + 点击高亮弹小窗**：支持开启鼠标拖选松手即自动按默认颜色与笔刷高亮（支持 6 秒撤销），点击任意高亮区域直接弹出小窗切换颜色、切换笔刷、写评论、复用 Quote 或删除。
- **4 种零 DOM 侵入笔刷（含 Mac / iPad 水彩笔质感）**：
  - **水彩笔（`watercolor`）**：独立直挂 `document.body` 的 SVG 笔触渲染层，亮色 `mix-blend-mode: multiply`（黑字 100% 锐利透出）、暗色 `mix-blend-mode: screen`，模拟斜切圆角水彩笔头与首尾墨迹汇聚质感。
  - **背景色（`marker`）** · **下划线（`underline`）** · **波浪线（`wavy`）**：基于独立分桶 `CSS.highlights` 零侵入渲染。
- **抽屉内置设置入口（`⚙`）与一键统一笔刷**：支持配置默认触发模式（划过直接高亮 / 弹出工具条）、默认高亮颜色、默认笔刷样式、一键「将当前会话全部设为默认笔刷」（且之后仍可点击单条高亮单独改样式）以及原生 Quote 留痕开关。
- **点击小窗内笔刷下拉菜单（`▾`）**：小窗顶部新增带小三角的笔刷下拉，一站式切换当前这条高亮的笔刷、切换后续划词的全局默认笔刷，或随时开关「划过直接高亮」。

## v1.5.0 — 项目/会话多维过滤、居中宽屏总览与官方左侧栏 MCP App 看板
- **Project + 会话元数据结构**：存储层自动记录 `projectId` / `projectName`（兼容历史数据并自动回填），新增 `listProjects`、`queryAnnotations`（支持 `kind=all|comments|highlights`）、`exportScopedMarkdown` 项目/筛选汇总导出。
- **P0 当前会话抽屉增强（方案 A）**：默认锁定「当前会话」零多余操作，新增 **「仅高亮」** 标签与极简范围切换（`当前会话 / 当前项目 / 全部项目`）；切换至项目或全部范围时渐进展示项目/会话下拉与按会话折叠分组，支持跨会话软跳转至原会话并自动闪烁定位。
- **居中宽屏总览（`⤢` / `Alt+Shift+O`）**：抽屉右上角一键展开双栏居中总览（左栏 Project → 会话树与计数，右栏全部高亮/评论卡片流、筛选、批量引用给 Agent 与导出 Markdown）。
- **官方左侧栏 & 侧面板 MCP App 看板（方案 B）**：基于官方 `@modelcontextprotocol/ext-apps` SDK 打包自包含单文件 `ui://chat-annotator/hub.html`（零外部请求、明暗主题自动同步），通过 `annotator_open_hub` 挂入 Antigravity 左侧栏 `Annotations` 全页视图与侧边面板 `aux_pane`（侧面板支持官方 `updateModelContext` 胶囊附加到下一条消息）。

## v1.4.0 — 稳定性加固、跨角色高效工作流与极简体验
- **流式零阻塞重锚（O(1) 快路径）**：当现有高亮 `Range` 仍挂载且有效时，跳过全量 DOM `TreeWalker` 遍历，并结合自适应防抖（`180ms` / 突发流式 `420ms`），彻底避免长会话流式输出卡顿。
- **守护进程自愈与热重载**：巡检已挂载页面若发生软刷新自动自愈重注；监听 `src/client/` 文件变化自动热重载，无需重启 Antigravity；新增滚动截断的诊断日志 `~/.gemini/config/chat-annotator-data/daemon.log`（上限 128 KiB）。
- **防误删 6 秒撤销（Undo Toast）**：删除单条标记或批量「清理已解决」后支持 6 秒内一键恢复（完整还原评论线程与状态），无烦人确认弹窗。
- **开发者代码块感知**：在 `<pre><code>` 中划词自动识别语言标签（`contextType: "code"` + `codeLang`），抽屉采用等宽代码卡片展示，引用到官方 Quote 胶囊或导出 Markdown 时自动保留围栏代码块（```` ```lang ````）。
- **键盘极速操作与零点击悬停预览**：划选文字弹出浮条后直接按 `1/2/3/4` 一键上色、按 `C` 写评论（零鼠标位移）；鼠标悬停有评论的高亮或页边角标 `260ms` 自动预览最新评论，点击即编辑。
- **跨会话一键引用复盘**：抽屉内置统一搜索框与「待处理 N」实时计数；「跨会话」检索结果支持一键以官方原生 `Quote` 胶囊拉取到当前会话输入框；MCP 导出新增按颜色分组（`group_by: "color"`）。

## v1.1.0 — 与官方原生 `Quote ⌘L` 双向复用
- 评论发给 Agent（单条与批量）优先复用 Antigravity Lexical 原生 `contextScopeItemMention` Quote 胶囊，非 Lexical 环境优雅降级。
- 新建评论卡片拆分为正交双按钮：「仅保存」（`⌘↵`）与「保存并引用」（`⇧⌘↵`）。
- 新增「原生 Quote ⌘L 留痕高亮」开关与并发防重复锁。

## v1.0.0 — 初始版本
- `CSS.highlights` 零 DOM 侵入 4 色高亮、W3C TextQuoteSelector 锚点恢复、行内评论气泡、页边角标、右侧抽屉、原子持久化与 5 工具本地 MCP Server。
