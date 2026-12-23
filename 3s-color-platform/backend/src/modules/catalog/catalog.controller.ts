import { Controller, Get, Param, Query } from "@nestjs/common";
import { asType, CatalogService, parseQuery } from "./catalog.service";

type Q = Record<string, string | undefined>;

@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** GET /api/products?q=&danh-muc=&kich-thuoc=&gia-tu=&gia-den=&sap-xep=&trang=&type=&limit= – API tìm kiếm gọn cho bên thứ ba */
  @Get("products")
  async products(@Query() q: Q) {
    const r = await this.catalog.search(parseQuery(q));
    return {
      ...r,
      items: r.items.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        category: p.category,
        sizeLabel: p.sizeLabel,
        pricingMode: p.pricingMode,
        fromPrice: p.fromPrice,
        image: p.images[0]?.url ?? null,
      })),
    };
  }

  /** GET /api/catalog/home – dữ liệu trang chủ (banner, danh mục, tab sản phẩm, số liệu) */
  @Get("catalog/home")
  home() {
    return this.catalog.home();
  }

  /** GET /api/catalog/categories?type=DESIGN|PRINT|TEMPLATE */
  @Get("catalog/categories")
  categories(@Query("type") type?: string) {
    return this.catalog.categories(asType(type));
  }

  /** GET /api/catalog/categories/:slug */
  @Get("catalog/categories/:slug")
  category(@Param("slug") slug: string) {
    return this.catalog.category(slug);
  }

  /** GET /api/catalog/listing?… – danh sách có lọc, kèm danh mục & kích thước cho bộ lọc */
  @Get("catalog/listing")
  listing(@Query() q: Q) {
    return this.catalog.listing(parseQuery(q));
  }

  /** GET /api/catalog/products/:slug – chi tiết sản phẩm */
  @Get("catalog/products/:slug")
  product(@Param("slug") slug: string) {
    return this.catalog.product(slug);
  }

  /** GET /api/catalog/quote-tool – dữ liệu trang Báo giá */
  @Get("catalog/quote-tool")
  quoteTool() {
    return this.catalog.quoteTool();
  }

  /** GET /api/catalog/sitemap */
  @Get("catalog/sitemap")
  sitemap() {
    return this.catalog.sitemap();
  }
}
