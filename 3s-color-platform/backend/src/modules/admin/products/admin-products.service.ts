import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type PricingMode } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { slugify } from "../../../common/domain/format";
import { fail, FormBody } from "../../../common/http/utils";
import { MAX_UPLOAD_BYTES, originalName, StorageService } from "../../../storage/storage.service";

const MODES: PricingMode[] = ["FIXED", "AREA", "UNIT"];

/** Quản lý sản phẩm & dịch vụ: thông tin, ảnh công khai, file nguồn mẫu (riêng tư) */
@Injectable()
export class AdminProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(q?: string, cat?: string) {
    const where: Prisma.ProductWhereInput = {
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] } : {}),
      ...(cat ? { categoryId: cat } : {}),
    };
    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        include: { category: true, images: { take: 1, orderBy: { sortOrder: "asc" } }, _count: { select: { sourceFiles: true } } },
      }),
      this.prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
    ]);
    return { products, categories };
  }

  /** Dữ liệu cho form thêm/sửa: danh mục + chất liệu */
  async formOptions() {
    const [categories, materials] = await Promise.all([
      this.prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
      this.prisma.material.findMany({ orderBy: { sortOrder: "asc" } }),
    ]);
    return { categories, materials };
  }

  async detail(id: string) {
    const [product, options] = await Promise.all([
      this.prisma.product.findUnique({
        where: { id },
        include: {
          materials: true,
          images: { orderBy: { sortOrder: "asc" } },
          sourceFiles: { select: { id: true, originalName: true, size: true, createdAt: true, _count: { select: { grants: true } } } },
        },
      }),
      this.formOptions(),
    ]);
    if (!product) throw new NotFoundException("Không tìm thấy sản phẩm");
    return { product, ...options };
  }

  async save(user: AuthUser, id: string | null, f: FormBody) {
    const name = f.str("name");
    if (name.length < 2) fail("Tên sản phẩm quá ngắn");
    const categoryId = f.str("categoryId");
    if (!(await this.prisma.category.findUnique({ where: { id: categoryId } }))) fail("Vui lòng chọn danh mục");
    const mode = f.str("pricingMode") as PricingMode;
    const data = {
      name,
      slug: slugify(f.str("slug") || name),
      sku: f.optStr("sku"),
      categoryId,
      shortDesc: f.optStr("shortDesc"),
      description: f.optStr("description"),
      pricingMode: MODES.includes(mode) ? mode : "FIXED",
      basePrice: Math.max(0, f.int("basePrice")),
      defaultWidth: f.optInt("defaultWidth"),
      defaultHeight: f.optInt("defaultHeight"),
      sizeLabel: f.optStr("sizeLabel"),
      tags: f.str("tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      isFeatured: f.bool("isFeatured"),
      isActive: f.bool("isActive"),
      allowUpload: f.bool("allowUpload"),
    };
    const materialIds = f.all("materialIds");
    let productId = id;
    try {
      if (id) {
        await this.prisma.$transaction([
          this.prisma.product.update({ where: { id }, data }),
          this.prisma.productMaterial.deleteMany({ where: { productId: id } }),
          this.prisma.productMaterial.createMany({ data: materialIds.map((materialId) => ({ productId: id, materialId })) }),
        ]);
      } else {
        const p = await this.prisma.product.create({ data: { ...data, materials: { create: materialIds.map((materialId) => ({ materialId })) } } });
        productId = p.id;
      }
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") fail("Đường dẫn (slug) hoặc mã SKU đã tồn tại");
      throw e;
    }

    // ảnh công khai
    const count = await this.prisma.productImage.count({ where: { productId: productId! } });
    for (const [i, file] of f.files("images").entries()) {
      if (!this.storage.allowedImage(file.originalname) || file.size > 10 * 1024 * 1024) continue;
      const url = await this.storage.savePublicImage(file, "products");
      await this.prisma.productImage.create({ data: { productId: productId!, url, alt: name, sortOrder: count + i } });
    }
    // file nguồn riêng tư (mẫu thiết kế)
    for (const file of f.files("sourceFiles")) {
      const fname = originalName(file);
      if (!this.storage.allowedPrivate(fname) || file.size > MAX_UPLOAD_BYTES) continue;
      const key = await this.storage.savePrivate(file);
      await this.prisma.fileAsset.create({
        data: { kind: "TEMPLATE_SOURCE", storageKey: key, originalName: fname, mimeType: file.mimetype || "application/octet-stream", size: file.size, productId: productId!, uploadedById: user.id },
      });
    }
    return { message: "Đã lưu sản phẩm", id: productId };
  }

  async remove(id: string) {
    const sources = await this.prisma.fileAsset.findMany({ where: { productId: id, kind: "TEMPLATE_SOURCE" } });
    const sold = await this.prisma.downloadGrant.count({ where: { fileId: { in: sources.map((s) => s.id) } } });
    if (sold > 0) {
      // đã có khách mua → chỉ ẩn để giữ quyền tải file của khách
      await this.prisma.product.update({ where: { id }, data: { isActive: false } });
      return { message: "Sản phẩm đã có khách mua nên được chuyển sang trạng thái ẩn" };
    }
    await this.prisma.product.delete({ where: { id } });
    for (const s of sources) {
      await this.storage.deletePrivate(s.storageKey);
      await this.prisma.fileAsset.delete({ where: { id: s.id } });
    }
    return { message: "Đã xóa sản phẩm" };
  }

  async removeImage(imageId: string) {
    const img = await this.prisma.productImage.delete({ where: { id: imageId } });
    return { message: "Đã xóa ảnh", productId: img.productId };
  }

  async removeSourceFile(fileId: string) {
    const file = await this.prisma.fileAsset.findUniqueOrThrow({ where: { id: fileId } });
    if (file.kind !== "TEMPLATE_SOURCE") fail("File không thuộc sản phẩm");
    await this.prisma.fileAsset.delete({ where: { id: file.id } });
    await this.storage.deletePrivate(file.storageKey);
    return { message: "Đã xóa file", productId: file.productId };
  }
}
