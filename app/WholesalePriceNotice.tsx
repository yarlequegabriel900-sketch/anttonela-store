"use client";

import { useState } from "react";
import styles from "./WholesalePriceNotice.module.css";

// Dismissal lasts while navigating the store and resets on a full reload.
let dismissed = false;

export default function WholesalePriceNotice() {
  const [visible, setVisible] = useState(() => !dismissed);
  if (!visible) return null;

  return (
    <aside className={styles.notice} aria-label="Precios por cantidad">
      <div className={styles.heading}>
        <p className={styles.title}>Precios por cantidad</p>
        <button
          className={styles.close}
          type="button"
          aria-label="Cerrar aviso de precios"
          onClick={() => {
            dismissed = true;
            setVisible(false);
          }}
        >
          ×
        </button>
      </div>
      <div className={styles.tiers}>
        <p><strong>Desde 12 del mismo modelo</strong><span>Precio publicado por prenda</span></p>
        <p><strong>De 3 a 11 del mismo modelo</strong><span>S/ 0.50 más por prenda</span></p>
      </div>
    </aside>
  );
}
