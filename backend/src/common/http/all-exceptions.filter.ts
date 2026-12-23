import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Response } from "express";

/** Chuẩn hóa mọi lỗi về dạng { error: "thông báo tiếng Việt" } để frontend hiển thị trực tiếp. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("API");

  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (e instanceof HttpException) {
      const status = e.getStatus();
      const body = e.getResponse();
      let msg = typeof body === "string" ? body : ((body as { message?: string | string[] }).message ?? e.message);
      if (Array.isArray(msg)) msg = msg[0];
      if (status === 413) msg = "File tối đa 50MB";
      if (status === 404 && /^Cannot (GET|POST|PATCH|PUT|DELETE)/.test(String(msg))) msg = "Không tìm thấy";
      return res.status(status).json({ error: msg });
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002") return res.status(409).json({ error: "Dữ liệu đã tồn tại (trùng mã hoặc đường dẫn)" });
      if (e.code === "P2025") return res.status(404).json({ error: "Không tìm thấy dữ liệu" });
      if (e.code === "P2003") return res.status(409).json({ error: "Dữ liệu đang được sử dụng, không thể xóa" });
    }
    this.logger.error(e instanceof Error ? e.stack : String(e));
    return res.status(500).json({ error: "Lỗi máy chủ, vui lòng thử lại" });
  }
}
