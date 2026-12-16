import styles from "./escaparates.module.css";
import "../admin.css";

export default function Loading() {
  return (
    <main className={styles.page} aria-busy="true">
      <div className={styles.content}>
        <div className={styles.loadingNotice} role="status">
          <span className={styles.loadingDot} aria-hidden="true" />
          <span>Procesando escaparate…</span>
        </div>
      </div>
    </main>
  );
}
