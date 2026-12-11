"use client";
import { MINIMO_POR_CODIGO } from "@/utils/pricing";

import { useEffect, useId, useRef } from "react";
import styles from "./WholesalePriceNotice.module.css";

// The acknowledgement resets on a full page reload.
let acknowledged = false;

export default function WholesalePriceNotice() {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const notice = dialog.current;
    if (!notice || acknowledged) return;

    notice.showModal();
    return () => notice.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.notice}
      aria-labelledby={titleId}
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id={titleId} className={styles.title}>Precios por cantidad</h2>
      <div className={styles.tiers}>
        <p><strong>Desde 12 del mismo modelo</strong><span>Precio publicado por prenda</span></p>
        <p><strong>De {MINIMO_POR_CODIGO} a 11 del mismo modelo</strong><span>S/ 0.50 más por prenda</span></p>
      </div>
      <button
        className={styles.accept}
        type="button"
        onClick={() => {
          acknowledged = true;
          dialog.current?.close();
        }}
      >
        Aceptar
      </button>
    </dialog>
  );
}
