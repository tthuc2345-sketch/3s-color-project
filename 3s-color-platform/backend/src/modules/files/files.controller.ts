import { Controller, Get, Param, Post, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Request, Response } from "express";
import { Auth, CurrentUser, type AuthUser } from "../../common/auth/decorators";
import { rateLimit } from "../../common/http/utils";
import { MAX_UPLOAD_BYTES } from "../../storage/storage.service";
import { FilesService } from "./files.service";

@Controller()
export class FilesController {
  constructor(private readonly files: FilesService) {}

  /** POST /api/upload – multipart, trường "file" (≤ 50MB) */
  @Post("upload")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  upload(@Req() req: Request, @UploadedFile() file: Express.Multer.File | undefined, @CurrentUser() user: AuthUser | null) {
    rateLimit(req, "upload", 30, 60 * 60 * 1000, "Bạn đã tải lên quá nhiều file, thử lại sau");
    return this.files.upload(file, user);
  }

  /** GET /api/files/:id – tải file riêng tư có kiểm tra quyền */
  @Get("files/:id")
  @Auth()
  async download(@Param("id") id: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const { data, name } = await this.files.download(id, user);
    res.set({
      "Content-Type": "application/octet-stream",
      "Content-Length": String(data.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(data);
  }
}
