"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

export default function PortadaInteractiva() {
  const video = useRef<HTMLVideoElement>(null);
  const [reproduciendo, setReproduciendo] = useState(false);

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
        poster="/colecciones/portada.webp" muted playsInline loop preload="metadata"
        onPlay={() => setReproduciendo(true)} onPause={() => setReproduciendo(false)}>
        <source src="/colecciones/campana-celular.mp4" media="(max-width: 640px)" type="video/mp4" />
        <source src="/colecciones/campana-escritorio.mp4" type="video/mp4" />
      </video>
      <button className={styles.portadaPausa} type="button" onClick={() => {
        const reproductor = video.current;
        if (!reproductor) return;
        if (reproductor.paused) void reproductor.play().catch(() => {});
        else reproductor.pause();
      }}>
        {reproduciendo ? "Pausar" : "Reproducir"}
      </button>
    </div>
  );
}
