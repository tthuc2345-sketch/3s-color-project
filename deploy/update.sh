#!/usr/bin/env bash
# 3S COLOR – khởi động lần đầu / cập nhật phiên bản mới trên máy chủ
#   bash /opt/3s-color/deploy/update.sh
# Lấy mã mới nhất từ GitHub, build lại và khởi động. Dữ liệu (CSDL, file tải lên) được giữ nguyên.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! grep -qE '^SEED_ADMIN_PASSWORD=.{8,}' .env && grep -qE '^SEED_ON_EMPTY=true' .env \
   && ! docker compose -f docker-compose.prod.yml ps -q db 2>/dev/null | grep -q .; then
  echo "Lưu ý: SEED_ADMIN_PASSWORD trong .env đang trống/ngắn – sẽ KHÔNG có tài khoản quản trị mẫu."
  echo "Sửa: nano .env   rồi chạy lại. (Nhấn Ctrl+C để dừng, hoặc chờ 10 giây để tiếp tục)"
  sleep 10
fi

if [ -d .git ]; then
  echo "==> Lấy mã nguồn mới nhất"
  git pull --ff-only
fi

echo "==> Build & khởi động (lần đầu mất 5–10 phút)"
docker compose -f docker-compose.prod.yml up -d --build --remove-orphans
docker image prune -f >/dev/null

echo "==> Trạng thái"
docker compose -f docker-compose.prod.yml ps
DOMAIN=$(grep -E '^DOMAIN=' .env | cut -d= -f2)
echo
echo "Website: https://$DOMAIN   ·   Xem log: docker compose -f docker-compose.prod.yml logs -f api"
