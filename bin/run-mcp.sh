#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

find_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for candidate in \
    /opt/homebrew/bin/node \
    /usr/local/bin/node \
    "${HOME}/.volta/bin/node" \
    "${HOME}/.asdf/shims/node" \
    "${HOME}/.local/share/mise/shims/node" \
    "${HOME}/.local/share/fnm/aliases/default/bin/node"; do
    if [[ -x "${candidate}" ]]; then
      echo "${candidate}"
      return 0
    fi
  done
  if [[ -d "${HOME}/.nvm/versions/node" ]]; then
    local nvm_node
    nvm_node="$(ls -1d "${HOME}/.nvm/versions/node"/*/bin/node 2>/dev/null | sort -V | tail -n 1 || true)"
    if [[ -n "${nvm_node}" && -x "${nvm_node}" ]]; then
      echo "${nvm_node}"
      return 0
    fi
  fi
  echo "node not found in PATH or standard macOS/Linux locations" >&2
  return 1
}

NODE_BIN="$(find_node)"
exec "${NODE_BIN}" "${PLUGIN_ROOT}/src/mcp-server.mjs"
