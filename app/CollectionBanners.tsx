import Image from "next/image";
import Link from "next/link";
import { categoryLinks } from "./store-collections";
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

const order = ["dama", "varon", "nino", "nina", "accesorios"];

export default async function CollectionBanners() {
  const accessoryImage = await accessoryPhoto().catch(() => undefined);
  return (
    <div className={styles.collectionBanners}>
      {order.map(slug => {
        const href = "/catalogo?categoria=" + slug;
        const category = categoryLinks.find(item => item.href === href);
        if (!category) return null;
        const image = category.image ?? accessoryImage;
        return (
          <Link className={styles.collectionBannerCard} key={slug} href={href} data-category={slug}>
            {image && (
              <>
                <Image className={styles.collectionBannerBackdrop} src={image} alt="" fill sizes="100vw"
                  unoptimized={!image.startsWith("/") && !canOptimizeProductImage(image)} />
                <Image className={styles.collectionBannerImage} src={image} alt="" fill
                  sizes="(max-width: 640px) 80vw, 580px"
                  unoptimized={!image.startsWith("/") && !canOptimizeProductImage(image)} />
              </>
            )}
            <h3>{category.name}</h3>
          </Link>
        );
      })}
    </div>
  );
}
