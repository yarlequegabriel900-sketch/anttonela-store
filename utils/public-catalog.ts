import "server-only";
import { unstable_cache } from "next/cache";
import { canonicalSubcategories, subcategoryKey } from "./catalog-classification";
import { storefrontClient } from "./store-campaigns";

export const getCatalogCategories = unstable_cache(
  async () => {
    const { data } = await storefrontClient()
      .from("categories")
      .select("id, name, slug, category_subcategories(slug, name, sort_order)")
      .eq("active", true)
      .order("name")
      .throwOnError();

    return data;
  },
  ["public-catalog-categories-with-subcategories"],
  { revalidate: 60 }
);

export async function loadProducts(ids?: string[]) {
  let query = storefrontClient()
    .from("products")
    .select("id, code, name, fabric, price_dozen, category_id, subcategory_slug, other_product_type, product_images(image_url)")
    .eq("status", "published");
  if (ids) query = query.in("id", ids);

  const { data } = await query
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(4, { referencedTable: "product_images" })
    .throwOnError();

  return data;
}

export const getCatalogProducts = unstable_cache(() => loadProducts(), ["public-catalog-classified-products"], { revalidate: 60 });

export function getPublicClassification(
  baseCategories: NonNullable<Awaited<ReturnType<typeof getCatalogCategories>>>,
  products: NonNullable<Awaited<ReturnType<typeof getCatalogProducts>>>,
) {
  const publicSlugs = new Map<(typeof products)[number], string>();
  const storedSlugs = new Map<string, Map<string, string>>();
  const categories = baseCategories.map(category => {
    const canonical = canonicalSubcategories(category.category_subcategories);
    const byName = new Map(canonical.map(option => [subcategoryKey(option.name), option]));
    const bySlug = new Map(category.category_subcategories.map(option => [
      option.slug, byName.get(subcategoryKey(option.name))?.slug ?? option.slug,
    ]));
    storedSlugs.set(category.id, bySlug);
    const available = new Map<string, (typeof canonical)[number]>();
    for (const product of products) {
      if (product.category_id !== category.id) continue;
      const stored = product.subcategory_slug;
      const type = stored === "otros" ? product.other_product_type?.trim() : "";
      const named = type ? byName.get(subcategoryKey(type)) : undefined;
      const slug = named?.slug ?? (type ? "tipo:" + subcategoryKey(type)
        : stored ? bySlug.get(stored) ?? stored : "sin-clasificar");
      publicSlugs.set(product, slug);
      if (available.has(slug)) continue;
      const option = named ?? canonical.find(item => item.slug === slug);
      const lowerType = type?.toLocaleLowerCase("es-PE");
      const label = lowerType && type === type.toLocaleUpperCase("es-PE")
        ? lowerType.charAt(0).toLocaleUpperCase("es-PE") + lowerType.slice(1)
        : type;
      available.set(slug, option ?? {
        slug, name: label || (stored ? "Otros" : "Sin subcategoría"), sort_order: 999,
      });
    }
    return { ...category, category_subcategories: [...available.values()] };
  });

  return { categories, publicSlugs, storedSlugs };
}
