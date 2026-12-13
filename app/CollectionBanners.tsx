import Link from "next/link";
import { categoryLinks } from "./store-collections";
import styles from "./page.module.css";

const order = ["dama", "varon", "nino", "nina", "accesorios"];

export default function CollectionBanners() {
  return (
    <div className={styles.collectionBanners}>
      {order.map(slug => {
        const href = "/catalogo?categoria=" + slug;
        const category = categoryLinks.find(item => item.href === href);
        if (!category) return null;
        return (
          <Link className={styles.collectionBannerCard} key={slug} href={href + "#subcategorias"}>
            <h3>{category.name}</h3>
            <span aria-hidden="true">↗</span>
          </Link>
        );
      })}
    </div>
  );
}
