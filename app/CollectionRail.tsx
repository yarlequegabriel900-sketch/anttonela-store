import CircularRail from "./CircularRail";
import { collections } from "./store-collections";
import styles from "./page.module.css";

export default function CollectionRail() {
  return (
    <CircularRail id="collection-track" label="colecciones" className={styles.collectionGrid}
      cards={collections.map(item => ({
        href: item.href,
        name: item.name,
        photoClass: styles[item.className],
      }))} />
  );
}
