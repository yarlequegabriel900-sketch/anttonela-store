import styles from "./WholesalePriceNotice.module.css";

export default function WholesalePriceNotice() {
  return (
    <p className={styles.notice}>
      <span><strong>Desde 12 del mismo modelo:</strong> precio publicado por prenda.</span>
      <span><strong>De 3 a 11 del mismo modelo:</strong> S/ 0.50 más por prenda.</span>
    </p>
  );
}
