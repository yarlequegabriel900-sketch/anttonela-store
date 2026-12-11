"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

export default function PortadaInteractiva({
  desktopVideo = "/colecciones/campana-escritorio.mp4",
  mobileVideo = "/colecciones/campana-celular.mp4",
  poster = "/colecciones/campana-portada.webp",
}: { desktopVideo?: string; mobileVideo?: string; poster?: string }) {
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
        poster={poster} muted playsInline loop preload="metadata"
        onPlay={() => setReproduciendo(true)} onPause={() => setReproduciendo(false)}>
        <source src={mobileVideo} media="(max-width: 640px)" type="video/mp4" />
        <source src={desktopVideo} type="video/mp4" />
      </video>
      <button className={styles.portadaPausa} type="button" aria-label={reproduciendo ? "Pausar video" : "Reproducir video"} onClick={() => {
        const reproductor = video.current;
        if (!reproductor) return;
        if (reproductor.paused) void reproductor.play().catch(() => {});
        else reproductor.pause();
      }}>
        <span aria-hidden="true">{reproduciendo ? "❚❚" : "▶"}</span>
      </button>
    </div>
  );
}
