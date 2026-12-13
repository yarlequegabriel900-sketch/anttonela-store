import Image from "next/image";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import { storefrontClient } from "@/utils/store-campaigns";
import { categoryLinks } from "./store-collections";
import styles from "./page.module.css";

const collectionDesigns = [
  { slug: "dama", description: "Polos, pantalones y vestidos" },
  { slug: "varon", description: "Polos, shorts y prendas para diario" },
  { slug: "nino", description: "Polos, shorts y conjuntos" },
  { slug: "nina", description: "Polos, vestidos y conjuntos" },
  { slug: "accesorios", description: "Gorras, medias y correas" },
] as const;

const loadAccessoryPhoto = unstable_cache(async () => {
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

export default async function CollectionBanners() {
  const accessoryPhoto = await loadAccessoryPhoto().catch(() => undefined);
  return (
    <div className={styles.collectionBanners}>
      {collectionDesigns.map(({ slug, description }) => {
        const href = "/catalogo?categoria=" + slug;
        const category = categoryLinks.find(item => item.href === href);
        if (!category) return null;
        const photo = category.image ?? accessoryPhoto;
        return (
          <Link className={styles.collectionBannerCard} key={slug} href={href + "#subcategorias"} data-category={slug}>
            <div className={styles.collectionBannerContent}>
              <h3>{category.name}</h3>
              <p>{description}</p>
            </div>
            <div className={styles.collectionBannerMedia} aria-hidden="true">
              {photo ? (
                <Image className={styles.collectionThumbnail} src={photo} alt="" fill
                  sizes="(max-width: 640px) 90px, 174px"
                  unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
              ) : (
                <svg className={styles.collectionAccessoryIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4" />
                </svg>
              )}
            </div>
            <span className={styles.collectionLinkArrow} aria-hidden="true">↗</span>
          </Link>
        );
      })}
    </div>
  );
}
