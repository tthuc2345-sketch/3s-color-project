import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { fail, FormBody } from "../../../common/http/utils";
import { StorageService } from "../../../storage/storage.service";
import { DEFAULT_SETTINGS, SettingsService } from "../../settings/settings.service";

/** Banner trang chủ & cài đặt website (logo, liên hệ, ngân hàng, phí ship, nội dung giới thiệu…) */
@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
  ) {}

  async overview() {
    const [settings, banners] = await Promise.all([this.settings.getAll(), this.prisma.banner.findMany({ orderBy: { sortOrder: "asc" } })]);
    return { settings, banners };
  }

  async saveSettings(f: FormBody) {
    const keys = Object.keys(DEFAULT_SETTINGS).filter((k) => k !== "logoUrl");
    const ops = keys
      .filter((k) => f.has(k))
      .map((k) => this.prisma.setting.upsert({ where: { key: k }, create: { key: k, value: f.str(k) }, update: { value: f.str(k) } }));
    const logo = f.files("logo")[0];
    if (logo) {
      if (!this.storage.allowedImage(logo.originalname)) fail("Logo phải là ảnh PNG/JPG/SVG/WebP");
      const url = await this.storage.savePublicImage(logo, "brand");
      ops.push(this.prisma.setting.upsert({ where: { key: "logoUrl" }, create: { key: "logoUrl", value: url }, update: { value: url } }));
    }
    await this.prisma.$transaction(ops);
    return { message: "Đã lưu cài đặt website" };
  }

  async saveBanner(id: string | null, f: FormBody) {
    const img = f.files("image")[0];
    let image: string | undefined;
    if (img) {
      if (!this.storage.allowedImage(img.originalname)) fail("Ảnh banner không hợp lệ");
      image = await this.storage.savePublicImage(img, "banners");
    }
    const features = f
      .str("features")
      .split(/\r?\n|\|/)
      .map((s) => s.replace(/^[*•\-\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 6);
    const data = {
      badge: f.optStr("badge"),
      title: f.str("title"),
      subtitle: f.optStr("subtitle"),
      features,
      note: f.optStr("note"),
      link: f.optStr("link"),
      cta: f.optStr("cta"),
      sortOrder: f.int("sortOrder"),
      isActive: f.bool("isActive"),
    };
    if (!data.title) fail("Banner cần tiêu đề");
    if (id) await this.prisma.banner.update({ where: { id }, data: { ...data, ...(image ? { image } : {}) } });
    else {
      if (!image) fail("Banner mới cần ảnh");
      await this.prisma.banner.create({ data: { ...data, image: image! } });
    }
    return { message: "Đã lưu banner" };
  }

  async deleteBanner(id: string) {
    await this.prisma.banner.delete({ where: { id } });
    return { message: "Đã xóa banner" };
  }
}
