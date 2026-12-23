import { applyDecorators, createParamDecorator, ExecutionContext, UseInterceptors } from "@nestjs/common";
import { AnyFilesInterceptor } from "@nestjs/platform-express";
import { MAX_UPLOAD_BYTES } from "../../storage/storage.service";
import { FormBody } from "./utils";

/** Nhận form quản trị dạng multipart/form-data (có thể kèm file) hoặc JSON */
export const AcceptForm = () => applyDecorators(UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: MAX_UPLOAD_BYTES, files: 20 } })));

/** Dữ liệu form đã gói thành FormBody (đọc chuỗi, số, checkbox, file…) */
export const Form = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest();
  return new FormBody(req.body ?? {}, Array.isArray(req.files) ? req.files : []);
});
