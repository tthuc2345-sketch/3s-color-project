"use server";
/**
 * Server Actions của trang quản trị: nhận dữ liệu form và chuyển tiếp sang backend NestJS (/api/admin/...).
 * Toàn bộ nghiệp vụ, kiểm tra dữ liệu và phân quyền nằm ở backend.
 */
import { runAction } from "./run-action";

const id = (f: FormData, k = "id") => encodeURIComponent(String(f.get(k) ?? "").trim());
const has = (f: FormData, k = "id") => String(f.get(k) ?? "").trim() !== "";

// ---------- Sản phẩm ----------
export async function saveProduct(f: FormData) {
  const editing = has(f);
  const formPath = editing ? `/admin/san-pham/${id(f)}` : "/admin/san-pham/moi";
  await runAction(editing ? "PATCH" : "POST", editing ? `/admin/products/${id(f)}` : "/admin/products", f, (d) => `/admin/san-pham/${d.id}`, formPath);
}

export async function deleteProduct(f: FormData) {
  await runAction("DELETE", `/admin/products/${id(f)}`, undefined, "/admin/san-pham");
}

export async function deleteProductImage(f: FormData) {
  await runAction("DELETE", `/admin/product-images/${id(f)}`, undefined, (d) => `/admin/san-pham/${d.productId}`, "/admin/san-pham");
}

export async function deleteSourceFile(f: FormData) {
  await runAction("DELETE", `/admin/product-files/${id(f)}`, undefined, (d) => `/admin/san-pham/${d.productId}`, "/admin/san-pham");
}

// ---------- Danh mục ----------
export async function saveCategory(f: FormData) {
  await runAction(has(f) ? "PATCH" : "POST", has(f) ? `/admin/categories/${id(f)}` : "/admin/categories", f, "/admin/danh-muc");
}

export async function deleteCategory(f: FormData) {
  await runAction("DELETE", `/admin/categories/${id(f)}`, undefined, "/admin/danh-muc");
}

// ---------- Chất liệu & bảng giá ----------
export async function saveMaterial(f: FormData) {
  await runAction(has(f) ? "PATCH" : "POST", has(f) ? `/admin/materials/${id(f)}` : "/admin/materials", f, "/admin/bang-gia");
}

export async function deleteMaterial(f: FormData) {
  await runAction("DELETE", `/admin/materials/${id(f)}`, undefined, "/admin/bang-gia");
}

export async function saveTier(f: FormData) {
  await runAction(has(f) ? "PATCH" : "POST", has(f) ? `/admin/tiers/${id(f)}` : "/admin/tiers", f, "/admin/bang-gia");
}

export async function deleteTier(f: FormData) {
  await runAction("DELETE", `/admin/tiers/${id(f)}`, undefined, "/admin/bang-gia");
}

// ---------- Mã giảm giá ----------
export async function saveCoupon(f: FormData) {
  await runAction(has(f) ? "PATCH" : "POST", has(f) ? `/admin/coupons/${id(f)}` : "/admin/coupons", f, "/admin/ma-giam-gia");
}

export async function deleteCoupon(f: FormData) {
  await runAction("DELETE", `/admin/coupons/${id(f)}`, undefined, "/admin/ma-giam-gia");
}

// ---------- Đơn hàng ----------
const orderPath = (f: FormData) => `/admin/don-hang/${id(f)}`;

export async function updateOrderStatus(f: FormData) {
  await runAction("PATCH", `/admin/orders/${id(f)}/status`, f, orderPath(f));
}

export async function updateOrderInfo(f: FormData) {
  await runAction("PATCH", `/admin/orders/${id(f)}/info`, f, orderPath(f));
}

export async function recordPayment(f: FormData) {
  await runAction("POST", `/admin/orders/${id(f)}/payments`, f, orderPath(f));
}

export async function deletePayment(f: FormData) {
  await runAction("DELETE", `/admin/payments/${id(f, "paymentId")}`, undefined, (d) => `/admin/don-hang/${d.orderId}`, "/admin/don-hang");
}

export async function refundOrder(f: FormData) {
  await runAction("POST", `/admin/orders/${id(f)}/refund`, f, orderPath(f));
}

export async function grantFiles(f: FormData) {
  await runAction("POST", `/admin/orders/${id(f)}/grants`, undefined, orderPath(f));
}

export async function uploadDeliveryFile(f: FormData) {
  await runAction("POST", `/admin/orders/${id(f)}/delivery-files`, f, orderPath(f));
}

export async function revokeGrant(f: FormData) {
  const fallback = has(f, "orderId") ? `/admin/don-hang/${id(f, "orderId")}` : "/admin/don-hang";
  await runAction("DELETE", `/admin/grants/${id(f)}`, undefined, (d) => (has(f, "orderId") ? fallback : `/admin/don-hang/${d.orderId}`), fallback);
}

// ---------- Khách hàng ----------
export async function toggleUserActive(f: FormData) {
  const backTo = String(f.get("back") ?? "").startsWith("/admin") ? String(f.get("back")) : "/admin/khach-hang";
  await runAction("PATCH", `/admin/users/${id(f)}/toggle-active`, undefined, backTo);
}

// ---------- Yêu cầu & liên hệ ----------
export async function updateRequest(f: FormData) {
  await runAction("PATCH", `/admin/requests/${id(f)}`, f, "/admin/yeu-cau");
}

export async function toggleContactRead(f: FormData) {
  await runAction("PATCH", `/admin/contacts/${id(f)}/toggle-read`, undefined, "/admin/yeu-cau?tab=lien-he");
}

export async function deleteContact(f: FormData) {
  await runAction("DELETE", `/admin/contacts/${id(f)}`, undefined, "/admin/yeu-cau?tab=lien-he");
}

// ---------- Giao diện & nội dung ----------
export async function saveSettings(f: FormData) {
  await runAction("PUT", "/admin/settings", f, "/admin/giao-dien");
}

export async function saveBanner(f: FormData) {
  await runAction(has(f) ? "PATCH" : "POST", has(f) ? `/admin/banners/${id(f)}` : "/admin/banners", f, "/admin/giao-dien");
}

export async function deleteBanner(f: FormData) {
  await runAction("DELETE", `/admin/banners/${id(f)}`, undefined, "/admin/giao-dien");
}

// ---------- Phân quyền ----------
export async function setUserRole(f: FormData) {
  await runAction("PATCH", `/admin/staff/${id(f)}/role`, f, "/admin/tai-khoan");
}

export async function createStaff(f: FormData) {
  await runAction("POST", "/admin/staff", f, "/admin/tai-khoan");
}
