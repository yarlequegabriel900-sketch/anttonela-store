"use client";

import { useEffect, useRef } from "react";
import styles from "./page.module.css";

export default function PortadaInteractiva() {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const reproductor = video.current;
    if (!reproductor) return;
    const movimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!movimiento.matches && !document.hidden) {
      void reproductor.play().catch(() => {});
    }
  }, []);

  return (
    <div className={styles.heroArt + " " + styles.portadaVideo}>
      <video ref={video} aria-label="Video de las colecciones de Prendas Anttonela"
        src="/colecciones/portada-anttonela.mp4" poster="/colecciones/portada.webp"
        muted playsInline loop controls preload="metadata" />
    </div>
  );
}
