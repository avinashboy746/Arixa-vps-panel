#!/usr/bin/env bash
# ARIXA VPS HOSTING - Container / CodeSandbox Launcher (no systemd required)
# Automatically generates missing runtime secrets in .env (chmod 600), starts the
# HMAC-authenticated Node Agent on 127.0.0.1:9443, and launches the Panel on PORT (3000).

set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${APP_DIR}"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

if [[ -z "${NODE_AGENT_SECRET:-}" ]]; then
  NODE_AGENT_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
  export NODE_AGENT_SECRET
fi

if [[ -z "${ARIXA_SESSION_SECRET:-}" ]]; then
  ARIXA_SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
  export ARIXA_SESSION_SECRET
fi

export PORT="${ARIXA_PORT:-${PORT:-3000}}"
export PANEL_HOST="${PANEL_HOST:-0.0.0.0}"
export NODE_AGENT_HOST="127.0.0.1"
export NODE_AGENT_PORT="${NODE_AGENT_PORT:-9443}"

echo "[ARIXA] Starting integrated Node Agent on 127.0.0.1:${NODE_AGENT_PORT}..."
npx tsx node-agent/agent.ts &
AGENT_PID=$!

cleanup() {
  echo "[ARIXA] Stopping Node Agent (PID ${AGENT_PID})..."
  kill "${AGENT_PID}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[ARIXA] Starting ARIXA Panel on http://${PANEL_HOST}:${PORT}..."
exec npx tsx server.ts
