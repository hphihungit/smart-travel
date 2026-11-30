#!/usr/bin/env bash
# Bật bản demo công khai trên máy này (Git Bash / Linux / macOS):
#   Postgres + backend + nginx FE bằng Docker Compose (profile full), Ollama chạy sẵn trên máy (chỉ 127.0.0.1),
#   Cloudflare tunnel chỉ cho web (cổng 8081):
#   - có .demo/hostname (hoặc DEMO_HOSTNAME) + .demo/tunnel-token → named tunnel, link cố định https://<hostname>;
#   - không có → quick tunnel, link https://<ngẫu nhiên>.trycloudflare.com ĐỔI mỗi lần bật.
# Tắt: scripts/demo-down.sh.
#
# Biến tuỳ chọn:
#   DEMO_HOSTNAME        tên miền công khai của named tunnel (mặc định: đọc .demo/hostname)
#   DEMO_ADMIN_PASSWORD  mật khẩu admin của DB demo (mặc định: sinh ngẫu nhiên một lần, lưu ở .demo/admin-password)
#   FULL_DB_NAME         tên DB demo (mặc định smart_travel_demo, tách khỏi DB dev)
#   CLOUDFLARED          đường dẫn cloudflared (mặc định: trong PATH, hoặc D:\DevCache\cloudflared\cloudflared.exe)
#   OLLAMA_URL           Ollama trên máy (mặc định http://127.0.0.1:11434)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
STATE="$ROOT/.demo"
mkdir -p "$STATE"
export FULL_DB_NAME="${FULL_DB_NAME:-smart_travel_demo}"
OLLAMA_URL="${OLLAMA_URL:-http://127.0.0.1:11434}"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\nLỖI: %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- công cụ
command -v docker >/dev/null || die "không thấy docker (Windows: thêm %LOCALAPPDATA%\\Programs\\DockerDesktop\\resources\\bin vào PATH)"
docker version >/dev/null 2>&1 || die "Docker chưa chạy (mở Docker Desktop)"
if [ -z "${CLOUDFLARED:-}" ]; then
  if command -v cloudflared >/dev/null; then CLOUDFLARED=cloudflared
  elif [ -x /d/DevCache/cloudflared/cloudflared.exe ]; then CLOUDFLARED=/d/DevCache/cloudflared/cloudflared.exe
  else die "không thấy cloudflared — tải bản chính thức: https://github.com/cloudflare/cloudflared/releases"; fi
fi

# ---------------------------------------------------------------- Ollama (không bắt buộc: thiếu thì web vẫn chạy, chat báo bảo trì)
say "Kiểm tra Ollama ở $OLLAMA_URL"
if tags="$(curl -s -m 5 "$OLLAMA_URL/api/tags")"; then
  for m in qwen2.5:7b-instruct bge-m3; do
    printf '%s' "$tags" | grep -q "\"$m" || echo "  CẢNH BÁO: thiếu model $m (ollama pull $m) — chat sẽ không trả lời được"
  done
  echo "  Ollama OK"
else
  echo "  CẢNH BÁO: Ollama chưa chạy — web vẫn dùng được, chat sẽ báo 'đang bảo trì'."
  echo "  Chạy (PowerShell): \$env:OLLAMA_MODELS='D:\\DevCache\\ollama\\models'; \$env:GGML_VK_VISIBLE_DEVICES='-1'; \$env:CUDA_VISIBLE_DEVICES='-1'; ollama serve"
fi

# ---------------------------------------------------------------- Postgres + DB demo riêng
say "Khởi động Postgres, tạo DB $FULL_DB_NAME nếu chưa có"
# Docker Desktop (Windows) đôi khi chưa nhả cổng 5432 khi container vừa bị tạo lại → thử lại vài lần
pg_ok=""
for _ in 1 2 3 4 5; do
  if docker compose up -d --wait postgres >/dev/null 2>&1; then pg_ok=1; break; fi
  sleep 3
done
[ -n "$pg_ok" ] || die "Postgres không khởi động được — xem: docker compose up postgres"
docker compose exec -T -e DEMO_DB="$FULL_DB_NAME" postgres sh -c '
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_database WHERE datname = '"'"'$DEMO_DB'"'"'" | grep -q 1 \
    || createdb -U "$POSTGRES_USER" "$DEMO_DB"'

# ---------------------------------------------------------------- mật khẩu admin của DB demo
# AdminBootstrap chỉ tạo admin khi chưa có → giữ cùng một mật khẩu cho các lần bật sau
if [ -z "${DEMO_ADMIN_PASSWORD:-}" ]; then
  if [ ! -s "$STATE/admin-password" ]; then
    (umask 077; head -c 18 /dev/urandom | base64 | tr -d '/+=' > "$STATE/admin-password")
  fi
  DEMO_ADMIN_PASSWORD="$(cat "$STATE/admin-password")"
fi

# ---------------------------------------------------------------- tunnel
if [ -s "$STATE/tunnel.pid" ] && kill -0 "$(cat "$STATE/tunnel.pid")" 2>/dev/null; then
  die "tunnel cũ còn chạy — chạy scripts/demo-down.sh trước"
fi
: > "$STATE/tunnel.log"
# Link cố định: named tunnel tạo trên Cloudflare dashboard (public hostname → http://localhost:8081).
# Token đọc từ file (--token-file) để không hiện trên dòng lệnh / danh sách tiến trình.
if [ -z "${DEMO_HOSTNAME:-}" ] && [ -s "$STATE/hostname" ]; then
  DEMO_HOSTNAME="$(tr -d '[:space:]' < "$STATE/hostname")"
fi
if [ -n "${DEMO_HOSTNAME:-}" ]; then
  printf '%s' "$DEMO_HOSTNAME" | grep -qE '^[a-z0-9.-]+\.[a-z]{2,}$' || die "DEMO_HOSTNAME không hợp lệ: $DEMO_HOSTNAME"
  [ -s "$STATE/tunnel-token" ] || die "thiếu $STATE/tunnel-token (dán token tunnel từ Cloudflare vào file này)"
  say "Mở Cloudflare named tunnel cho https://$DEMO_HOSTNAME"
  nohup "$CLOUDFLARED" tunnel --no-autoupdate run --token-file "$STATE/tunnel-token" >"$STATE/tunnel.log" 2>&1 &
  echo $! > "$STATE/tunnel.pid"
  URL="https://$DEMO_HOSTNAME"
  ok=""
  for _ in $(seq 1 30); do
    if grep -q 'Registered tunnel connection' "$STATE/tunnel.log"; then ok=1; break; fi
    sleep 1
  done
  [ -n "$ok" ] || die "tunnel chưa kết nối được Cloudflare (token sai?), xem $STATE/tunnel.log"
else
  say "Mở Cloudflare quick tunnel tới http://localhost:8081 (link tạm; đặt .demo/hostname + .demo/tunnel-token để dùng link cố định)"
  nohup "$CLOUDFLARED" tunnel --no-autoupdate --url http://localhost:8081 >"$STATE/tunnel.log" 2>&1 &
  echo $! > "$STATE/tunnel.pid"
  URL=""
  for _ in $(seq 1 60); do
    URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$STATE/tunnel.log" | head -1 || true)"
    [ -n "$URL" ] && break
    sleep 1
  done
  [ -n "$URL" ] || die "không lấy được link tunnel, xem $STATE/tunnel.log"
fi
echo "$URL" > "$STATE/url"
echo "  $URL"

# ---------------------------------------------------------------- backend + FE
say "Build và chạy backend + FE (lần đầu mất vài phút)"
FULL_CORS_ORIGINS="$URL,http://localhost:8081" \
COOKIE_SECURE=true \
FORWARD_HEADERS_STRATEGY=native \
ADMIN_PASSWORD="$DEMO_ADMIN_PASSWORD" \
  docker compose --profile full up -d --build --force-recreate backend frontend

say "Chờ backend sẵn sàng"
ok=""
for _ in $(seq 1 90); do
  if curl -s -m 3 http://127.0.0.1:8080/actuator/health | grep -q '"UP"'; then ok=1; break; fi
  sleep 2
done
[ -n "$ok" ] || die "backend chưa lên sau 3 phút — xem: docker compose logs backend"

say "Chờ link công khai phản hồi"
ok=""
for _ in $(seq 1 30); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' -m 10 "$URL/api/v1/areas")" = 200 ]; then ok=1; break; fi
  sleep 2
done
[ -n "$ok" ] || echo "  CẢNH BÁO: $URL chưa trả lời (DNS có thể cần thêm ít phút)"

cat <<EOF

Bản demo đang chạy:  $URL
  Admin: email = ADMIN_EMAIL trong .env; mật khẩu lưu ở $STATE/admin-password (chỉ máy này)
  Chat chạy trên CPU: mỗi câu ~1–1,5 phút. AI tắt thì web vẫn chạy, chat báo bảo trì.
  Tắt demo (đóng link): scripts/demo-down.sh
EOF
