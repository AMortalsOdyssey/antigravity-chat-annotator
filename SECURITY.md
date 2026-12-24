# Security Policy

## Security Architecture

Chat Annotator is built as a local-first, zero-runtime-dependency plugin for Antigravity:

- **Zero external runtime dependencies**: Only Node.js >= 22 built-in modules are used.
- **Zero host DOM mutation**: Highlights use the browser CSS Custom Highlight API (`CSS.highlights`) and a sibling SVG overlay; React text nodes are never wrapped or altered.
- **Fail-closed CDP RPC boundary**: Only the trusted default main-frame execution context of eligible Antigravity pages may invoke the RPC binding (`__agChatAnnotatorRpc`), with strict payload limits (`256 KiB`) and input sanitization.
- **No unsafe DOM sinks**: Zero `innerHTML`, `eval`, or `new Function` in runtime code.
- **Private local persistence**: User annotations and settings are stored strictly outside the plugin installation folder (`~/.gemini/config/chat-annotator-data/`, directory `0700`, files `0600`).
- **Verified updates**: Online updates strictly enforce HTTPS trusted-host allowlists, `16 MiB` size limits, fail-closed SHA-512 SRI cryptographic verification, tar path-traversal and symlink rejection, staged validation, and automatic rollback.

## Reporting a Vulnerability

Please report security issues privately via GitHub Security Advisories on the repository rather than opening a public issue. Include reproduction steps and affected version.
