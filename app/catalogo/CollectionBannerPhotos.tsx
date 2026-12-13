"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { canOptimizeProductImage } from "@/utils/product-image";
import styles from "./catalogo.module.css";

export default function CollectionBannerPhotos({ photos }: { photos: string[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = photos.length;

  useEffect(() => {
    if (paused || count < 2) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!motion.matches && !document.hidden) setIndex(current => (current + 1) % count);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  return (
    <div className={styles.bannerPhoto}>
      {photos.map((photo, position) => (
        <Image key={photo} data-active={position === index} src={photo} alt="" fill
          sizes="(max-width: 640px) 100vw, 48vw"
          unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
      ))}
      {count > 1 && <div className={styles.bannerPhotoControls} role="group" aria-label="Fotos de la colección">
        <button type="button" aria-label="Foto anterior" onClick={() => setIndex(current => (current + count - 1) % count)}>‹</button>
        <button type="button" onClick={() => setPaused(current => !current)}>{paused ? "Reanudar" : "Pausar"}</button>
        <button type="button" aria-label="Siguiente foto" onClick={() => setIndex(current => (current + 1) % count)}>›</button>
      </div>}
    </div>
  );
}
