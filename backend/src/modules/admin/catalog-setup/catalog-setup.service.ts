import { Injectable } from "@nestjs/common";
import { Prisma, type CategoryType, type CouponType } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { slugify } from "../../../common/domain/format";
import { fail, FormBody } from "../../../common/http/utils";
import { StorageService } from "../../../storage/storage.service";

const TYPES: CategoryType[] = ["DESIGN", "PRINT", "TEMPLATE"];

const dup = (e: unknown, msg: string) => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") fail(msg);
  throw e;
};

/** Thiết lập danh mục, chất liệu, bậc chiết khấu số lượng, mã giảm giá */
@Injectable()
export class CatalogSetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ---------- Danh mục ----------
  categories() {
    return this.prisma.category.findMany({ orderBy: [{ type: "asc" }, { sortOrder: "asc" }], include: { _count: { select: { products: true } } } });
  }

  async saveCategory(id: string | null, f: FormBody) {
    const name = f.str("name");
    if (name.length < 2) fail("Tên danh mục quá ngắn");
    const type = f.str("type") as CategoryType;
    const data = {
      name,
      slug: slugify(f.str("slug") || name),
      type: TYPES.includes(type) ? type : "DESIGN",
      description: f.optStr("description"),
      sortOrder: f.int("sortOrder"),
      isActive: f.bool("isActive"),
    };
    const img = f.files("image")[0];
    const image = img && this.storage.allowedImage(img.originalname) ? await this.storage.savePublicImage(img, "categories") : undefined;
    try {
      if (id) await this.prisma.category.update({ where: { id }, data: { ...data, ...(image ? { image } : {}) } });
      else await this.prisma.category.create({ data: { ...data, image } });
    } catch (e) {
      dup(e, "Slug đã tồn tại");
    }
    return { message: "Đã lưu danh mục" };
  }

  async deleteCategory(id: string) {
    if (await this.prisma.product.count({ where: { categoryId: id } })) fail("Danh mục còn sản phẩm, hãy chuyển sản phẩm trước khi xóa");
    await this.prisma.category.delete({ where: { id } });
    return { message: "Đã xóa danh mục" };
  }

  // ---------- Chất liệu & bậc chiết khấu ----------
  async pricing() {
    const [materials, tiers] = await Promise.all([
      this.prisma.material.findMany({ orderBy: { sortOrder: "asc" } }),
      this.prisma.quantityTier.findMany({ orderBy: { minQty: "asc" } }),
    ]);
    return { materials, tiers };
  }

  async saveMaterial(id: string | null, f: FormBody) {
    const data = {
      name: f.str("name"),
      description: f.optStr("description"),
      pricePerM2: Math.max(0, f.int("pricePerM2")),
      pricePerUnit: Math.max(0, f.int("pricePerUnit")),
      minPrice: Math.max(0, f.int("minPrice")),
      sortOrder: f.int("sortOrder"),
      isActive: f.bool("isActive"),
    };
    if (data.name.length < 2) fail("Tên chất liệu quá ngắn");
    if (id) await this.prisma.material.update({ where: { id }, data });
    else await this.prisma.material.create({ data });
    return { message: "Đã lưu chất liệu" };
  }

  async deleteMaterial(id: string) {
    await this.prisma.material.delete({ where: { id } });
    return { message: "Đã xóa chất liệu" };
  }

  async saveTier(id: string | null, f: FormBody) {
    const data = { minQty: Math.max(1, f.int("minQty")), discountPercent: Math.min(90, Math.max(0, f.int("discountPercent"))) };
    try {
      if (id) await this.prisma.quantityTier.update({ where: { id }, data });
      else await this.prisma.quantityTier.create({ data });
    } catch (e) {
      dup(e, "Mốc số lượng đã tồn tại");
    }
    return { message: "Đã lưu bậc chiết khấu" };
  }

  async deleteTier(id: string) {
    await this.prisma.quantityTier.delete({ where: { id } });
    return { message: "Đã xóa bậc chiết khấu" };
  }

  // ---------- Mã giảm giá ----------
  coupons() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
  }

  async saveCoupon(id: string | null, f: FormBody) {
    const code = f.str("code").toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (code.length < 3) fail("Mã tối thiểu 3 ký tự (A-Z, 0-9)");
    const type: CouponType = f.str("type") === "FIXED" ? "FIXED" : "PERCENT";
    const value = Math.max(0, f.int("value"));
    if (type === "PERCENT" && value > 100) fail("Phần trăm tối đa 100");
    const date = (k: string) => (f.str(k) ? new Date(f.str(k)) : null);
    const data = {
      code,
      type,
      value,
      minOrder: Math.max(0, f.int("minOrder")),
      maxUses: f.optInt("maxUses"),
      startsAt: date("startsAt"),
      endsAt: date("endsAt"),
      isActive: f.bool("isActive"),
    };
    try {
      if (id) await this.prisma.coupon.update({ where: { id }, data });
      else await this.prisma.coupon.create({ data });
    } catch (e) {
      dup(e, "Mã đã tồn tại");
    }
    return { message: "Đã lưu mã giảm giá" };
  }

  async deleteCoupon(id: string) {
    await this.prisma.coupon.delete({ where: { id } });
    return { message: "Đã xóa mã giảm giá" };
  }
}
