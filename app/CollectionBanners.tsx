import Link from "next/link";
import { productImageSource } from "@/utils/product-image";
import { getCatalogCategories, getCatalogProducts, getPublicClassification } from "@/utils/public-catalog";
import { categoryLinks } from "./store-collections";
import CollectionPhotoRail from "./CollectionPhotoRail";
import CollectionEntrance from "./CollectionEntrance";
import styles from "./page.module.css";

const designs = [
  { slug: "dama", description: "Estilo para cada ocasión.", priority: ["polos", "pantalones", "interiores", "vestidos"] },
  { slug: "varon", description: "Estilo casual y urbano", priority: ["polos", "pantalones", "interiores", "shorts"] },
  { slug: "nino", description: "Moda infantil para jugar y moverse", priority: ["polos", "pantalones", "shorts", "conjuntos"] },
  { slug: "nina", description: "Moda infantil con color y estilo", priority: ["polos", "vestidos", "conjuntos", "shorts"] },
  { slug: "accesorios", description: "Detalles para completar cada look", priority: ["gorras", "medias", "correas"] },
];

// Crop anchors for the original collection and product photos reviewed in the storefront.
const collectionFraming: Record<string, { desktop: string; mobile: string }> = {
  dama: { desktop: "center 8%", mobile: "center 16%" },
  varon: { desktop: "center 5%", mobile: "center 12%" },
  nino: { desktop: "center 4%", mobile: "38% 14%" },
  nina: { desktop: "center 6%", mobile: "center 16%" },
  accesorios: { desktop: "center 17%", mobile: "center 22%" },
};
const productFraming: Record<string, { desktop: string; mobile: string }> = {
  A0891: { desktop: "center 9%", mobile: "center 17%" },
  A0893: { desktop: "center 9%", mobile: "center 18%" },
  A0895: { desktop: "center 8%", mobile: "center 18%" },
  A0896: { desktop: "center 8%", mobile: "center 17%" },
  A0897: { desktop: "center 6%", mobile: "center 15%" },
  A0898: { desktop: "center 8%", mobile: "center 16%" },
  A0899: { desktop: "center 8%", mobile: "center 17%" },
};

export default async function CollectionBanners() {
  const [categoryResult, productResult] = await Promise.allSettled([getCatalogCategories(), getCatalogProducts()]);
  const products = productResult.status === "fulfilled" ? productResult.value : [];
  const { categories } = getPublicClassification(categoryResult.status === "fulfilled" ? categoryResult.value : [], products);

  return (
    <CollectionEntrance className={styles.collectionBanners}>
      {designs.map(({ slug, description, priority }, index) => {
        const href = "/catalogo?categoria=" + slug;
        const category = categoryLinks.find(item => item.href === href);
        if (!category) return null;
        const data = categories.find(item => item.slug === slug);
        const listed = (data?.category_subcategories ?? [])
          .filter(option => option.slug !== "sin-clasificar" && option.slug !== "otros")
          .sort((a, b) => a.sort_order - b.sort_order);
        const preferred = priority.flatMap(key => listed.filter(option => option.slug === key));
        const links = [...preferred, ...listed.filter(option => !priority.includes(option.slug))].slice(0, priority.length);
        const photos = new Set<string>();
        const framing: Record<string, { desktop: string; mobile: string }> = {};
        if (category.image) {
          photos.add(category.image);
          framing[category.image] = collectionFraming[slug];
        }
        for (const product of products) {
          if (product.category_id !== data?.id) continue;
          const image = product.product_images.find(photo => photo.image_url)?.image_url;
          if (!image) continue;
          const source = productImageSource(image);
          if (photos.has(source)) continue;
          photos.add(source);
          framing[source] = productFraming[product.code.toUpperCase()] ?? collectionFraming[slug];
        }
        return (
          <article className={styles.collectionBannerCard} key={slug} data-category={slug}>
            <div className={styles.collectionBannerContent}>
              <span className={styles.collectionNumber}><strong>{String(index + 1).padStart(2, "0")}</strong> / Colección</span>
              <h3>{category.name}</h3>
              <p>{description}</p>
              {links.length > 0 && <nav className={styles.collectionSubLinks} aria-label={`Subcategorías de ${category.name}`}>
                {links.map(option => (
                  <Link key={option.slug} href={href + "&subcategoria=" + encodeURIComponent(option.slug) + "#prendas-del-catalogo"}>
                    {option.name} <span aria-hidden="true">↗</span>
                  </Link>
                ))}
              </nav>}
            </div>
            {photos.size > 0 && <CollectionPhotoRail photos={[...photos]} framing={framing} />}
            <Link className={styles.collectionExplore} href={href}>
              <span className={styles.collectionExploreLabel}>Explorar <b>{category.name}</b></span>
              <span className={styles.collectionExploreArrow} aria-hidden="true">↗</span>
            </Link>
          </article>
        );
      })}
    </CollectionEntrance>
  );
}
