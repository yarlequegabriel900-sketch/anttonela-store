import styles from "./WholesalePriceNotice.module.css";

export default function WholesalePriceNotice() {
  return (
    <aside className={styles.notice} aria-label="Precios por cantidad">
      <div className={styles.inner}>
        <p className={styles.title}>Precios por cantidad</p>
        <div className={styles.tiers}>
          <p><strong>Desde 12 del mismo modelo</strong><span>Precio publicado por prenda</span></p>
          <p><strong>De 3 a 11 del mismo modelo</strong><span>S/ 0.50 más por prenda</span></p>
        </div>
      </div>
    </aside>
  );
}
