import CircularRail from "./CircularRail";
import { collections } from "./store-collections";
import { storefrontClient } from "@/utils/store-campaigns";
import { productImageSource, canOptimizeProductImage } from "@/utils/product-image";
import { unstable_cache } from "next/cache";
import styles from "./page.module.css";

const accessoryPhoto = unstable_cache(async () => {
  const { data } = await storefrontClient().from("products")
    .select("categories!inner(slug), product_images!inner(image_url)")
    .eq("status", "published").eq("categories.slug", "accesorios")
    .not("product_images.image_url", "is", null)
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(1, { referencedTable: "product_images" }).limit(1);
  const image = data?.[0]?.product_images[0]?.image_url;
  return image ? productImageSource(image) : undefined;
}, ["home-accessory-photo"], { revalidate: 300 });

export default async function CollectionRail() {
  const image = await accessoryPhoto().catch(() => undefined);
  return (
    <CircularRail id="collection-track" label="colecciones" className={styles.collectionGrid}
      cards={[...collections.map(item => ({
        href: item.href,
        name: item.name,
        photoClass: styles[item.className],
      })), { id: "coleccion-accesorios", href: "/catalogo?categoria=accesorios",
        name: "Accesorios", image, unoptimized: Boolean(image && !canOptimizeProductImage(image)) }]} />
  );
}
