# 3S COLOR – Website thiết kế & in ấn + Hệ thống quản trị

Hệ thống gồm **3 phần tách biệt**:

| Phần | Công nghệ | Thư mục | Cổng mặc định |
|---|---|---|---|
| **Frontend (FE)** – website khách hàng + trang quản trị | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4 | [`frontend/`](frontend/) | 3000 |
| **Backend (BE / API)** – nghiệp vụ, phân quyền, lưu file | NestJS 11, Prisma 6, TypeScript | [`backend/`](backend/) | 4000 |
| **Cơ sở dữ liệu** | PostgreSQL 16 (chạy trong Docker) | `docker-compose.yml` | 5433 (host) |

Tài liệu nghiệp vụ: [docs/BAO-CAO-LUONG-NGHIEP-VU.md](docs/BAO-CAO-LUONG-NGHIEP-VU.md) · **Đưa lên Internet (VPS + tên miền + HTTPS): [docs/TRIEN-KHAI-MAY-CHU.md](docs/TRIEN-KHAI-MAY-CHU.md)**

---

## Mục lục

1. [Kiến trúc](#1-kiến-trúc)
2. [Yêu cầu môi trường](#2-yêu-cầu-môi-trường)
3. [Cách 1 – Chạy toàn bộ bằng Docker (khuyên dùng)](#3-cách-1--chạy-toàn-bộ-bằng-docker-khuyên-dùng)
4. [Cách 2 – Chạy FE và BE trên localhost để phát triển](#4-cách-2--chạy-fe-và-be-trên-localhost-để-phát-triển)
5. [Biến môi trường](#5-biến-môi-trường)
6. [Tài khoản mẫu](#6-tài-khoản-mẫu)
7. [Kiểm thử](#7-kiểm-thử)
8. [Cấu trúc mã nguồn](#8-cấu-trúc-mã-nguồn)
9. [Danh sách API](#9-danh-sách-api)
10. [Lệnh thường dùng & xử lý sự cố](#10-lệnh-thường-dùng--xử-lý-sự-cố)

---

## 1. Kiến trúc

```mermaid
flowchart LR
  B[Trình duyệt] -- "trang web, /api/*, /media/*" --> FE[Frontend Next.js :3000]
  FE -- "Server Components / Server Actions<br/>gọi HTTP kèm cookie phiên" --> BE[Backend NestJS :4000]
  FE -. "rewrite /api/*, /media/*" .-> BE
  BE -- Prisma --> DB[(PostgreSQL)]
  BE -- "ảnh công khai + file riêng tư" --> ST[(Thư mục storage)]
```

- **Trình duyệt chỉ làm việc với một địa chỉ** (`http://localhost:3000`). Next.js chuyển tiếp (rewrite) mọi request `/api/*` và `/media/*` sang backend, nên cookie đăng nhập dùng chung một domain, không cần cấu hình CORS phức tạp.
- **Frontend không truy cập CSDL.** Trang được render phía server bằng cách gọi API backend (`src/lib/api.ts`), chuyển tiếp cookie của người dùng để backend xác thực.
- **Thao tác quản trị** (lưu sản phẩm, đổi trạng thái đơn, nhập kho…) là Server Action mỏng: nhận form, gửi sang `/api/admin/...` (kể cả file upload), rồi hiển thị thông báo kết quả.
- **Backend chia 3 tầng cho mỗi chức năng:**
  - `*.controller.ts` – nhận request, định tuyến, khai báo quyền (`@Auth()`, `@RequirePermission("orders")`).
  - `*.service.ts` – nghiệp vụ, kiểm tra dữ liệu, truy vấn Prisma.
  - `*.module.ts` – đóng gói controller + service, khai báo phụ thuộc.
- **Bảo mật:** phiên đăng nhập là JWT ký bằng `AUTH_SECRET` trong cookie `httpOnly`. Mỗi request, backend đọc lại tài khoản từ CSDL, nên khóa tài khoản hoặc đổi quyền có hiệu lực ngay. Giá vốn và giá trị tồn kho chỉ trả cho người có quyền tài chính hoặc kế toán.

## 2. Yêu cầu môi trường

| Công cụ | Phiên bản | Dùng cho |
|---|---|---|
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows/macOS) hoặc Docker Engine + Compose v2 (Linux) | Compose ≥ 2.20 | Cả hai cách chạy (PostgreSQL luôn chạy trong Docker) |
| [Node.js](https://nodejs.org/) | ≥ 20 LTS (image Docker dùng Node 20; đã chạy thử trực tiếp với Node 26) | Cách 2 – chạy FE/BE trực tiếp |
| npm | ≥ 10 (đi kèm Node.js) | Cách 2 |
| Git (tùy chọn) | bất kỳ | Quản lý mã nguồn |

Kiểm tra nhanh:

```powershell
docker --version
```

```powershell
docker compose version
```

```powershell
node -v
```

> Lần build đầu cần Internet để tải image Docker, thư viện npm và font Be Vietnam Pro (Google Fonts).

## 3. Cách 1 – Chạy toàn bộ bằng Docker (khuyên dùng)

**Bước 1. Giải nén** mã nguồn và mở terminal tại thư mục `3s-color-platform` (thư mục chứa `docker-compose.yml`).

**Bước 2. Tạo file cấu hình** từ mẫu:

```powershell
Copy-Item .env.example .env
```

(macOS/Linux: `cp .env.example .env`)

Mở `.env` và điền tối thiểu:

| Biến | Ý nghĩa |
|---|---|
| `POSTGRES_PASSWORD` | Mật khẩu CSDL (tự đặt) |
| `AUTH_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự (lệnh tạo bên dưới) |
| `SEED_ADMIN_PASSWORD` | Mật khẩu tài khoản quản trị được tạo ở lần chạy đầu |

Tạo `AUTH_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

(Không có Node.js: `openssl rand -base64 48`, hoặc gõ một chuỗi dài bất kỳ.)

**Bước 3. Build và khởi động:**

```powershell
docker compose up -d --build
```

Lần đầu mất vài phút. Khi khởi động, container `api` sẽ:

1. Chờ PostgreSQL sẵn sàng.
2. Chạy `prisma migrate deploy` để tạo bảng.
3. Nạp dữ liệu mẫu **chỉ khi CSDL còn trống**. Lần khởi động sau, dữ liệu được giữ nguyên.
4. Khởi động API. Sau đó container `web` mới khởi động.

**Bước 4. Truy cập:**

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:3000 | Website khách hàng |
| http://localhost:3000/admin | Trang quản trị (đăng nhập bằng tài khoản ở [mục 6](#6-tài-khoản-mẫu)) |
| http://localhost:4000/api/health | Kiểm tra API (`{"status":"ok"}`) |

Theo dõi trạng thái và log:

```powershell
docker compose ps
```

```powershell
docker compose logs -f api
```

Dừng hệ thống (giữ dữ liệu):

```powershell
docker compose down
```

Xóa **toàn bộ dữ liệu** (CSDL + file tải lên) để làm lại từ đầu. Không thể hoàn tác:

```powershell
docker compose down -v
```

Sau khi sửa mã nguồn, build lại:

```powershell
docker compose up -d --build
```

Dữ liệu được lưu trong 2 Docker volume: `db-data` (PostgreSQL) và `api-storage` (ảnh và file tải lên).

## 4. Cách 2 – Chạy FE và BE trên localhost để phát triển

PostgreSQL vẫn chạy trong Docker; backend và frontend chạy bằng Node.js trên máy, có hot reload.

### 4.1. Khởi động PostgreSQL trong Docker

Ở thư mục gốc `3s-color-platform`, tạo `.env` như Bước 2 ở mục 3 (ít nhất `POSTGRES_PASSWORD` và `AUTH_SECRET`), rồi chỉ chạy dịch vụ `db`:

```powershell
docker compose up -d db
```

PostgreSQL sẽ mở ở `localhost:5433`. Đổi bằng biến `DB_PORT` nếu cổng bị trùng.

### 4.2. Backend (API) – cổng 4000

```powershell
cd backend
```

```powershell
Copy-Item .env.example .env
```

Sửa `backend/.env`:

- `DATABASE_URL` dùng đúng user, mật khẩu và cổng của PostgreSQL ở bước 4.1. Ví dụ: `postgresql://threescolor:<POSTGRES_PASSWORD>@localhost:5433/threescolor?schema=public`.
- `AUTH_SECRET` là một chuỗi ngẫu nhiên ≥ 32 ký tự.
- `SEED_ADMIN_PASSWORD` là mật khẩu cho tài khoản quản trị mẫu.

Cài thư viện (tự chạy `prisma generate`):

```powershell
npm install
```

Tạo bảng:

```powershell
npm run db:migrate
```

Nạp dữ liệu mẫu (chỉ nạp khi CSDL trống):

```powershell
npm run db:seed-if-empty
```

Chạy API ở chế độ phát triển (tự khởi động lại khi sửa code):

```powershell
npm run start:dev
```

Kiểm tra: mở http://localhost:4000/api/health.

> `npm run db:seed` **xóa toàn bộ dữ liệu hiện có** rồi nạp lại dữ liệu mẫu. Chỉ dùng trên CSDL thử nghiệm.

### 4.3. Frontend – cổng 3000

Mở terminal thứ hai:

```powershell
cd frontend
```

```powershell
Copy-Item .env.example .env.local
```

`API_INTERNAL_URL=http://localhost:4000` là giá trị mặc định, đúng khi backend chạy ở bước 4.2.

```powershell
npm install
```

```powershell
npm run dev
```

Mở http://localhost:3000.

### 4.4. Chạy bản production trên máy (không Docker)

Backend:

```powershell
cd backend; npm run build; npm start
```

Frontend:

```powershell
cd frontend; npm run build; npm start
```

> Frontend đọc `API_INTERNAL_URL` **lúc build** cho cấu hình chuyển tiếp `/api`. Nếu đổi địa chỉ backend, cần build lại frontend.

## 5. Biến môi trường

### 5.1. `.env` gốc – dùng cho `docker compose`

| Biến | Mặc định | Mô tả |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_DB` | `threescolor` | Tài khoản và tên CSDL |
| `POSTGRES_PASSWORD` | *(bắt buộc)* | Mật khẩu CSDL |
| `AUTH_SECRET` | *(bắt buộc)* | Khóa ký phiên đăng nhập, ≥ 32 ký tự |
| `SEED_ON_EMPTY` | `true` | Tự nạp dữ liệu mẫu khi CSDL trống |
| `SEED_MODE` | *(trống)* | `production` = chỉ tài khoản quản trị + danh mục, sản phẩm, bảng giá, banner (không có đơn, khách, tài khoản demo) |
| `SEED_ADMIN_EMAIL` | `admin@3scolor.local` | Email tài khoản quản trị mẫu |
| `SEED_ADMIN_PASSWORD` | *(trống)* | Mật khẩu quản trị mẫu. Bỏ trống thì không nạp dữ liệu mẫu |
| `SEED_DEMO_PASSWORD` | = mật khẩu admin | Mật khẩu các tài khoản demo khác |
| `WEB_PORT` / `API_PORT` / `DB_PORT` | `3000` / `4000` / `5433` | Cổng mở ra máy host |
| `WEB_ORIGIN` | `http://localhost:3000` | Địa chỉ website (CORS, sitemap) |
| `COOKIE_SECURE` | `false` | Đặt `true` khi chạy sau HTTPS |

### 5.2. `backend/.env` – chạy backend trực tiếp

| Biến | Mô tả |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL |
| `AUTH_SECRET` | Như trên. Backend từ chối khởi động nếu thiếu |
| `PORT` | Cổng API (mặc định 4000) |
| `CORS_ORIGINS` | Các origin được gọi API trực tiếp, cách nhau bằng dấu phẩy |
| `STORAGE_DIR` | Thư mục lưu file (mặc định `./storage`) |
| `COOKIE_SECURE` | `true` khi chạy HTTPS |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` | Dùng khi nạp dữ liệu mẫu |

### 5.3. `frontend/.env.local` – chạy frontend trực tiếp

| Biến | Mô tả |
|---|---|
| `API_INTERNAL_URL` | Địa chỉ backend mà server Next.js gọi tới (local: `http://localhost:4000`, Docker: `http://api:4000`) |
| `SITE_URL` | Địa chỉ công khai của website (sitemap) |

> Các file `.env`, `.env.local` chứa thông tin bí mật và **không có trong gói bàn giao**. Chỉ có các file mẫu `.env.example`.

## 6. Tài khoản mẫu

Được tạo khi nạp dữ liệu mẫu. Mật khẩu **không ghi trong tài liệu**:

- Tài khoản quản trị dùng `SEED_ADMIN_PASSWORD`.
- Các tài khoản còn lại dùng `SEED_DEMO_PASSWORD`, hoặc mật khẩu quản trị nếu bỏ trống.

| Email | Vai trò |
|---|---|
| giá trị `SEED_ADMIN_EMAIL` | Quản trị viên (toàn quyền) |
| `bientap@tddesign.local` | Biên tập nội dung |
| `thietke@tddesign.local` | Thiết kế |
| `sanxuat@tddesign.local` | Sản xuất |
| `kho@tddesign.local` | Thủ kho |
| `khachhang@tddesign.local`, `hoasen@tddesign.local`, `ancoffee@tddesign.local` | Khách hàng |

Hãy đổi mật khẩu ngay khi đưa vào sử dụng thật. Thêm nhân viên mới ở **Quản trị → Tài khoản & phân quyền**.

## 7. Kiểm thử

Smoke test gọi API đang chạy và kiểm tra 31 điểm:

- Trang công khai, báo giá, xử lý lỗi 404.
- Phân quyền: chưa đăng nhập trả 401, khách gọi API quản trị trả 403.
- Luồng khách: đăng ký → đặt đơn → xem đơn.
- 13 API quản trị và cập nhật trạng thái đơn.

```powershell
cd backend; npm run test:smoke
```

Kiểm thử qua proxy của frontend:

```powershell
cd backend; $env:API_URL="http://localhost:3000"; npm run test:smoke
```

> Mỗi lần chạy tạo 1 tài khoản khách `smoke.*@example.com` và 1 đơn hàng thử (tự chuyển sang trạng thái Đã hủy).

Kiểm tra kiểu TypeScript:

```powershell
cd backend; npm run typecheck
```

```powershell
cd frontend; npm run typecheck
```

## 8. Cấu trúc mã nguồn

```
3s-color-platform/
├─ docker-compose.yml        # db + api + web
├─ .env.example              # cấu hình cho docker compose
├─ docs/BAO-CAO-LUONG-NGHIEP-VU.md
├─ backend/                  # NestJS – 3 tầng controller / service / module
│  ├─ Dockerfile, docker-entrypoint.sh
│  ├─ prisma/                # schema.prisma, migrations/, seed.ts
│  ├─ scripts/               # seed-if-empty.js, smoke-test.ts
│  └─ src/
│     ├─ main.ts             # khởi động, prefix /api, phục vụ /media, CORS, header bảo mật
│     ├─ app.module.ts       # gom các module, guard phiên đăng nhập, bộ lọc lỗi chung
│     ├─ prisma/  storage/   # module dùng chung: kết nối CSDL, lưu file
│     ├─ common/
│     │  ├─ auth/            # JWT phiên, @Auth(), @RequirePermission(), SessionGuard
│     │  ├─ http/            # bộ lọc lỗi, đọc form multipart/JSON, rate limit
│     │  └─ domain/          # quy tắc nghiệp vụ: tính giá, phân quyền, định dạng, kho
│     └─ modules/
│        ├─ health, settings, auth, account
│        ├─ catalog          # trang chủ, danh mục, tìm kiếm/lọc, chi tiết sản phẩm
│        ├─ pricing          # báo giá giỏ hàng, mã giảm giá
│        ├─ orders           # đặt hàng, đơn của tôi
│        ├─ files, leads     # upload/tải file, yêu cầu thiết kế, liên hệ
│        └─ admin/           # dashboard, orders, finance, inventory, cashbook, products,
│                            # catalog-setup, customers, requests, content, staff
└─ frontend/                 # Next.js App Router
   ├─ Dockerfile, next.config.ts (rewrite /api, /media → backend)
   ├─ public/                # logo, banner, ảnh danh mục
   └─ src/
      ├─ middleware.ts       # chặn trang cần đăng nhập khi chưa có cookie phiên
      ├─ types/models.ts     # kiểu dữ liệu sinh từ schema (npm run gen:types)
      ├─ lib/                # api.ts (gọi backend), auth.ts, settings.ts, format, pricing…
      ├─ app/
      │  ├─ (shop)/          # trang khách: chủ, danh mục, sản phẩm, báo giá, giỏ, thanh toán, tài khoản
      │  └─ admin/           # trang quản trị + actions.ts / actions-kho.ts (chuyển tiếp sang API)
      └─ components/         # component tái sử dụng
         ├─ layout/          # Header, Footer, FloatingContact, ChatAssistant
         ├─ product/         # ProductCard/ProductGrid, CatalogView, Gallery, PriceCalculator, FileUploader
         ├─ cart/            # giỏ hàng, useQuote, CheckoutForm
         ├─ forms/           # đăng nhập/đăng ký, liên hệ, yêu cầu thiết kế, báo giá
         ├─ home/            # HeroBanners, ProductShowcase
         └─ admin/           # AdminShell, ProductForm, ui (SubmitButton, Flash…)
```

## 9. Danh sách API

Mọi API có tiền tố `/api`. Lỗi trả về dạng `{ "error": "thông báo" }`. Thao tác ghi trả về `{ "message": "...", ... }`.

**Công khai**

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/health` | Kiểm tra API và CSDL |
| GET | `/settings` | Thông tin website (hotline, Zalo, ngân hàng…) |
| GET | `/catalog/home` | Dữ liệu trang chủ |
| GET | `/catalog/categories?type=` · `/catalog/categories/:slug` | Danh mục |
| GET | `/catalog/listing?q&type&danh-muc&kich-thuoc&gia-tu&gia-den&sap-xep&trang` | Tìm kiếm, lọc, phân trang |
| GET | `/catalog/products/:slug` | Chi tiết sản phẩm, bậc chiết khấu, sản phẩm liên quan |
| GET | `/catalog/quote-tool` · `/catalog/sitemap` · `/products` | Dữ liệu công cụ báo giá, sitemap |
| POST | `/cart/quote` · `/price` · `/coupons/validate` | Tính giá (server luôn tính lại) |
| POST | `/design-requests` · `/contact` | Gửi yêu cầu thiết kế, liên hệ |
| POST | `/upload` | Tải file thiết kế của khách (riêng tư) |

**Tài khoản và đơn hàng** (cần đăng nhập)

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/auth/register` · `/auth/login` · `/auth/logout` | Đăng ký, đăng nhập, đăng xuất |
| GET | `/auth/me` | Người dùng hiện tại |
| PATCH | `/account` | Cập nhật hồ sơ, đổi mật khẩu |
| GET / POST | `/orders` · GET `/orders/:code` | Đơn của tôi, đặt hàng |
| GET | `/files/:id` | Tải file (kiểm tra quyền) |

**Quản trị** (`/admin/...`, kiểm tra theo quyền của vai trò)

| Nhóm | Đường dẫn chính |
|---|---|
| Dashboard | `GET /admin/dashboard` |
| Đơn hàng | `GET /admin/orders`, `GET /admin/orders/:id`, `PATCH .../status`, `PATCH .../info`, `POST .../payments`, `POST .../refund`, `POST .../grants`, `POST .../delivery-files`, `DELETE /admin/payments/:id`, `DELETE /admin/grants/:id` |
| Công nợ, thống kê | `GET /admin/debts`, `GET /admin/stats` |
| Kho vật tư | `GET/POST /admin/supplies`, `GET/PATCH /admin/supplies/:id`, `POST .../stock-in`, `.../stock-out`, `.../adjust`, `DELETE /admin/stock-movements/:id` |
| Thu chi | `GET /admin/cashbook?m=YYYY-MM&type=in|out`, `POST /admin/cash-entries`, `DELETE /admin/cash-entries/:id` |
| Sản phẩm | `GET/POST /admin/products`, `GET /admin/products/options`, `GET/PATCH/DELETE /admin/products/:id`, `DELETE /admin/product-images/:id`, `DELETE /admin/product-files/:id` |
| Danh mục, bảng giá, mã giảm giá | `/admin/categories`, `/admin/pricing`, `/admin/materials`, `/admin/tiers`, `/admin/coupons` |
| Khách hàng | `GET /admin/customers`, `PATCH /admin/users/:id/toggle-active` |
| Yêu cầu, liên hệ | `GET /admin/requests?tab=`, `PATCH /admin/requests/:id`, `PATCH /admin/contacts/:id/toggle-read`, `DELETE /admin/contacts/:id` |
| Nội dung website | `GET /admin/content`, `PUT /admin/settings`, `POST/PATCH/DELETE /admin/banners` |
| Nhân sự | `GET/POST /admin/staff`, `PATCH /admin/staff/:id/role` |

API quản trị nhận cả `application/json` và `multipart/form-data` (dùng khi có file, tối đa 50MB mỗi file).

## 10. Lệnh thường dùng & xử lý sự cố

| Việc cần làm | Lệnh |
|---|---|
| Xem log API / web / DB | `docker compose logs -f api` (hoặc `web`, `db`) |
| Vào CSDL bằng psql | `docker compose exec db psql -U threescolor -d threescolor` |
| Sao lưu CSDL | `docker compose exec db pg_dump -U threescolor threescolor > backup.sql` |
| Tạo migration mới sau khi sửa `schema.prisma` | `cd backend; npx prisma migrate dev --name ten_thay_doi` |
| Cập nhật kiểu dữ liệu cho frontend | `cd frontend; npm run gen:types` |
| Xem dữ liệu bằng giao diện | `cd backend; npx prisma studio` |

| Hiện tượng | Cách xử lý |
|---|---|
| `port is already allocated` | Đổi `WEB_PORT` / `API_PORT` / `DB_PORT` trong `.env` rồi chạy lại |
| `Cần đặt POSTGRES_PASSWORD…` | Chưa tạo `.env` hoặc chưa điền biến bắt buộc |
| Container `api` khởi động lại liên tục | Xem `docker compose logs api`. Thường do thiếu `AUTH_SECRET` hoặc `DATABASE_URL` sai |
| Đã đổi `POSTGRES_PASSWORD` nhưng không kết nối được | Mật khẩu chỉ áp dụng khi volume được tạo lần đầu. Đặt lại mật khẩu cũ, hoặc `docker compose down -v` (mất dữ liệu) |
| Website báo lỗi khi tải trang | Kiểm tra http://localhost:4000/api/health. Khi chạy local, kiểm tra `API_INTERNAL_URL` |
| Không có dữ liệu mẫu | `SEED_ADMIN_PASSWORD` đang trống, hoặc CSDL đã có dữ liệu (seed chỉ chạy khi trống) |
| Windows: `prisma generate` báo `EPERM` | Dừng tiến trình backend đang chạy rồi chạy lại `npm install` |
# 3s-color-project
