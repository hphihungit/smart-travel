#!/usr/bin/env bash
# Build image trên máy dev (Git Bash / Linux), chuyển lên VPS và chạy lại stack.
#   bash deploy/ship.sh            # build + chuyển + chạy
#   SKIP_BUILD=1 bash deploy/ship.sh
# Cần: Docker chạy trên máy dev; `ssh xvps` vào được VPS (Host trong ~/.ssh/config, đổi bằng VPS_HOST);
# trên VPS: Docker + compose, file /opt/smart-travel/tunnel-token (token Cloudflare tunnel, người dùng tự đặt).
# Lần đầu script tạo /opt/smart-travel/stack.vars (mật khẩu DB, JWT, admin ngẫu nhiên; quyền 600; không rời VPS).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VPS_HOST="${VPS_HOST:-xvps}"
DIR=/opt/smart-travel
PUBLIC_ORIGIN="${PUBLIC_ORIGIN:-https://danangtravel.id.vn}"
OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-http://100.109.155.115:11434}"

say() { printf '\n== %s\n' "$*"; }

# Dùng cùng Web client ID khi build Vite và xác minh token trên VPS.
if [[ -z "${GOOGLE_CLIENT_ID:-}" && -f .env ]]; then
  GOOGLE_CLIENT_ID="$(sed -n 's/^GOOGLE_CLIENT_ID=//p' .env | tail -1 | tr -d '\r')"
fi
if [[ ! ${GOOGLE_CLIENT_ID:-} =~ ^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$ ]]; then
  echo "Thiếu hoặc sai GOOGLE_CLIENT_ID trong .env hoặc môi trường build" >&2
  exit 1
fi
export GOOGLE_CLIENT_ID

if [ -z "${SKIP_BUILD:-}" ]; then
  say "Build image backend + frontend trên máy này"
  # compose gốc bắt buộc JWT_SECRET khi đọc file; lúc build không dùng tới nên đặt giá trị giữ chỗ
  JWT_SECRET="${JWT_SECRET:-build-only-placeholder-not-used-at-runtime}" \
    docker compose --profile full build backend frontend
  docker tag smart-travel-backend:latest smart-travel-backend:prod
  docker tag smart-travel-frontend:latest smart-travel-frontend:prod
fi

say "Chuyển image lên $VPS_HOST (nén gzip)"
docker save smart-travel-backend:prod smart-travel-frontend:prod | gzip -1 | ssh "$VPS_HOST" 'gunzip | docker load'

say "Chép compose + chuẩn bị biến môi trường"
ssh "$VPS_HOST" "mkdir -p $DIR"
scp -q deploy/compose.prod.yml "${VPS_HOST}:$DIR/compose.yml"
ssh "$VPS_HOST" GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID" PUBLIC_ORIGIN="$PUBLIC_ORIGIN" OLLAMA_BASE_URL="$OLLAMA_BASE_URL" DIR="$DIR" 'bash -s' <<'REMOTE'
set -euo pipefail
cd "$DIR"
[ -s tunnel-token ] || { echo "LỖI: thiếu $DIR/tunnel-token"; exit 1; }
# cloudflared chạy bằng uid 65532 (nonroot) → phải đọc được file token, người khác thì không
chown 65532:65532 tunnel-token; chmod 600 tunnel-token
rnd() { head -c 48 /dev/urandom | base64 | tr -d '/+=\n' | head -c "$1"; }
if [ ! -s stack.vars ]; then
  ( umask 077
    { echo "DB_NAME=smart_travel"; echo "DB_USER=smart_travel"
      echo "DB_PASSWORD=$(rnd 32)"; echo "JWT_SECRET=$(rnd 48)"
      echo "ADMIN_EMAIL=admin@danangtravel.id.vn"; echo "ADMIN_PASSWORD=$(rnd 20)"
      echo "PUBLIC_ORIGIN=$PUBLIC_ORIGIN"; echo "OLLAMA_BASE_URL=$OLLAMA_BASE_URL"
      echo "SPRING_PROFILES=seed"; } > stack.vars )
  echo "Đã tạo stack.vars (mật khẩu ngẫu nhiên, chỉ root đọc được)"
fi
if grep -q '^GOOGLE_CLIENT_ID=' stack.vars; then
  sed -i "s/^GOOGLE_CLIENT_ID=.*/GOOGLE_CLIENT_ID=$GOOGLE_CLIENT_ID/" stack.vars
else
  printf '\nGOOGLE_CLIENT_ID=%s\n' "$GOOGLE_CLIENT_ID" >> stack.vars
fi
docker compose --env-file stack.vars -f compose.yml up -d --remove-orphans
echo "Chờ backend sẵn sàng…"
for _ in $(seq 1 60); do
  if docker compose --env-file stack.vars -f compose.yml exec -T frontend wget -qO- http://backend:8080/actuator/health 2>/dev/null | grep -q '"UP"'; then
    echo "backend UP"; break; fi
  sleep 3
done
docker image prune -f >/dev/null
docker compose --env-file stack.vars -f compose.yml ps --format '{{.Service}}\t{{.Status}}'
free -m | sed -n 2p
REMOTE

say "Kiểm tra link công khai"
code="$(curl -s -o /dev/null -w '%{http_code}' -m 15 "$PUBLIC_ORIGIN/api/v1/areas" || true)"
echo "  $PUBLIC_ORIGIN/api/v1/areas → $code"
