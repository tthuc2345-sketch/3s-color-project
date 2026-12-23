import { HttpStatus, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { AuthUser } from "../../common/auth/decorators";
import { can } from "../../common/domain/permissions";
import { fail } from "../../common/http/utils";
import { MAX_UPLOAD_BYTES, originalName, StorageService } from "../../storage/storage.service";

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Khách tải file thiết kế lên kho riêng tư */
  async upload(file: Express.Multer.File | undefined, user: AuthUser | null) {
    if (!file || file.size === 0) return fail("Không có file");
    if (file.size > MAX_UPLOAD_BYTES) return fail("File tối đa 50MB", HttpStatus.PAYLOAD_TOO_LARGE);
    const name = originalName(file);
    if (!this.storage.allowedPrivate(name)) return fail("Định dạng file không được hỗ trợ");
    const key = await this.storage.savePrivate(file);
    const asset = await this.prisma.fileAsset.create({
      data: { kind: "CUSTOMER_UPLOAD", storageKey: key, originalName: name, mimeType: file.mimetype || "application/octet-stream", size: file.size, uploadedById: user?.id },
    });
    return { id: asset.id, name: asset.originalName };
  }

  /**
   * Tải file riêng tư. Được phép khi: nhân viên có quyền liên quan,
   * chủ sở hữu file (người upload), hoặc đã được cấp quyền (DownloadGrant).
   */
  async download(id: string, user: AuthUser) {
    const file = await this.prisma.fileAsset.findUnique({ where: { id } });
    if (!file) return fail("Không tìm thấy file", HttpStatus.NOT_FOUND);
    const staffOk =
      (file.kind === "TEMPLATE_SOURCE" && can(user.role, "products")) ||
      (file.kind !== "TEMPLATE_SOURCE" && (can(user.role, "orders") || can(user.role, "requests")));
    const ownerOk = file.uploadedById === user.id && file.kind === "CUSTOMER_UPLOAD";
    const grantOk = !staffOk && !ownerOk ? !!(await this.prisma.downloadGrant.findUnique({ where: { userId_fileId: { userId: user.id, fileId: id } } })) : false;
    if (!staffOk && !ownerOk && !grantOk) return fail("Bạn chưa được cấp quyền tải file này", HttpStatus.FORBIDDEN);
    const data = await this.storage.readPrivate(file.storageKey).catch(() => null);
    if (!data) return fail("File không còn tồn tại", HttpStatus.NOT_FOUND);
    return { data, name: file.originalName };
  }
}
