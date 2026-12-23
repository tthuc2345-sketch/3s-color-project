import type { CategoryType, PricingMode } from "@/types/models";

/** Thẻ sản phẩm do API trả về (đã tính sẵn giá "Chỉ từ") */
export type CardProduct = {
  id: string;
  name: string;
  slug: string;
  shortDesc: string | null;
  pricingMode: PricingMode;
  basePrice: number;
  sizeLabel: string | null;
  fromPrice: number;
  category: { name: string; slug: string; type: CategoryType };
  images: { url: string; alt: string | null }[];
};

export type CatalogQuery = {
  q?: string;
  category?: string;
  size?: string;
  min?: number;
  max?: number;
  sort?: string;
  page?: number;
};

/** Đọc bộ lọc từ query string tiếng Việt trên URL */
export function parseQuery(sp: Record<string, string | string[] | undefined>): CatalogQuery {
  const g = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const num = (k: string) => (g(k) ? Number(g(k)) : undefined);
  return { q: g("q"), category: g("danh-muc"), size: g("kich-thuoc"), min: num("gia-tu"), max: num("gia-den"), sort: g("sap-xep"), page: num("trang") };
}

/** Bộ lọc → query string gửi cho API /catalog/listing */
export function toApiSearch(q: CatalogQuery & { type?: CategoryType }) {
  const sp = new URLSearchParams();
  if (q.q) sp.set("q", q.q);
  if (q.type) sp.set("type", q.type);
  if (q.category) sp.set("danh-muc", q.category);
  if (q.size) sp.set("kich-thuoc", q.size);
  if (q.min != null && !Number.isNaN(q.min)) sp.set("gia-tu", String(q.min));
  if (q.max != null && !Number.isNaN(q.max)) sp.set("gia-den", String(q.max));
  if (q.sort) sp.set("sap-xep", q.sort);
  if (q.page) sp.set("trang", String(q.page));
  return sp.toString();
}
