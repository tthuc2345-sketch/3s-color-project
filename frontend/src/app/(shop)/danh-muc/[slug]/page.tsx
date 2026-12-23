import type { Metadata } from "next";
import CatalogView, { PageHero } from "@/components/product/CatalogView";
import CategoryValues from "@/components/product/CategoryValues";
import { apiGet, apiTry } from "@/lib/api";
import { parseQuery } from "@/lib/catalog";
import type { Category } from "@/types/models";

type Params = Promise<{ slug: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const c = await apiTry<Category>(`/catalog/categories/${encodeURIComponent(slug)}`);
  return c ? { title: c.name, description: c.description ?? undefined } : {};
}

export default async function Page({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { slug } = await params;
  const sp = await searchParams;
  const c = await apiGet<Category>(`/catalog/categories/${encodeURIComponent(slug)}`); // 404 nếu không có / đã ẩn
  return (
    <>
      <PageHero title={c.name} desc={c.description ?? undefined} />
      <div className="container-x py-10">
        <CatalogView basePath={`/danh-muc/${slug}`} fixedCategory={slug} query={parseQuery(sp)} />
      </div>
      <CategoryValues slug={slug} />
    </>
  );
}
