import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { apiSend } from "@/lib/api";

type Method = "POST" | "PATCH" | "PUT" | "DELETE";
type Data = Record<string, unknown> & { message?: string };

/** Quay lại trang kèm thông báo (?msg=… hoặc ?err=…) – component Flash hiển thị */
export function back(path: string, msg: string, err = false): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${err ? "err" : "msg"}=${encodeURIComponent(msg)}`);
}

/** Chỉ cho quay về trang trong khu quản trị */
export function safeBack(f: FormData) {
  const v = String(f.get("back") ?? "").trim();
  return /^\/admin(\/[\w\-/?=&%.]*)?$/.test(v) ? v : null;
}

/**
 * Gửi thao tác quản trị sang backend NestJS rồi quay lại trang với thông báo kết quả.
 * @param okPath trang quay về khi thành công (có thể tính từ dữ liệu API trả về)
 * @param errPath trang quay về khi lỗi (mặc định = okPath nếu là chuỗi)
 */
export async function runAction(method: Method, apiPath: string, f: FormData | undefined, okPath: string | ((d: Data) => string), errPath?: string): Promise<never> {
  const r = await apiSend<Data>(method, apiPath, f);
  if (!r.ok) back(errPath ?? (typeof okPath === "string" ? okPath : "/admin"), r.error, true);
  revalidatePath("/", "layout");
  back(typeof okPath === "function" ? okPath(r.data) : okPath, r.data.message ?? "Đã lưu");
}
