#!/usr/bin/env bash
# 3S COLOR – sao lưu CSDL + file tải lên, giữ 14 bản gần nhất
#   bash /opt/3s-color/deploy/backup.sh
# Chạy tự động 2h sáng mỗi ngày (thêm bằng: crontab -e):
#   0 2 * * * bash /opt/3s-color/deploy/backup.sh >> /var/log/3s-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${BACKUP_DIR:-/opt/3s-color-backups}"
KEEP="${KEEP:-14}"
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$DEST" && chmod 700 "$DEST"
set -a; . ./.env; set +a
C="docker compose -f docker-compose.prod.yml"

$C exec -T db pg_dump -U "${POSTGRES_USER:-threescolor}" -d "${POSTGRES_DB:-threescolor}" --no-owner | gzip > "$DEST/db-$STAMP.sql.gz"
$C exec -T api tar -czf - -C /app storage > "$DEST/storage-$STAMP.tar.gz"

ls -1t "$DEST"/db-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
ls -1t "$DEST"/storage-*.tar.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "$(date '+%F %T') Đã sao lưu: $DEST/db-$STAMP.sql.gz, storage-$STAMP.tar.gz"
