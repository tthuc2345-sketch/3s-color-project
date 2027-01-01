#!/usr/bin/env bash
# =====================================================================
# 3S COLOR – cài đặt lần đầu trên máy chủ Ubuntu 22.04 / 24.04 (chạy bằng root)
#   curl -fsSL https://raw.githubusercontent.com/tthuc2345-sketch/3s-color-project/main/deploy/setup-server.sh -o setup.sh
#   sudo DOMAIN=ten-mien-cua-ban.vn bash setup.sh
# Việc script làm:
#   1. Cài Docker + Compose, bật tường lửa (chỉ mở SSH, 80, 443)
#   2. Tạo swap 2GB (tránh thiếu RAM khi build)
#   3. Tải mã nguồn vào /opt/3s-color
#   4. Tạo file .env với mật khẩu CSDL & AUTH_SECRET ngẫu nhiên (không in ra màn hình)
# Sau đó bạn tự điền SEED_ADMIN_PASSWORD trong /opt/3s-color/.env rồi chạy deploy/update.sh
# =====================================================================
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/tthuc2345-sketch/3s-color-project.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/3s-color}"
DOMAIN="${DOMAIN:-}"

if [ "$(id -u)" -ne 0 ]; then echo "Hãy chạy bằng root (sudo)."; exit 1; fi
if [ -z "$DOMAIN" ]; then echo "Thiếu tên miền. Ví dụ: sudo DOMAIN=3scolor.vn bash setup.sh"; exit 1; fi

echo "==> [1/4] Cài Docker"
if ! command -v docker >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y ca-certificates curl git
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker
apt-get install -y ufw >/dev/null
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
echo "    Tường lửa: chỉ mở SSH, 80, 443"

echo "==> [2/4] Swap"
if [ "$(swapon --show | wc -l)" -eq 0 ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "    Đã tạo swap 2GB"
else
  echo "    Đã có swap – bỏ qua"
fi

echo "==> [3/4] Tải mã nguồn vào $APP_DIR"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

echo "==> [4/4] Tạo file cấu hình .env"
ENV_FILE="$APP_DIR/.env"
if [ -f "$ENV_FILE" ]; then
  echo "    Đã có $ENV_FILE – giữ nguyên"
else
  rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  umask 077
  cat > "$ENV_FILE" <<EOF
# Cấu hình chạy thật – KHÔNG chia sẻ file này
DOMAIN=$DOMAIN
POSTGRES_USER=threescolor
POSTGRES_PASSWORD=$(rand 32)
POSTGRES_DB=threescolor
AUTH_SECRET=$(rand 64)

# Dữ liệu mẫu được nạp ở lần chạy đầu (khi CSDL trống).
# Đặt false nếu muốn bắt đầu với CSDL trống hoàn toàn (khi đó cần tự tạo tài khoản quản trị).
SEED_ON_EMPTY=true
# production = chỉ tài khoản quản trị + danh mục, sản phẩm, bảng giá, banner (không có đơn hàng, khách, tài khoản demo)
SEED_MODE=production
SEED_ADMIN_EMAIL=admin@$DOMAIN
# >>> TỰ ĐIỀN mật khẩu quản trị (≥ 8 ký tự) trước khi chạy deploy/update.sh <<<
SEED_ADMIN_PASSWORD=
EOF
  echo "    Đã tạo $ENV_FILE (mật khẩu CSDL & AUTH_SECRET sinh ngẫu nhiên)"
fi
chmod +x "$APP_DIR"/deploy/*.sh

cat <<EOF

=====================================================================
 Xong phần cài đặt. Việc tiếp theo:
  1. Điền mật khẩu quản trị:   nano $ENV_FILE   (dòng SEED_ADMIN_PASSWORD)
  2. Khởi động website:        bash $APP_DIR/deploy/update.sh
  3. Mở https://$DOMAIN  (tên miền phải trỏ bản ghi A về IP máy chủ này)
=====================================================================
EOF
