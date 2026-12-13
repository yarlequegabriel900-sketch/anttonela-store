import Link from "next/link";
import { categoryLinks } from "./store-collections";
import styles from "./page.module.css";

const collectionDesigns = [
  { slug: "dama", outline: "M8 3h2l2 4 2-4h2l-1 6 5 11a20 20 0 0 1-16 0L9 9 8 3ZM9 9h6" },
  { slug: "varon", outline: "M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3c-2 2-6 2-8 0Z" },
  { slug: "nino", outline: "M5 5h14l2 13h-7l-2-5-2 5H3L5 5Zm0 3h14M9 8v3m6-3v3" },
  { slug: "nina", outline: "M12 10C8 5 3 4 3 9s5 6 9 2c4 4 9 3 9-2s-5-4-9 1Zm0 1-4 8-2-4m6-4 4 8 2-4" },
  { slug: "accesorios", outline: "M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4" },
] as const;

export default function CollectionBanners() {
  return (
    <div className={styles.collectionBanners}>
      {collectionDesigns.map(({ slug, outline }) => {
        const href = "/catalogo?categoria=" + slug;
        const category = categoryLinks.find(item => item.href === href);
        if (!category) return null;
        return (
          <Link className={styles.collectionBannerCard} key={slug} href={href + "#subcategorias"} data-category={slug}>
            <span className={styles.collectionEmblem} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35"
                strokeLinecap="round" strokeLinejoin="round"><path d={outline} /></svg>
            </span>
            <h3>{category.name}</h3>
            <span className={styles.collectionLinkArrow} aria-hidden="true">↗</span>
          </Link>
        );
      })}
    </div>
  );
}
