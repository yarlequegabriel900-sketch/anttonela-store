"use client";

import styles from "./page.module.css";

export default function ControlesNovedades() {
  function mover(direccion: number) {
    const fila = document.getElementById("novedades-fotos");
    const tarjeta = fila?.firstElementChild;
    if (!fila || !tarjeta) return;
    const distancia = tarjeta.getBoundingClientRect().width + (parseFloat(getComputedStyle(fila).columnGap) || 0);
    fila.scrollBy({
      left: direccion * distancia,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <div className={styles.novedadesControles} aria-label="Recorrer novedades">
      <button type="button" aria-controls="novedades-fotos" aria-label="Prenda anterior" onClick={() => mover(-1)}>←</button>
      <button type="button" aria-controls="novedades-fotos" aria-label="Prenda siguiente" onClick={() => mover(1)}>→</button>
    </div>
  );
}
