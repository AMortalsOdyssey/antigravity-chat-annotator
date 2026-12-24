# Contributing to Chat Annotator

Thanks for helping improve Chat Annotator!

## Requirements

- Node.js `>= 22.0.0`
- Zero external runtime dependencies (`package.json` `dependencies` must remain empty)
- Optional: Google Chrome installed locally to run the headless Chromium integration tests

## Development & Verification

```bash
# Run security, privacy, zero-dependency, and version-parity gate
npm run audit:release

# Run full unit + CDP + MCP + headless Chromium test suite
npm test

# Inspect local plugin & data health
npm run doctor
```

## Guidelines

1. Keep all user data isolated in `~/.gemini/config/chat-annotator-data/` (never inside the plugin install directory).
2. Never mutate host Antigravity React text nodes; use `CSS.highlights` or isolated portal overlays.
3. Never use `innerHTML`, `eval`, or `new Function` in `src/`.
4. Keep versions synchronized across `package.json`, `plugin.json`, `src/injector.mjs`, `src/mcp-server.mjs`, and `src/client/annotator-client.js` (enforced by `npm run audit:release`).
