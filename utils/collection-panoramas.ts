import "server-only";
import { unstable_cache } from "next/cache";
import { storefrontClient } from "./store-campaigns";

export const PANORAMA_BUCKET = "collection-panoramas";

export const getCollectionPanoramas = unstable_cache(async () => {
  const db = storefrontClient();
  const rows = [];
  const size = 500;
  for (let start = 0; ; start += size) {
    const { data } = await db.from("collection_panoramas")
      .select("id, product_id, desktop_path, mobile_path, source_image_url, updated_at, products!inner(category_id, created_at)")
      .eq("approved", true).eq("enabled", true).eq("products.status", "published")
      .order("product_id").range(start, start + size - 1)
      .returns<{ id: string; product_id: string; desktop_path: string; mobile_path: string; source_image_url: string | null; updated_at: string; products: { category_id: string; created_at: string } }[]>()
      .throwOnError();
    rows.push(...(data ?? []));
    if (!data || data.length < size) break;
  }
  return rows.sort((a, b) => b.products.created_at.localeCompare(a.products.created_at)).map(row => ({
    id: row.id, categoryId: row.products.category_id, productId: row.product_id,
    sourceImageUrl: row.source_image_url, updatedAt: row.updated_at,
    desktop: db.storage.from(PANORAMA_BUCKET).getPublicUrl(row.desktop_path).data.publicUrl,
    mobile: db.storage.from(PANORAMA_BUCKET).getPublicUrl(row.mobile_path).data.publicUrl,
  }));
}, ["collection-panoramas-v2"], { revalidate: 60, tags: ["collection-panoramas"] });
