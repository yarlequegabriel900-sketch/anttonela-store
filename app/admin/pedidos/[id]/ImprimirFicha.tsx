"use client";

import { useEffect } from "react";
import styles from "./ficha.module.css";

export default function ImprimirFicha({ automatica }: { automatica: boolean }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!automatica || url.searchParams.get("imprimir") !== "1") return;

    const frame = window.requestAnimationFrame(() => {
      url.searchParams.delete("imprimir");
      window.history.replaceState(window.history.state, "", url);
      window.print();
    });
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [automatica]);

  return (
    <button type="button" className={styles.printButton} onClick={() => window.print()}>
      Imprimir ficha
    </button>
  );
}