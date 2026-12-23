/**
 * Kiểm thử nhanh (smoke test) toàn bộ API đang chạy.
 *   npm run test:smoke                       → gọi http://localhost:4000
 *   API_URL=http://localhost:3000 npm run test:smoke   → gọi qua proxy của frontend
 * Lưu ý: tạo 1 tài khoản khách + 1 đơn hàng thử (mã đơn được in ra) trong CSDL đang dùng.
 */
import "dotenv/config";

const BASE = (process.env.API_URL || `http://localhost:${process.env.PORT || 4000}`).replace(/\/$/, "");
let passed = 0;
let failed = 0;

async function call(method: string, path: string, body?: unknown, cookie?: string) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {}
  const setCookie = res.headers.get("set-cookie");
  return { status: res.status, data, cookie: setCookie ? setCookie.split(";")[0] : undefined };
}

async function check(name: string, fn: () => Promise<boolean | string>) {
  try {
    const r = await fn();
    if (r === true) {
      passed++;
      console.log(`  ✔ ${name}`);
    } else {
      failed++;
      console.log(`  ✘ ${name}${typeof r === "string" ? ` – ${r}` : ""}`);
    }
  } catch (e) {
    failed++;
    console.log(`  ✘ ${name} – ${(e as Error).message}`);
  }
}

(async () => {
  console.log(`Smoke test API: ${BASE}\n`);

  console.log("Công khai");
  await check("GET /health", async () => (await call("GET", "/health")).data?.status === "ok");
  await check("GET /settings có hotline", async () => !!(await call("GET", "/settings")).data?.hotline);
  let product: any;
  await check("GET /catalog/home có banner & sản phẩm", async () => {
    const d = (await call("GET", "/catalog/home")).data;
    return d?.banners?.length > 0 && d?.tabs?.some((t: any) => t.items.length > 0);
  });
  await check("GET /catalog/listing lọc theo loại PRINT", async () => {
    const d = (await call("GET", "/catalog/listing?type=PRINT&sap-xep=gia-tang")).data;
    return d?.items?.length > 0 && d.items.every((p: any) => p.category.type === "PRINT");
  });
  await check("GET /catalog/quote-tool", async () => {
    const d = (await call("GET", "/catalog/quote-tool")).data;
    product = d?.products?.find((p: any) => p.pricingMode !== "FIXED") ?? d?.products?.[0];
    return !!product;
  });
  await check("GET /catalog/products/:slug", async () => (await call("GET", `/catalog/products/${product.slug}`)).data?.product?.id === product.id);
  await check("GET /catalog/products/khong-ton-tai → 404", async () => (await call("GET", "/catalog/products/khong-ton-tai-xyz")).status === 404);

  const item = { productId: product.id, quantity: 100, materialId: product.materials?.[0]?.id ?? null, width: product.defaultWidth, height: product.defaultHeight };
  await check("POST /cart/quote tính giá > 0", async () => {
    const d = (await call("POST", "/cart/quote", { items: [item] })).data;
    return d?.total > 0 || `total=${d?.total}`;
  });

  console.log("\nPhân quyền");
  await check("GET /admin/dashboard chưa đăng nhập → 401", async () => (await call("GET", "/admin/dashboard")).status === 401);
  await check("GET /orders chưa đăng nhập → 401", async () => (await call("GET", "/orders")).status === 401);
  await check("Đăng nhập sai mật khẩu → 401", async () => (await call("POST", "/auth/login", { email: "khong-co@example.com", password: "sai-mat-khau" })).status === 401);

  console.log("\nKhách hàng");
  const email = `smoke.${Date.now()}@example.com`;
  const password = `Smoke${Math.random().toString(36).slice(2, 10)}A1`;
  let customer = "";
  await check("POST /auth/register", async () => {
    const r = await call("POST", "/auth/register", { name: "Khách Smoke Test", email, password, phone: "0900000000" });
    customer = r.cookie ?? "";
    return (r.status < 300 && !!customer) || `status=${r.status} ${JSON.stringify(r.data)}`;
  });
  await check("GET /auth/me trả đúng khách", async () => (await call("GET", "/auth/me", undefined, customer)).data?.user?.email === email);
  await check("Khách gọi /admin/orders → 403", async () => (await call("GET", "/admin/orders", undefined, customer)).status === 403);
  let code = "";
  await check("POST /orders tạo đơn", async () => {
    const r = await call("POST", "/orders", { items: [item], customerName: "Khách Smoke Test", phone: "0900000000", email, address: "1 Đường Thử, Q.1", paymentMethod: "COD" }, customer);
    code = r.data?.code ?? "";
    return !!code || `status=${r.status} ${JSON.stringify(r.data)}`;
  });
  await check("GET /orders/:code của chính khách", async () => (await call("GET", `/orders/${code}`, undefined, customer)).data?.order?.code === code);

  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPw = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPw) {
    console.log("\nQuản trị");
    let admin = "";
    await check("Đăng nhập quản trị", async () => {
      const r = await call("POST", "/auth/login", { email: adminEmail, password: adminPw });
      admin = r.cookie ?? "";
      return !!admin || `status=${r.status}`;
    });
    for (const p of ["/admin/dashboard", "/admin/orders", "/admin/products", "/admin/categories", "/admin/pricing", "/admin/coupons", "/admin/customers", "/admin/debts", "/admin/supplies", "/admin/cashbook", "/admin/requests", "/admin/content", "/admin/staff"]) {
      await check(`GET ${p}`, async () => {
        const r = await call("GET", p, undefined, admin);
        return r.status === 200 || `status=${r.status}`;
      });
    }
    await check("Quản trị thấy đơn vừa tạo & cập nhật trạng thái (hủy đơn thử)", async () => {
      const list = (await call("GET", `/admin/orders?q=${code}`, undefined, admin)).data;
      const id = list?.orders?.[0]?.id;
      if (!id) return "không thấy đơn";
      const r = await call("PATCH", `/admin/orders/${id}/status`, { status: "CANCELLED", note: "Đơn smoke test – tự hủy" }, admin);
      return r.status === 200 || `status=${r.status}`;
    });
  } else {
    console.log("\n(Bỏ qua phần quản trị: chưa đặt SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD trong .env)");
  }

  console.log(`\nKết quả: ${passed} đạt, ${failed} lỗi${code ? ` · đơn thử: ${code}` : ""}`);
  process.exit(failed ? 1 : 0);
})();
