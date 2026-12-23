import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

/**
 * Lớp gọi backend NestJS từ phía server của Next.js (Server Components, Server Actions).
 * - Chuyển tiếp cookie phiên của người dùng để backend xác thực & phân quyền.
 * - Chuyển chuỗi ngày ISO trong JSON thành đối tượng Date.
 * Trình duyệt gọi /api/... cùng domain; next.config.ts chuyển tiếp (rewrite) sang backend.
 */
export const API_URL = (process.env.API_INTERNAL_URL || "http://localhost:4000").replace(/\/$/, "");

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const reviveDates = (_k: string, v: unknown) => (typeof v === "string" && ISO_DATE.test(v) ? new Date(v) : v);

async function forwardHeaders(): Promise<Record<string, string>> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const out: Record<string, string> = { cookie: jar.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  const ip = h.get("x-forwarded-for") ?? h.get("x-real-ip");
  if (ip) out["x-forwarded-for"] = ip;
  return out;
}

async function request(path: string, init: RequestInit = {}) {
  return fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: { ...(await forwardHeaders()), ...(init.headers as Record<string, string> | undefined) },
    cache: "no-store",
  });
}

const parse = async <T>(res: Response) => JSON.parse(await res.text(), reviveDates) as T;

/**
 * GET dữ liệu cho trang. Lỗi được xử lý theo chuẩn trang web:
 * 401 → trang đăng nhập, 403 → báo không có quyền (khu quản trị), 404 → trang không tìm thấy.
 */
export async function apiGet<T>(path: string, opts: { loginNext?: string } = {}): Promise<T> {
  const res = await request(path);
  if (res.status === 404) notFound();
  if (res.status === 401) redirect(`/dang-nhap?next=${encodeURIComponent(opts.loginNext ?? "/")}`);
  if (res.status === 403) redirect("/admin?denied=1");
  if (!res.ok) throw new Error(`API ${path} lỗi ${res.status}`);
  return parse<T>(res);
}

/** GET không chuyển hướng: trả về null nếu lỗi (dùng cho phần không bắt buộc, vd. thông tin người dùng) */
export async function apiTry<T>(path: string): Promise<T | null> {
  try {
    const res = await request(path);
    return res.ok ? await parse<T>(res) : null;
  } catch {
    return null;
  }
}

export type ApiResult<T = Record<string, unknown>> = { ok: true; data: T & { message?: string } } | { ok: false; error: string };

/**
 * Gửi thao tác (POST/PATCH/PUT/DELETE) kèm dữ liệu form – dùng trong Server Actions của trang quản trị.
 * FormData được gửi nguyên dạng multipart (kể cả file upload).
 */
export async function apiSend<T = Record<string, unknown>>(method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, form?: FormData): Promise<ApiResult<T>> {
  let body: FormData | undefined;
  if (form) {
    body = new FormData();
    for (const [k, v] of form.entries()) {
      if (k.startsWith("$ACTION")) continue; // trường nội bộ của Next.js
      if (typeof v === "string") body.append(k, v);
      else if (v.size > 0) body.append(k, v, v.name);
    }
  }
  try {
    const res = await request(path, { method, body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? `Có lỗi xảy ra (${res.status})` };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ API, vui lòng thử lại" };
  }
}
