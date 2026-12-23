"use server";
/** Server Actions kho vật tư & sổ thu chi – chuyển tiếp sang backend NestJS */
import { runAction, safeBack } from "./run-action";

const id = (f: FormData, k = "id") => encodeURIComponent(String(f.get(k) ?? "").trim());
const has = (f: FormData, k = "id") => String(f.get(k) ?? "").trim() !== "";

// ---------- Vật tư ----------
export async function saveSupply(f: FormData) {
  if (has(f)) await runAction("PATCH", `/admin/supplies/${id(f)}`, f, `/admin/kho/${id(f)}`);
  await runAction("POST", "/admin/supplies", f, (d) => `/admin/kho/${d.id}`, "/admin/kho");
}

export async function stockIn(f: FormData) {
  await runAction("POST", `/admin/supplies/${id(f)}/stock-in`, f, `/admin/kho/${id(f)}`);
}

export async function stockOut(f: FormData) {
  await runAction("POST", `/admin/supplies/${id(f)}/stock-out`, f, safeBack(f) ?? `/admin/kho/${id(f)}`);
}

export async function stockAdjust(f: FormData) {
  await runAction("POST", `/admin/supplies/${id(f)}/adjust`, f, `/admin/kho/${id(f)}`);
}

export async function undoLastMovement(f: FormData) {
  const fallback = safeBack(f) ?? "/admin/kho";
  await runAction("DELETE", `/admin/stock-movements/${id(f, "movementId")}`, undefined, (d) => `/admin/kho/${d.supplyId}`, fallback);
}

// ---------- Sổ thu chi ----------
export async function saveCashEntry(f: FormData) {
  await runAction("POST", "/admin/cash-entries", f, safeBack(f) ?? "/admin/thu-chi");
}

export async function deleteCashEntry(f: FormData) {
  await runAction("DELETE", `/admin/cash-entries/${id(f)}`, undefined, safeBack(f) ?? "/admin/thu-chi");
}
