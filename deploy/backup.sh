#!/usr/bin/env bash
# Sao lưu DB trên VPS: pg_dump (nén gzip) vào /opt/smart-travel/backups, giữ 7 ngày gần nhất.
# Cài tay một lần (ship.sh KHÔNG cài), 20:00 UTC = 03:00 giờ Việt Nam:
#   scp deploy/backup.sh xvps:/opt/smart-travel/backup.sh && ssh xvps chmod 700 /opt/smart-travel/backup.sh
#   ssh xvps "echo '0 20 * * * root /opt/smart-travel/backup.sh >> /var/log/smart-travel-backup.log 2>&1' > /etc/cron.d/smart-travel-backup"
# Khôi phục: xem docs/SETUP.md mục "Sao lưu / khôi phục".
set -euo pipefail

DIR=/opt/smart-travel
KEEP_DAYS="${KEEP_DAYS:-7}"
cd "$DIR"
mkdir -p backups
chmod 700 backups

# shellcheck disable=SC1091
set -a; . ./stack.vars; set +a
out="backups/${DB_NAME}-$(date -u +%Y%m%d-%H%M).sql.gz"

docker compose --env-file stack.vars -f compose.yml exec -T postgres \
  pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges \
  | gzip -6 > "$out.tmp"
# gzip hỏng hoặc dump rỗng → không thay bản tốt cũ
gzip -t "$out.tmp"
[ "$(gzip -dc "$out.tmp" | head -c 100000 | grep -c 'PostgreSQL database dump')" -ge 1 ]
mv "$out.tmp" "$out"
chmod 600 "$out"

find backups -name '*.sql.gz' -mtime +"$((KEEP_DAYS - 1))" -delete
echo "$(date -u +%FT%TZ) OK $out $(du -h "$out" | cut -f1)"
