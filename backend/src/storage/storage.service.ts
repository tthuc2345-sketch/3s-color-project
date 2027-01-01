import { Injectable } from "@nestjs/common";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50MB

const PRIVATE_EXT = [".pdf", ".ai", ".psd", ".cdr", ".eps", ".svg", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".zip", ".rar"];
const IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"];

export const STORAGE_ROOT = process.env.STORAGE_DIR ? path.resolve(process.env.STORAGE_DIR) : path.join(process.cwd(), "storage");
export const MEDIA_DIR = path.join(STORAGE_ROOT, "media");
const PRIVATE_DIR = path.join(STORAGE_ROOT, "private");

/** Tên file gốc: multer đọc tên theo latin1, chuyển lại UTF-8 để giữ tiếng Việt */
export function originalName(file: Express.Multer.File) {
  const name = file.originalname;
  const utf8 = Buffer.from(name, "latin1").toString("utf8");
  return (/[\u00c0-\u00ff]/.test(name) && !utf8.includes("\ufffd") ? utf8 : name).slice(0, 200);
}

/**
 * Lưu trữ file trên ổ đĩa (thư mục STORAGE_DIR, mặc định ./storage):
 * - private/: file khách hàng & file nguồn mẫu – chỉ tải qua GET /api/files/:id có kiểm tra quyền.
 * - media/: ảnh sản phẩm, banner, logo – phục vụ công khai qua /media/...
 * Có thể thay bằng S3/R2 bằng cách viết lại service này.
 */
@Injectable()
export class StorageService {
  allowedPrivate(name: string) {
    return PRIVATE_EXT.includes(path.extname(name).toLowerCase());
  }

  allowedImage(name: string) {
    return IMAGE_EXT.includes(path.extname(name).toLowerCase());
  }

  async savePrivate(file: Express.Multer.File) {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, "");
    const key = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}${ext}`;
    const full = path.join(PRIVATE_DIR, key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, file.buffer);
    return key;
  }

  async readPrivate(key: string) {
    const full = path.resolve(PRIVATE_DIR, key);
    if (!full.startsWith(path.resolve(PRIVATE_DIR))) throw new Error("Đường dẫn không hợp lệ");
    return fs.readFile(full);
  }

  async deletePrivate(key: string) {
    const full = path.resolve(PRIVATE_DIR, key);
    if (!full.startsWith(path.resolve(PRIVATE_DIR))) return;
    await fs.rm(full, { force: true });
  }

  async savePublicImage(file: Express.Multer.File, folder = "images") {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, "");
    const name = `${crypto.randomUUID()}${ext}`;
    const dir = path.join(MEDIA_DIR, folder);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), file.buffer);
    return `/media/${folder}/${name}`;
  }
}
