"use client";

import { useEffect } from "react";
import styles from "./ficha.module.css";

export default function ImprimirFicha({ automatica, volverA }: { automatica: boolean; volverA: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!automatica || url.searchParams.get("imprimir") !== "1") return;

    const volverAlPedido = () => window.location.replace(volverA);
    const frame = window.requestAnimationFrame(() => {
      url.searchParams.delete("imprimir");
      window.history.replaceState(window.history.state, "", url);
      window.addEventListener("afterprint", volverAlPedido, { once: true });
      window.print();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", volverAlPedido);
    };
  }, [automatica, volverA]);

  return (
    <button type="button" className={styles.printButton} onClick={() => window.print()}>
      Imprimir ficha
    </button>
  );
}