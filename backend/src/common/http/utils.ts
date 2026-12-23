import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";
import type { Request } from "express";
import type { ZodError, ZodType, ZodTypeDef } from "zod";

/** Lỗi nghiệp vụ trả về 400 { error } */
export const fail = (msg: string, status = HttpStatus.BAD_REQUEST): never => {
  throw new HttpException(msg, status);
};

export function zodMessage(e: ZodError) {
  return e.issues[0]?.message ?? "Dữ liệu không hợp lệ";
}

/** Kiểm tra dữ liệu đầu vào bằng zod, ném 400 kèm thông báo đầu tiên */
export function parse<T>(schema: ZodType<T, ZodTypeDef, unknown>, body: unknown): T {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw new BadRequestException(zodMessage(r.error));
  return r.data;
}

/** Giới hạn tần suất theo IP (bộ nhớ trong; khi chạy nhiều instance nên thay bằng Redis). */
const buckets = new Map<string, { count: number; reset: number }>();
export function rateLimit(req: Request, key: string, limit: number, windowMs: number, message: string) {
  const fwd = req.headers["x-forwarded-for"];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0].trim() || (req.headers["x-real-ip"] as string) || req.ip || "local";
  const k = `${key}:${ip}`;
  const now = Date.now();
  const b = buckets.get(k);
  if (!b || b.reset < now) {
    buckets.set(k, { count: 1, reset: now + windowMs });
    return;
  }
  b.count++;
  if (b.count > limit) throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
}

export type UploadedFiles = Express.Multer.File[];

/**
 * Đọc dữ liệu form (multipart/form-data hoặc JSON) theo kiểu FormData:
 * dùng cho các thao tác quản trị gửi từ form trên trang quản trị.
 */
export class FormBody {
  constructor(
    private readonly body: Record<string, unknown> = {},
    private readonly uploads: UploadedFiles = [],
  ) {}

  raw(k: string): unknown {
    const v = this.body[k];
    return Array.isArray(v) ? v[0] : v;
  }
  has(k: string) {
    return k in this.body;
  }
  str(k: string) {
    const v = this.raw(k);
    return v == null ? "" : String(v).trim();
  }
  optStr(k: string) {
    return this.str(k) || null;
  }
  int(k: string, def = 0) {
    const n = Number(this.str(k));
    return Number.isFinite(n) ? Math.round(n) : def;
  }
  optInt(k: string) {
    return this.str(k) === "" ? null : this.int(k);
  }
  bool(k: string) {
    const v = this.raw(k);
    return v === "on" || v === "true" || v === true || v === "1";
  }
  /** Tiền dạng "1.200.000" hoặc "1200000" */
  money(k: string) {
    const n = Number(this.str(k).replace(/[.\s]/g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n) : NaN;
  }
  all(k: string): string[] {
    const v = this.body[k];
    if (v == null) return [];
    return (Array.isArray(v) ? v : [v]).map(String).filter((s) => s !== "");
  }
  files(k: string) {
    return this.uploads.filter((f) => f.fieldname === k && f.size > 0);
  }
}
