import Image from "next/image";
import Link from "next/link";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import { getCatalogCategories, getCatalogProducts, getPublicClassification } from "@/utils/public-catalog";
import { categoryLinks } from "./store-collections";
import CollectionEntrance from "./CollectionEntrance";
import styles from "./page.module.css";

const designs = [
  { slug: "dama", description: "Estilo para cada ocasión.", priority: ["polos", "pantalones", "interiores", "vestidos"] },
  { slug: "varon", description: "Estilo casual y urbano", priority: ["polos", "pantalones", "interiores", "shorts"] },
  { slug: "nino", description: "Moda infantil para jugar y moverse", priority: ["polos", "pantalones", "shorts", "conjuntos"] },
  { slug: "nina", description: "Moda infantil con color y estilo", priority: ["polos", "vestidos", "conjuntos", "shorts"] },
  { slug: "accesorios", description: "Detalles para completar cada look", priority: ["gorras", "medias", "correas"] },
];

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
        const productPhoto = products.find(item => item.category_id === data?.id && item.product_images.some(photo => photo.image_url))
          ?.product_images.find(photo => photo.image_url)?.image_url;
        const photo = category.image ?? (productPhoto ? productImageSource(productPhoto) : undefined);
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
            {photo && <div className={styles.collectionBannerMedia} aria-hidden="true">
              <Image className={styles.collectionThumbnail} src={photo} alt="" fill
                sizes="(max-width: 640px) 38vw, (max-width: 1100px) 34vw, 460px"
                unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
            </div>}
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
