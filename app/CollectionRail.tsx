import Link from "next/link";
import CircularRail from "./CircularRail";
import { collections } from "./store-collections";
import styles from "./page.module.css";

export default function CollectionRail() {
  return (
    <CircularRail id="collection-track" label="colecciones" className={styles.collectionGrid}
      cards={collections.map(item => (
        <Link key={item.name} href={item.href} className={styles.collectionCard}>
          <span aria-hidden="true" className={`${styles.collectionPhoto} ${styles[item.className]}`} />
          <h3>{item.name}</h3>
          <span aria-hidden="true" className={styles.collectionArrow}>↗</span>
        </Link>
      ))} />
  );
}
