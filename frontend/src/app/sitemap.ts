import type { MetadataRoute } from "next";
import { apiTry } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL || "http://localhost:3000";
  const statics = ["", "/gioi-thieu", "/dich-vu-thiet-ke", "/dich-vu-in-an", "/kho-mau", "/bao-gia", "/lien-he"].map((p) => ({
    url: `${base}${p}`,
    changeFrequency: "weekly" as const,
    priority: p === "" ? 1 : 0.8,
  }));
  const data = await apiTry<{ categories: { slug: string }[]; products: { slug: string; updatedAt: Date }[] }>("/catalog/sitemap");
  return [
    ...statics,
    ...(data?.categories ?? []).map((c) => ({ url: `${base}/danh-muc/${c.slug}`, priority: 0.7 })),
    ...(data?.products ?? []).map((p) => ({ url: `${base}/san-pham/${p.slug}`, lastModified: p.updatedAt, priority: 0.6 })),
  ];
}
