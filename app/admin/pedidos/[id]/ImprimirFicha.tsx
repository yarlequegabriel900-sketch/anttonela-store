"use client";

import styles from "./ficha.module.css";

export default function ImprimirFicha() {
  return (
    <button type="button" className={styles.printButton} onClick={() => window.print()}>
      Imprimir ficha
    </button>
  );
}