# Security Policy / 安全策略

## Security Architecture / 安全架构

Chat Annotator is built as a local-first, zero-runtime-dependency plugin for Antigravity:
Chat Annotator 是一款纯本地优先、零运行时外部依赖的 Antigravity 插件：

- **Zero external runtime dependencies / 零运行时外部依赖**：Only Node.js ≥ 22 built-in modules are used. / 仅使用 Node.js ≥ 22 标准内置模块。
- **Zero host DOM mutation / 零宿主 DOM 修改**：Highlights use the browser CSS Custom Highlight API (`CSS.highlights`) and an isolated sibling overlay; React text nodes are never wrapped or altered. / 高亮基于浏览器 `CSS.highlights` 与独立浮层实现，绝不包裹或改写宿主 React 文本节点。
- **Fail-closed CDP RPC boundary / Fail-closed CDP RPC 边界**：Only the trusted default main-frame execution context of eligible Antigravity pages may invoke the RPC binding (`__agChatAnnotatorRpc`), with strict payload limits (`256 KiB`) and input sanitization. / 仅允许受信任 Antigravity 主窗口主帧上下文调用 RPC 绑定，并执行严格载荷上限（`256 KiB`）与输入清洗。
- **No unsafe DOM sinks / 零危险 DOM 注入**：Zero `innerHTML`, `eval`, or `new Function` in runtime code. / 运行时代码零 `innerHTML`、`eval`、`new Function`。
- **Private local persistence / 本地私有持久化**：User annotations and settings are stored strictly outside the plugin installation folder (`~/.gemini/config/chat-annotator-data/`, directory `0700`, files `0600`). / 所有标注与偏好设置均隔离保存在插件目录之外（目录 `0700`、文件 `0600`），绝不上传外部服务器。
- **Verified updates / 签名校验自动更新**：Online updates strictly enforce HTTPS trusted-host allowlists, `16 MiB` size limits, fail-closed SHA-512 SRI cryptographic verification, tar path-traversal and symlink rejection, staged validation, and automatic rollback. / 在线更新强制 HTTPS 白名单、16 MiB 体积限制、Fail-closed SHA-512 SRI 校验、tar 路径穿越/软链拦截与失败自动回滚。

## Reporting a Vulnerability / 漏洞反馈

Please report security issues privately via GitHub Security Advisories on the repository rather than opening a public issue. Include reproduction steps and affected version.
如发现安全问题，请通过仓库 GitHub Security Advisories 私密提交（请勿公开提 Issue），并附上复现步骤与受影响版本。
