# Contributing to Chat Annotator / 参与贡献

Thanks for helping improve Chat Annotator! / 感谢你帮助改进 Chat Annotator！

## Requirements / 环境要求

- Node.js `>= 22.0.0`
- Zero external runtime dependencies (`package.json` `dependencies` must remain empty / 运行时零外部依赖，`dependencies` 必须保持为空)
- Optional: Google Chrome installed locally to run the headless Chromium integration tests / 可选：本机安装 Chrome 以运行无头 Chromium 端到端测试

## Development & Verification / 本地开发与验证

```bash
# Run security, privacy, zero-dependency, and version-parity gate
# 运行隐私、安全、零依赖与版本一致性门禁
npm run audit:release

# Run full unit + CDP + MCP + headless Chromium test suite
# 运行全量单元测试、CDP、MCP 与无头 Chromium 端到端测试
npm test

# Inspect local plugin & data health
# 检查本机插件运行态与数据健康状态
npm run doctor
```

## Guidelines / 开发红线

1. Keep all user data isolated in `~/.gemini/config/chat-annotator-data/` (never inside the plugin install directory). / 所有用户数据必须隔离在 `~/.gemini/config/chat-annotator-data/`，严禁写入插件代码目录。
2. Never mutate host Antigravity React text nodes; use `CSS.highlights` or isolated portal overlays. / 严禁修改宿主 Antigravity 的 React 文本节点，仅使用 `CSS.highlights` 或独立浮层。
3. Never use `innerHTML`, `eval`, or `new Function` in `src/`. / `src/` 内严禁使用 `innerHTML`、`eval` 或 `new Function`。
4. Keep versions synchronized across `package.json`, `plugin.json`, `src/injector.mjs`, `src/mcp-server.mjs`, `src/mcp-app/hub.html`, and `src/client/annotator-client.js` (enforced by `npm run audit:release`). / 保持各处版本号完全一致（由 `npm run audit:release` 强校验）。
5. Keep user-facing docs, UI copy, and CLI messages bilingual (English & Simplified Chinese). / 所有面向用户的文档、界面文案与 CLI 输出均须保持中英双语同步。
