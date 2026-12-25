# Antigravity Chat Annotator

[![npm version](https://img.shields.io/npm/v/antigravity-chat-annotator.svg)](https://www.npmjs.com/package/antigravity-chat-annotator)
[![CI](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/actions/workflows/ci.yml/badge.svg)](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22.0.0-brightgreen.svg)](package.json)

面向开发者、产品、运营与研究者的 Antigravity 聊天画布**零 DOM 侵入高亮、行内评论与跨项目总览工作台**（支持 **macOS / Windows / Linux**、内置 **中英文双语**、零运行时外部依赖，纯 Node.js ≥ 22 内置模块）。

> Zero-DOM-mutation text highlighter, inline comment workbench, and cross-project overview hub for Antigravity chat — macOS / Windows / Linux compatible, built-in Chinese & English UI, zero runtime dependencies, strict user-data isolation, and SHA-512 verified auto-updates.

## 快速安装

要求：**Node.js ≥ 22.0.0** 与已安装的 **Antigravity** 客户端（支持 macOS / Windows / Linux）。

```bash
# 一键安装到 ~/.gemini/config/plugins/chat-annotator
npx antigravity-chat-annotator@latest install

# 诊断运行态、CDP 端口与数据持久化状态
npx antigravity-chat-annotator doctor

# 手动检查并原子升级（自动校验 npm SHA-512 SRI 完整性，严格保留用户数据）
npx antigravity-chat-annotator update

# 导出全量高亮、评论与偏好设置备份
npx antigravity-chat-annotator backup ./chat-annotator-backup.json

# 卸载插件代码（默认保留全部用户标注数据；加 --purge-data 才会一并清理）
npx antigravity-chat-annotator uninstall
```

安装完成后，在 Antigravity 的 **Plugins Manager** 中启用 **Chat Annotator**（若已启用会自动热重载）。

### 独立零门槛冷启动（无需安装 Obsidian Prism）

本插件**完全独立、零外部依赖**。自 Antigravity `v2.33.0` 起，官方客户端需要带 `--remote-debugging-port=0` 启动以开放本地画布桥接端口，插件内置了两层自动化引导（如本机已安装 Obsidian Prism 会自动静默共存、不重复弹窗）：

1. **自动配置无损启动入口**：`install` 会自动在 macOS 创建不改官方签名的无损包装启动器 `~/Applications/Antigravity (Chat Annotator).app`，在 Windows 自动为桌面/开始菜单的 `Antigravity` 快捷方式补全 `--remote-debugging-port=0`，在 Linux 创建 `.desktop` 入口（传 `--no-launcher` 可跳过，`uninstall` 会自动清理还原）。
2. **首次裸启动一键引导**：若守护进程检测到 Antigravity 未带调试端口运行，会针对当前进程最多弹出一次温和确认窗，点击「温和重启并启用」即可自动优雅重启并激活画布高亮（也可随时手动运行 `open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0`）。

## 核心特性

- **极简「点标高亮」默认模式 + 4 种笔刷（支持切换「划过即高亮」）**：默认「点标高亮」模式下日常双击、划选复制与原生引用零打扰，仅在选区右上角浮现 `26×26px`（`42×42px` 扩展热区）迷你标记钮，点一下即用默认颜色与笔刷高亮；支持在抽屉设置（`⚙`）或小窗下拉（`▾`）中一键切换「点标高亮 / 划过即高亮」及**背景色 / 柔和水彩笔 / 下划线 / 波浪线** 4 种笔刷，并支持横/纵向并排分屏多窗格同步高亮。
- **放大悬停速删 & 原地撤回式 `×`（无视输入框焦点）**：悬停任意高亮（或刚点标高亮后）自动高亮强调并在右上角浮现 `26×26px`（`42×42px` 热区）圆形 `×` 删除钮，按 **`⌥D`（Mac）/ `Alt+D`（Win/Linux）** 或 **`⌥/Alt + 点击高亮`** 可在光标仍停留在输入框时零干扰秒删（不写入任何字符、不打断输入法）；焦点不在输入框时亦可直接按 **`D` / `Backspace` / `Delete`** 或点击 `×` 瞬删（均支持 6 秒撤销）。
- **「钉在桌面」纯矢量聚焦置顶（类似飞书截图置顶）**：划选文字后右上角提供「高亮 + 图钉置顶（`P`）」双按钮（弹层内也可一键置顶）。零闪烁瞬开纯矢量语义卡片（自动对齐完整段落与句界、绝不截断半字），默认呈现**高亮词句锐利清晰 + 周边语境柔和模糊**，支持一键零失真切换 `聚焦 / 原图`、滚轮 `60%–240%` **矢量无损放大缩小**、鼠标悬停显隐控制条，以及右键/按钮直接**复制当前卡片为 2× 视网膜 PNG 图片**（纯净无 Reload 菜单），跨 macOS（原生 `NSPanel`）与 Windows（原生 WPF `Topmost`）跨应用始终置顶。
- **归档 / 已删会话自动收拢与一键管理**：自动同步 Antigravity 会话归档、删除与重命名状态（Fail-safe 绝不静默丢笔记）；支持在插件内一键**归档 / 还原 / 删除整组会话标注**（同时覆盖高亮与评论，全部支持 6 秒撤销），所有归档与已删会话自动收拢到列表底部的可折叠「已归档」二级抽屉，已删会话自动屏蔽死链跳转并提供「清空已删残留」。
- **高负载防溢出与零泄漏加固**：内置单会话 500 条 / 全局 2,000 会话 / 25,000 条标注硬上限、4,000 字符裁剪、60 次/秒 RPC 突发限流、`32` 会话浏览器 LRU 缓存、`150 万字符` 锚定索引上限与 O(N) 规范化懒缓存、`240` 路径水彩上限与 `corrupted/` 目录自动裁剪，暴力测试亦不会打爆内存或磁盘。
- **P0 当前会话零抖动抽屉（悬停展开 / 移出丝滑收起 + 流式零阻塞）**：鼠标悬停右上角「标记」悬浮按钮即以 GPU 弹簧动效平滑展开抽屉，移出抽屉自动丝滑收起（直接点击按钮或按 `⌥⇧M` 可固定展开）；打开默认直达本会话，支持 `全部 / 有评论 / 仅高亮 / 未完成` + 4 色 + 即时搜索 + `⚙` 设置面板。
- **三栏目统一「一键清空高亮 / 一键清空评论」**：在抽屉次栏右侧的 **`清空 ▾`** 下拉菜单中，于 **`本会话` / `本项目` / `全部`** 三个栏目下均可分别**一键清空纯高亮（保留所有评论）**或**一键清空带评论标记（保留纯高亮）**，实时展示当前作用范围与条数，跨会话清理自动保护「已归档」会话，并支持 **8 秒整批原子撤销（Undo）**。
- **内置中英文双语 & 跨平台快捷键提示**：抽屉 `⚙` 设置支持 `自动 / 中文 / EN` 实时切换且持久化，官方 MCP App 看板同步支持双语并自带顶栏一键切换；macOS 自动显示 `⌘/⌥`，Windows/Linux 自动显示 `Ctrl+/Alt+`。
- **4 种通用矿物语义色**：`1` 琥珀（重点） · `2` 青苔（确认） · `3` 钴蓝（待查） · `4` 珊瑚（问题）。
- **按 Project / 会话集中总览（双入口自由选择）**：
  - **抽屉范围切换 + `⤢` 居中宽屏总览（`Option + Shift + O`）**：支持 `当前会话 / 当前项目 / 全部项目` 与项目/会话二级筛选、按会话分组折叠、跨会话软跳回原会话并自动定位高亮，以及一键将历史标注以官方 Quote 胶囊拉进当前输入框。
  - **官方左侧栏 & 侧面板 MCP App（`Annotations`）**：内置单文件官方 MCP App（`ui://chat-annotator/hub.html`），无需 CDP 即可在 Antigravity 左侧栏全页或侧面板按项目/会话管理、搜索、回复、撤销删除与导出 Markdown（侧面板支持官方 `updateModelContext` 附加到下条消息）。
- **与官方原生 `Quote ⌘L` / `Side Question ⌘E` 零冲突共存**：划词后若点击原生 **`Quote ⌘L`** 或 **`Side Question ⌘E`**（或按 `⌘L` / `⌘E`），自动静默取消刚刚产生的划词高亮，不留多余痕迹；评论发给 Agent 生成纯净原文的官方 Lexical `Quote` 胶囊并内置捕获阶段被动兜底跳转；「原生 `Quote ⌘L` 留痕高亮」默认关闭，可在 `⚙` 设置中按需开启。
- **开发者代码块感知 & 防误删撤销**：选中 `<pre><code>` 自动识别语言并保留围栏代码块格式；悬停高亮 `260ms` 零点击预览评论；删除或清理已解决支持 **6 秒撤销（Undo）**。

## 快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| 悬停高亮按 `⌥D` / `Alt+D`（或 `⌥/Alt + 点击`） | **全局秒删该高亮**（光标在输入框内依然生效，不输入字符且兼容中文输入法，支持 6 秒撤销） |
| 悬停任意高亮或刚划完后按 `D` / `Backspace` / `Delete` | 立即删除该高亮（支持 6 秒撤销，编辑框内自动禁用防误触） |
| 选中文字后按 `1` / `2` / `3` / `4` | 零鼠标位移一键高亮（重点 / 确认 / 待查 / 问题） |
| 选中文字后按 `C`（或 `Option + C`） | 高亮并打开评论卡片 |
| `Option + H` | 快速用琥珀色高亮当前选中文字 |
| `Option + Shift + M` | 打开/收起右侧「对话标记」抽屉 |
| `Option + Shift + O` | 展开/关闭「高亮与评论总览」居中宽屏面板 |
| `⌘/Ctrl + Enter` | 评论框内「仅保存」（不打扰输入框） |
| `⇧ + ⌘/Ctrl + Enter` | 「保存并引用」：存评论并立即以官方 `Quote` 胶囊插入输入框 |
| `Esc` | 关闭当前弹层、宽屏总览或抽屉 |

## 持久化、安全与自动更新

- **数据目录完全独立于插件安装目录**：`~/.gemini/config/chat-annotator-data/`（目录 `0700`、文件 `0600`），包含按会话原子 JSON、`index.json`、`settings.json` 与滚动 `.bak` 备份；重装插件、自动更新或 Antigravity 主程序升级均**不会丢失任何高亮、评论或偏好设置**。
- **损坏自愈与跨进程并发安全**：守护进程与 MCP Server 共用原子文件锁（`O_EXCL` + 死锁自动回收）；写入走 `tmp` + `fsync` + `.bak` + 原子 `rename`；`index.json` 损坏自动从 `conversations/*.json` 全量重建；坏会话文件自动回滚 `.bak` 并隔离至 `corrupted/`。
- **内置零依赖 npm 自动更新（默认开启）**：默认采用**自动更新（`auto`）**，可在抽屉 `⚙` 设置面板随时切换 `自动更新` / `提醒` / `关闭`。仅信任 HTTPS 白名单域名，强制执行 Fail-closed **SHA-512 SRI** 校验、tar 路径穿越/符号链接拦截、Windows 抗占用安全覆盖与失败自动回滚。
- **严格隔离与隐私**：零运行时外部依赖，零 `innerHTML` / `eval` / `new Function`，仅注入 Antigravity 主窗口，不向任何外部服务器上传你的对话或标注内容。详情见 [SECURITY.md](SECURITY.md)。

## 本地开发与验证

```bash
npm run audit:release   # 隐私、安全、零依赖与版本一致性门禁
npm test                # 运行全量单元测试、容错测试与 Chromium 端到端验收
npm run install:plugin  # 同步到本地 ~/.gemini/config/plugins/chat-annotator
```

## License

[MIT](LICENSE) © 2026 AMortalsOdyssey
