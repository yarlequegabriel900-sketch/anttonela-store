import styles from "./producto.module.css";

export default function Loading() {
  return (
    <main className={styles.productLoading} aria-label="Cargando ficha de producto" aria-busy="true">
      <div className={styles.loadingPhoto} aria-hidden="true" />
      <div className={styles.loadingDetails} aria-hidden="true"><span /><span /><span /></div>
    </main>
  );
}
