# Antigravity Chat Annotator

[![npm version](https://img.shields.io/npm/v/antigravity-chat-annotator.svg)](https://www.npmjs.com/package/antigravity-chat-annotator)
[![CI](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/actions/workflows/ci.yml/badge.svg)](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 22](https://img.shields.io/badge/node-%3E%3D22.0.0-brightgreen.svg)](package.json)

[English](README.md) | **简体中文**

面向开发者、产品、运营与研究者的 Antigravity 聊天画布**零 DOM 侵入高亮、行内评论、桌面聚焦置顶与跨项目总览工作台**（支持 **macOS / Windows / Linux**、全链路 **中英文双语**、零运行时外部依赖，纯 Node.js ≥ 22 内置模块）。

## 演示视频（24s）

[![观看 24s 演示视频](assets/demo-preview.jpg)](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/releases/download/v2.7.3/antigravity-chat-annotator-demo-en.mp4)

[▶ 播放 24s 高清演示视频（英文 · MP4）](https://github.com/AMortalsOdyssey/antigravity-chat-annotator/releases/download/v2.7.3/antigravity-chat-annotator-demo-en.mp4)

## 快速安装

要求：**Node.js ≥ 22.0.0** 与已安装的 **Antigravity** 客户端（支持 macOS / Windows / Linux）。

```bash
# 一键安装到 ~/.gemini/config/plugins/chat-annotator（自动配置独立启动入口）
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

> **透明性说明**：通过本地 CDP（`--remote-debugging-port=0`）连接会授予对运行中 Antigravity 客户端的较宽本地访问权限——启用前建议审阅源码，传 `install --no-launcher` 可跳过启动器/快捷方式修改，自动更新可随时在设置中切为「仅通知（Notify）」或「关闭（Off）」。

本插件**完全独立、零外部依赖**。自 Antigravity `v2.33.0` 起，官方客户端需要带 `--remote-debugging-port=0` 启动以开放本地画布桥接端口，插件内置了两层自动化引导（如本机已安装 Obsidian Prism 会自动静默共存、不重复弹窗）：

1. **自动配置无损启动入口**：`install` 会自动在 macOS 创建不改官方签名的无损包装启动器 `~/Applications/Antigravity (Chat Annotator).app`，在 Windows 自动为桌面/开始菜单的 `Antigravity` 快捷方式补全 `--remote-debugging-port=0`，在 Linux 创建 `.desktop` 入口（传 `--no-launcher` 可跳过，`uninstall` 会自动清理还原）。
2. **首次裸启动一键引导**：若守护进程检测到 Antigravity 未带调试端口运行，会针对当前进程最多弹出一次温和确认窗，点击「温和重启并启用」即可自动优雅重启并激活画布高亮（也可随时手动运行 `open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0`）。

## 核心特性

- **极简「点标高亮」默认模式 + 4 种笔刷（支持切换「划过即高亮」）**：默认「点标高亮」模式下日常双击、划选复制与原生引用零打扰，仅在选区右上角浮现 `26×26px`（`42×42px` 扩展热区）迷你标记钮，点一下即用默认颜色与笔刷高亮；支持在抽屉设置（`⚙`）或小窗下拉（`▾`）中一键切换「点标高亮 / 划过即高亮」及**背景色 / 柔和水彩笔 / 下划线 / 波浪线** 4 种笔刷，并支持横/纵向并排分屏多窗格同步高亮。
- **放大悬停速删 & 原地撤回式 `×`（无视输入框焦点）**：悬停任意高亮（或刚点标高亮后）自动高亮强调并在右上角浮现 `26×26px`（`42×42px` 热区）圆形 `×` 删除钮，按 **`⌥D`（Mac）/ `Alt+D`（Win/Linux）** 或 **`⌥/Alt + 点击高亮`** 可在光标仍停留在输入框时零干扰秒删（不写入任何字符、不打断输入法）；焦点不在输入框时亦可直接按 **`D` / `Backspace` / `Delete`** 或点击 `×` 瞬删（均支持 6 秒撤销）。
- **「钉在桌面」纯矢量聚焦置顶（类似飞书截图置顶）**：划选文字后右上角提供「高亮 + 图钉置顶（`P`）」双按钮（弹层内也可一键置顶）。零闪烁瞬开纯矢量语义卡片（自动对齐完整段落与句界、绝不截断半字），默认呈现**高亮词句锐利清晰 + 周边语境柔和模糊**，支持一键零失真切换 `聚焦 / 原图`、**83fps GPU 丝滑无损滚轮缩放（`60%–240%`）+ 双缓冲零闪屏**、鼠标悬停显隐控制条，以及右键/按钮直接**复制当前卡片为 2× 视网膜 PNG 图片**（纯净无 Reload 菜单），跨 macOS（原生 `NSPanel`）与 Windows（原生 WPF `Topmost`）跨应用始终置顶。
- **百轮长对话 1 秒瞬移、左侧导航色标与列表点击仅定位**：每条标记自动记录精确 `turnIndex` 与 `stepIndex`，左侧导航条同步亮起精致色标（兼容单轮圆点与顶部聚合竖线条）；点击抽屉或总览中的标记正文或 `↑` 定位钮，优先调用原生 `navigateTo(stepIndex)` 一步精准直达并闪烁高亮原文（含闭合 `<details>` 自动展开与分页兜底），**不弹出详情编辑窗**；需补充评论时点击 `💬`、正文内高亮或页边角标即可打开弹层。
- **归档 / 已删会话自动收拢与一键管理**：自动同步 Antigravity 会话归档、删除与重命名状态（Fail-safe 绝不静默丢笔记）；支持在插件内一键**归档 / 还原 / 删除整组会话标注**（同时覆盖高亮与评论，全部支持 6 秒撤销），所有归档与已删会话自动收拢到列表底部的可折叠「已归档」二级抽屉。
- **高负载防溢出与零泄漏加固**：内置单会话 500 条 / 全局 2,000 会话 / 25,000 条标注硬上限、4,000 字符裁剪、60 次/秒 RPC 突发限流、`32` 会话浏览器 LRU 缓存、`150 万字符` 锚定索引上限与 O(N) 规范化懒缓存、`240` 路径水彩上限、零幽灵窗守卫与 `corrupted/` 目录自动裁剪。
- **三边磁吸可拖动悬浮钮 + 原位悬停拖拽桥 + 动态避让 `⌘F/Ctrl+F` 搜索栏**：鼠标悬停「标记」按钮原地展开抽屉后，光标未移出 `16px` 期间按钮保持可抓起态，直接按下滑动（`>4px`）即可收起抽屉并自由拖动、松手磁吸停靠至当前分屏的 **右边 / 左边 / 最上方**（持久保存至 `settings.json`，抽屉自动跟随停靠边展开）；鼠标移出 `16px` 进入抽屉后立刻解锁 `×` 关闭与全部操作。当 `⌘F / Ctrl+F` 搜索栏（或任意高度的顶部悬浮浮层）遮挡按钮时，通过实时几何检测与 `ResizeObserver` 动态平滑让位，搜索栏关闭自动归位。
- **P0 当前会话零抖动抽屉（悬停展开 / 移出丝滑收起 + 流式零阻塞）**：鼠标悬停「标记」悬浮按钮即以 GPU 弹簧动效平滑展开抽屉，移出抽屉自动丝滑收起（直接点击按钮或按 `⌥⇧M` 可固定展开）；支持分屏内自适应定位、`全部 / 有评论 / 仅高亮 / 未完成` + 8 色 + 即时搜索 + `⚙` 设置面板。
- **三栏目统一「一键清空高亮 / 一键清空评论」**：在抽屉次栏右侧的 **`清空 ▾`** 下拉菜单中，于 **`本会话` / `本项目` / `全部`** 三个栏目下均可分别**一键清空纯高亮（保留所有评论）**或**一键清空带评论标记（保留纯高亮）**，跨会话清理自动保护「已归档」会话，并支持 **8 秒整批原子撤销（Undo）**。
- **全链路中英文双语 & 跨平台快捷键提示**：页内 UI、官方 MCP App 看板、CLI 命令行、桌面置顶按钮与仓库文档全面支持 **自动 / 中文 / English**；macOS 自动显示 `⌘/⌥`，Windows/Linux 自动显示 `Ctrl+/Alt+`。
- **8 种杂志级双色相语义色（文字与笔触同色统一）**：亮/暗双模式均配对柔和底色/笔触与同色系高可读字色，覆盖全部 4 种笔刷（背景色 / 教材下沿水彩笔 / 下划线 / 波浪线）：`1` 琥珀（重点） · `2` 青苔（确认） · `3` 钴蓝（待查） · `4` 珊瑚（问题） · `5` 紫罗兰（灵感） · `6` 暖橙（待办） · `7` 青柠（思路） · `8` 岩灰（备注）。
- **按 Project / 会话集中总览（双入口自由选择）**：支持抽屉范围切换 + `⤢` 居中宽屏总览（`⌥⇧O`），以及官方左侧栏 & 侧面板 MCP App（`Annotations`，`ui://chat-annotator/hub.html`）。
- **与官方原生 `Quote ⌘L` / `Side Question ⌘E` 零冲突共存**：划词后点击原生 `Quote ⌘L` / `Side Question ⌘E` 自动静默取消刚刚产生的划词高亮；评论发给 Agent 生成纯净原文的官方 Lexical `Quote` 胶囊并内置被动兜底跳转。

## 快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| 悬停高亮按 `⌥D` / `Alt+D`（或 `⌥/Alt + 点击`） | **全局秒删该高亮**（光标在输入框内依然生效，不输入字符且兼容中文输入法，支持 6 秒撤销） |
| 悬停任意高亮或刚划完后按 `D` / `Backspace` / `Delete` | 立即删除该高亮（支持 6 秒撤销，编辑框内自动禁用防误触） |
| 选中文字后按 `1`–`8` | 零鼠标位移一键高亮（重点 / 确认 / 待查 / 问题 / 灵感 / 待办 / 思路 / 备注） |
| 选中文字后按 `C`（或 `Option/Alt + C`） | 高亮并打开评论卡片 |
| 选中文字后按 `P` | 将选中内容钉在桌面（纯矢量聚焦置顶） |
| `Option/Alt + H` | 快速用默认颜色高亮当前选中文字 |
| `Option/Alt + Shift + M` | 固定展开/收起右侧「对话标记」抽屉 |
| `Option/Alt + Shift + O` | 展开/关闭「高亮与评论总览」居中宽屏面板 |
| `⌘/Ctrl + Enter` | 评论框内「仅保存」（不打扰输入框） |
| `⇧ + ⌘/Ctrl + Enter` | 「保存并引用」：存评论并立即以官方 `Quote` 胶囊插入输入框 |
| `Esc` | 关闭当前弹层、宽屏总览、抽屉或取消跳转 |

## 持久化、安全与自动更新

- **数据目录完全独立于插件安装目录**：`~/.gemini/config/chat-annotator-data/`（目录 `0700`、文件 `0600`），重装插件、自动更新或 Antigravity 主程序升级均**不会丢失任何高亮、评论或偏好设置**。
- **损坏自愈与跨进程并发安全**：原子文件锁（`O_EXCL` + 死锁回收）、`tmp + fsync + .bak + rename`、`index.json` 损坏自动重建、坏文件回滚并隔离至 `corrupted/`。
- **内置零依赖 npm 自动更新（全平台默认开启）**：macOS / Windows / Linux 默认采用**自动更新（`auto`）**，可在抽屉 `⚙` 设置面板切换 `自动更新` / `提醒` / `关闭`。强制 HTTPS 白名单、Fail-closed **SHA-512 SRI** 校验、tar 路径穿越/符号链接拦截与失败自动回滚。
- **严格隔离与隐私**：零运行时外部依赖，零 `innerHTML` / `eval` / `new Function`，纯本地运行，绝不向外部上传对话或标注内容。详情见 [SECURITY.md](SECURITY.md) 与 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)。

## 本地开发与验证

```bash
npm run audit:release   # 隐私、安全、零依赖与版本一致性门禁
npm test                # 运行全量单元测试、容错测试与 Chromium 端到端验收
npm run install:plugin  # 同步到本地 ~/.gemini/config/plugins/chat-annotator
```

贡献规范请见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## License

[MIT](LICENSE) © 2026 AMortalsOdyssey
