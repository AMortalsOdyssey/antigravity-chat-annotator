# Changelog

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
