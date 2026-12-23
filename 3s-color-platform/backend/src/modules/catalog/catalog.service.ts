import { Injectable, NotFoundException } from "@nestjs/common";
import type { CategoryType, Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

export const cardSelect = {
  id: true,
  name: true,
  slug: true,
  shortDesc: true,
  pricingMode: true,
  basePrice: true,
  sizeLabel: true,
  category: { select: { name: true, slug: true, type: true } },
  images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
  materials: { select: { material: { select: { minPrice: true, pricePerUnit: true } } } },
} satisfies Prisma.ProductSelect;

type CardRow = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

/** Giá "Chỉ từ" hiển thị trên thẻ sản phẩm */
export function fromPrice(p: CardRow) {
  if (p.pricingMode === "AREA") {
    const mins = p.materials.map((m) => m.material.minPrice).filter((n) => n > 0);
    return Math.max(p.basePrice, mins.length ? Math.min(...mins) : 0);
  }
  if (p.pricingMode === "UNIT") {
    const extra = p.materials.length ? Math.min(...p.materials.map((m) => m.material.pricePerUnit)) : 0;
    return p.basePrice + extra;
  }
  return p.basePrice;
}

/** Thẻ sản phẩm gửi cho frontend: kèm giá "chỉ từ" đã tính sẵn */
export const toCard = ({ materials: _m, ...p }: CardRow) => ({ ...p, fromPrice: fromPrice({ ...p, materials: _m }) });

export const CATEGORY_TYPES: CategoryType[] = ["DESIGN", "PRINT", "TEMPLATE"];
export const asType = (v?: string) => (v && CATEGORY_TYPES.includes(v as CategoryType) ? (v as CategoryType) : undefined);

export type CatalogQuery = {
  q?: string;
  type?: CategoryType;
  category?: string;
  size?: string;
  min?: number;
  max?: number;
  sort?: string;
  page?: number;
  perPage?: number;
};

/** Chuyển query string (tham số tiếng Việt trên URL) sang bộ lọc */
export function parseQuery(sp: Record<string, string | undefined>): CatalogQuery {
  const num = (k: string) => (sp[k] ? Number(sp[k]) : undefined);
  return {
    q: sp.q,
    type: asType(sp.type),
    category: sp["danh-muc"],
    size: sp["kich-thuoc"],
    min: num("gia-tu"),
    max: num("gia-den"),
    sort: sp["sap-xep"],
    page: num("trang"),
    perPage: Math.min(Number(sp.limit) || 12, 50),
  };
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  categories(type?: CategoryType) {
    return this.prisma.category.findMany({ where: { isActive: true, ...(type ? { type } : {}) }, orderBy: { sortOrder: "asc" } });
  }

  async category(slug: string) {
    const c = await this.prisma.category.findUnique({ where: { slug } });
    if (!c || !c.isActive) throw new NotFoundException("Không tìm thấy danh mục");
    return c;
  }

  /** Tìm kiếm + lọc + sắp xếp + phân trang sản phẩm */
  async search(query: CatalogQuery) {
    const perPage = query.perPage ?? 12;
    const page = Math.max(1, query.page ?? 1);
    const where: Prisma.ProductWhereInput = { isActive: true, category: { isActive: true } };
    const and: Prisma.ProductWhereInput[] = [];
    if (query.type) and.push({ category: { type: query.type } });
    if (query.category) and.push({ category: { slug: query.category } });
    if (query.size) and.push({ sizeLabel: query.size });
    if (query.min != null && !Number.isNaN(query.min)) and.push({ basePrice: { gte: query.min } });
    if (query.max != null && !Number.isNaN(query.max)) and.push({ basePrice: { lte: query.max } });
    if (query.q) {
      const q = query.q.trim();
      and.push({
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { shortDesc: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } },
          { tags: { has: q.toLowerCase() } },
          { category: { name: { contains: q, mode: "insensitive" } } },
        ],
      });
    }
    if (and.length) where.AND = and;

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === "price-asc"
        ? [{ basePrice: "asc" }]
        : query.sort === "price-desc"
          ? [{ basePrice: "desc" }]
          : query.sort === "name"
            ? [{ name: "asc" }]
            : [{ isFeatured: "desc" }, { createdAt: "desc" }];

    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({ where, orderBy, select: cardSelect, skip: (page - 1) * perPage, take: perPage }),
      this.prisma.product.count({ where }),
    ]);
    return { items: rows.map(toCard), total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
  }

  async sizeOptions(type?: CategoryType) {
    const rows = await this.prisma.product.findMany({
      where: { isActive: true, sizeLabel: { not: null }, ...(type ? { category: { type } } : {}) },
      distinct: ["sizeLabel"],
      select: { sizeLabel: true },
      orderBy: { sizeLabel: "asc" },
    });
    return rows.map((r) => r.sizeLabel!);
  }

  /** Dữ liệu trang danh sách: kết quả + danh mục + kích thước để lọc */
  async listing(query: CatalogQuery) {
    const [result, categories, sizes] = await Promise.all([
      this.search(query),
      this.prisma.category.findMany({ where: { isActive: true, ...(query.type ? { type: query.type } : {}) }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true } }),
      this.sizeOptions(query.type),
    ]);
    return { ...result, categories, sizes };
  }

  /** Dữ liệu trang chủ */
  async home() {
    const tab = async (type: CategoryType) => {
      const [cats, products] = await Promise.all([
        this.prisma.category.findMany({ where: { isActive: true, type }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
        this.prisma.product.findMany({
          where: { isActive: true, category: { type, isActive: true } },
          orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
          select: cardSelect,
          take: 24,
        }),
      ]);
      return { type, cats, items: products.map(toCard) };
    };
    const [banners, designCats, tabs, productCount, orderCount] = await Promise.all([
      this.prisma.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      this.categories("DESIGN"),
      Promise.all(CATEGORY_TYPES.map(tab)),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.order.count(),
    ]);
    return { banners, designCats, tabs, counts: { products: productCount, orders: orderCount } };
  }

  /** Chi tiết sản phẩm + bậc chiết khấu + sản phẩm liên quan */
  async product(slug: string) {
    const p = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: {
        category: true,
        images: { orderBy: { sortOrder: "asc" } },
        materials: { include: { material: true } },
        _count: { select: { sourceFiles: true } },
      },
    });
    if (!p) throw new NotFoundException("Không tìm thấy sản phẩm");
    const [tiers, related] = await Promise.all([
      this.tiers(),
      this.prisma.product.findMany({ where: { categoryId: p.categoryId, isActive: true, NOT: { id: p.id } }, select: cardSelect, take: 4 }),
    ]);
    const { materials, ...rest } = p;
    return {
      product: { ...rest, materials: materials.map((pm) => pm.material).filter((m) => m.isActive).sort((a, b) => a.sortOrder - b.sortOrder) },
      tiers,
      related: related.map(toCard),
    };
  }

  tiers() {
    return this.prisma.quantityTier.findMany({ orderBy: { minQty: "asc" }, select: { minQty: true, discountPercent: true } });
  }

  /** Dữ liệu trang Báo giá: sản phẩm in + chất liệu + bậc chiết khấu + danh mục thiết kế */
  async quoteTool() {
    const [products, tiers, materials, designCats] = await Promise.all([
      this.prisma.product.findMany({
        where: { isActive: true, category: { type: "PRINT", isActive: true } },
        orderBy: { name: "asc" },
        include: { images: { take: 1, orderBy: { sortOrder: "asc" } }, materials: { include: { material: true } } },
      }),
      this.tiers(),
      this.prisma.material.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      this.prisma.category.findMany({ where: { type: "DESIGN", isActive: true }, orderBy: { sortOrder: "asc" }, select: { name: true } }),
    ]);
    const calc = products.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      image: p.images[0]?.url,
      pricingMode: p.pricingMode,
      basePrice: p.basePrice,
      defaultWidth: p.defaultWidth,
      defaultHeight: p.defaultHeight,
      allowUpload: p.allowUpload,
      materials: p.materials
        .map((pm) => pm.material)
        .filter((m) => m.isActive)
        .map((m) => ({ id: m.id, name: m.name, pricePerM2: m.pricePerM2, pricePerUnit: m.pricePerUnit, minPrice: m.minPrice, description: m.description })),
    }));
    return { products: calc, tiers, materials, designCats };
  }

  async sitemap() {
    const [categories, products] = await Promise.all([
      this.prisma.category.findMany({ where: { isActive: true }, select: { slug: true } }),
      this.prisma.product.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    ]);
    return { categories, products };
  }
}
