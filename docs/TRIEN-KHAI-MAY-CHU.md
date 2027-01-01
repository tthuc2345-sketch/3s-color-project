# Đưa website 3S COLOR lên Internet (chạy thật)

Sau khi làm xong, website chạy tại `https://ten-mien-cua-ban` với HTTPS (ổ khóa xanh). Hệ thống tự khởi động lại khi máy chủ reboot và có sao lưu dữ liệu hằng ngày.

```mermaid
flowchart LR
  K[Khách hàng] -- "https://ten-mien" --> C[Caddy :443<br/>HTTPS tự động]
  subgraph VPS[Máy chủ VPS – Docker]
    C --> W[Frontend Next.js]
    W --> A[Backend NestJS]
    A --> D[(PostgreSQL)]
  end
```

Chỉ cổng 80/443 (web) và 22 (SSH) mở ra Internet. CSDL và API nằm kín bên trong.

---

## Phần A – Việc bạn cần chuẩn bị (cần thanh toán, chỉ chủ tài khoản làm được)

### A1. Thuê máy chủ ảo (VPS)

| Yêu cầu | Tối thiểu | Khuyên dùng |
|---|---|---|
| Hệ điều hành | **Ubuntu 22.04 hoặc 24.04 LTS** (64-bit) | Ubuntu 24.04 |
| CPU / RAM | 1 vCPU / 2 GB | 2 vCPU / 4 GB |
| Ổ cứng | 25 GB SSD | 40 GB+ (ảnh và file khách tải lên tăng dần) |
| Vị trí | Việt Nam hoặc Singapore (truy cập nhanh từ VN) | |

- Nhà cung cấp trong nước (thanh toán VNĐ, có hóa đơn): Viettel IDC, VNPT, BizFly Cloud, Vietnix, AZDIGI, Mắt Bão…
- Nhà cung cấp quốc tế: DigitalOcean, Vultr, Linode (chọn vùng Singapore).
- Chi phí tham khảo: khoảng 150.000 – 400.000đ/tháng cho cấu hình trên. Hãy xem giá hiện tại trên trang nhà cung cấp.

Khi tạo VPS, chọn đăng nhập bằng **SSH key** nếu có (an toàn hơn mật khẩu). Sau khi tạo xong, ghi lại **địa chỉ IP** của máy chủ.

### A2. Mua tên miền

Ví dụ `3scolor.vn` hoặc `3scolor.com.vn` tại Mắt Bão, PA Vietnam, iNET, Nhân Hòa… Tên miền `.vn` cần giấy tờ của chủ thể đăng ký.

### A3. Trỏ tên miền về máy chủ

Trong trang quản lý DNS của nhà cung cấp tên miền, tạo 2 bản ghi:

| Loại | Tên (Host) | Giá trị | TTL |
|---|---|---|---|
| A | `@` | IP của VPS | mặc định |
| A | `www` | IP của VPS | mặc định |

Chờ 5 – 30 phút. Kiểm tra trên máy tính của bạn bằng lệnh sau; kết quả phải ra đúng IP của VPS:

```powershell
nslookup ten-mien-cua-ban.vn
```

> Tên miền **phải trỏ đúng trước** khi khởi động website, vì Caddy cần nó để xin chứng chỉ HTTPS.

---

## Phần B – Cài đặt trên máy chủ (khoảng 15 phút)

### B1. Đăng nhập vào máy chủ

Từ máy Windows (PowerShell):

```powershell
ssh root@IP_CUA_VPS
```

### B2. Chạy script cài đặt

Thay `3scolor.vn` bằng tên miền của bạn:

```bash
curl -fsSL https://raw.githubusercontent.com/tthuc2345-sketch/3s-color-project/main/deploy/setup-server.sh -o setup.sh
sudo DOMAIN=3scolor.vn bash setup.sh
```

Script sẽ:

- Cài Docker.
- Bật tường lửa (chỉ mở SSH, 80, 443).
- Tạo bộ nhớ swap.
- Tải mã nguồn vào `/opt/3s-color`.
- Tạo file `/opt/3s-color/.env`, trong đó **mật khẩu CSDL và khóa bảo mật được sinh ngẫu nhiên**, không hiển thị ra màn hình.

### B3. Đặt mật khẩu quản trị

```bash
nano /opt/3s-color/.env
```

Điền dòng `SEED_ADMIN_PASSWORD=` bằng mật khẩu mạnh, ≥ 8 ký tự, có chữ hoa, chữ thường và số. Nếu muốn, sửa thêm `SEED_ADMIN_EMAIL`. Lưu bằng `Ctrl+O`, `Enter`, rồi thoát bằng `Ctrl+X`.

### B4. Khởi động website

```bash
bash /opt/3s-color/deploy/update.sh
```

Lần đầu mất 5 – 10 phút để build. Khi xong, mở `https://ten-mien-cua-ban.vn` và đăng nhập quản trị tại `https://ten-mien-cua-ban.vn/admin`.

Lần đầu khởi động sẽ nạp **dữ liệu khởi đầu** (`SEED_MODE=production`):

- Tài khoản quản trị.
- Danh mục, sản phẩm mẫu, bảng giá, chất liệu, banner.
- **Không có** đơn hàng, khách hàng, tài khoản demo hay số liệu giả.

Sau đó bạn sửa sản phẩm, giá, banner và thông tin liên hệ thật trong trang quản trị:

- **Giao diện & nội dung:** hotline, Zalo, địa chỉ, **tài khoản ngân hàng** (dùng cho mã QR chuyển khoản).
- **Sản phẩm, Bảng giá:** sửa hoặc xóa sản phẩm mẫu, đặt giá thật.
- **Tài khoản & phân quyền:** tạo tài khoản cho nhân viên.

> Sau lần chạy đầu, có thể xóa giá trị `SEED_ADMIN_PASSWORD` trong `.env`. Dữ liệu mẫu chỉ được nạp khi CSDL còn trống, nên không bao giờ ghi đè dữ liệu thật.

### B5. Bật sao lưu tự động hằng ngày

```bash
crontab -e
```

Thêm dòng sau (sao lưu lúc 2h sáng, giữ 14 bản gần nhất trong `/opt/3s-color-backups`):

```
0 2 * * * bash /opt/3s-color/deploy/backup.sh >> /var/log/3s-backup.log 2>&1
```

Nên định kỳ tải thư mục sao lưu về máy khác, hoặc bật tính năng snapshot hay backup của nhà cung cấp VPS.

---

## Phần C – Vận hành hằng ngày

| Việc | Lệnh (trên máy chủ, trong `/opt/3s-color`) |
|---|---|
| Cập nhật phiên bản mới (sau khi đẩy code lên GitHub) | `bash deploy/update.sh` |
| Xem trạng thái | `docker compose -f docker-compose.prod.yml ps` |
| Xem log API / web / HTTPS | `docker compose -f docker-compose.prod.yml logs -f api` (hoặc `web`, `caddy`) |
| Khởi động lại | `docker compose -f docker-compose.prod.yml restart` |
| Sao lưu ngay | `bash deploy/backup.sh` |
| Khôi phục CSDL từ bản sao lưu | `gunzip -c /opt/3s-color-backups/db-YYYYMMDD-HHMM.sql.gz \| docker compose -f docker-compose.prod.yml exec -T db psql -U threescolor -d threescolor` (chỉ nên làm trên CSDL trống) |

Máy chủ khởi động lại thì website tự chạy lại (`restart: always`). Chứng chỉ HTTPS được Caddy tự gia hạn.

## Phần D – Xử lý sự cố

| Hiện tượng | Nguyên nhân thường gặp |
|---|---|
| Trình duyệt báo "Không an toàn" / lỗi chứng chỉ | Tên miền chưa trỏ đúng IP, hoặc cổng 80/443 bị chặn ở tường lửa của nhà cung cấp VPS. Xem `docker compose -f docker-compose.prod.yml logs caddy` |
| Build bị dừng giữa chừng (`Killed`) | Thiếu RAM. Script đã tạo swap 2GB; nếu vẫn lỗi, nâng VPS lên 4GB |
| Không đăng nhập được quản trị | Lần chạy đầu thiếu `SEED_ADMIN_PASSWORD`. Kiểm tra `docker compose -f docker-compose.prod.yml logs api \| grep seed` |
| Đăng nhập xong vẫn bị đẩy ra | Phải truy cập bằng **https://** (cookie chỉ gửi qua HTTPS khi chạy thật) |

## Phần E – Lưu ý pháp lý khi bán hàng online tại Việt Nam

Website có chức năng **đặt hàng trực tuyến**. Theo quy định về thương mại điện tử, chủ website bán hàng cần **thông báo website với Bộ Công Thương** tại https://online.gov.vn và gắn logo "Đã thông báo" lên website. Nên bổ sung các trang chính sách: bảo mật thông tin, đổi trả, vận chuyển, thanh toán. Hãy kiểm tra yêu cầu hiện hành, hoặc hỏi đơn vị tư vấn, trước khi mở bán chính thức.
