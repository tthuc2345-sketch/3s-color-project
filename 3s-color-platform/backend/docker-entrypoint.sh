#!/bin/sh
# Khởi động backend trong Docker: cập nhật cấu trúc CSDL → (tùy chọn) nạp dữ liệu mẫu → chạy API
set -e

echo "[api] Áp dụng migration…"
npx prisma migrate deploy

if [ "${SEED_ON_EMPTY:-true}" = "true" ]; then
  node scripts/seed-if-empty.js
fi

echo "[api] Khởi động NestJS trên cổng ${PORT:-4000}"
exec node dist/main.js
