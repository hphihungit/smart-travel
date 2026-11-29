#!/usr/bin/env bash
# Tắt bản demo: đóng Cloudflare tunnel (link công khai hết hiệu lực) và dừng backend + FE.
# Postgres (dùng chung với dev) và dữ liệu DB demo được giữ lại.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
STATE="$ROOT/.demo"

if [ -s "$STATE/tunnel.pid" ]; then
  kill "$(cat "$STATE/tunnel.pid")" 2>/dev/null || true
  rm -f "$STATE/tunnel.pid" "$STATE/url"
fi
# Windows: tiến trình cloudflared.exe có thể không chết theo PID của Git Bash
if command -v taskkill >/dev/null 2>&1; then
  taskkill //F //IM cloudflared.exe >/dev/null 2>&1 || true
fi
echo "Đã đóng tunnel"

docker compose --profile full stop backend frontend
echo "Đã dừng backend + FE (Postgres vẫn chạy cho dev)"
