import Link from "next/link";
import { getCollectionPanoramas } from "@/utils/collection-panoramas";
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

export default async function CollectionBanners() {
  const [categoryResult, productResult, panoramaResult] = await Promise.allSettled([getCatalogCategories(), getCatalogProducts(), getCollectionPanoramas()]);
  const panoramas = panoramaResult.status === "fulfilled" ? panoramaResult.value : [];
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
        const categoryProducts = products.filter(product => product.category_id === data?.id);
        const codes = new Set(categoryProducts.map(product => product.code).filter(Boolean));
        const singleCodeProduct = codes.size === 1 && categoryProducts.length > 0
          ? categoryProducts.find(product => product.code === [...codes][0])
          : undefined;
        const originalGallery = singleCodeProduct?.product_images?.filter(image => image.image_url).map((image, photoIndex) => ({
          id: `${singleCodeProduct.id}-original-${photoIndex}`,
          categoryId: data?.id ?? "",
          desktop: image.image_url,
          mobile: image.image_url,
        })) ?? [];
        // A category represented by one coded product uses that product's
        // gallery as its carousel. Categories with several codes keep the
        // approved panorama rail of their products.
        const photos = codes.size === 1 && originalGallery.length > 1
          ? originalGallery
          : panoramas.filter(photo => photo.categoryId === data?.id);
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
            {photos.length > 0 && <CollectionPhotoRail key={JSON.stringify(photos)} photos={photos} category={category.name} />}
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
