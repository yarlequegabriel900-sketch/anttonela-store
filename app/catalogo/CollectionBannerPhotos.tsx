"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { canOptimizeProductImage } from "@/utils/product-image";
import styles from "./catalogo.module.css";

export default function CollectionBannerPhotos({ photos, title, category, exploreHref }: {
  photos: string[]; title: string; category: string; exploreHref: string;
}) {
  const [slide, setSlide] = useState({ index: 0, previous: -1, direction: 1, revision: 0 });
  const [paused, setPaused] = useState(false);
  const count = photos.length;

  const move = useCallback((direction: number) => {
    setSlide(current => ({
      index: (current.index + count + direction) % count,
      previous: current.index,
      direction,
      revision: current.revision + 1,
    }));
  }, [count]);

  useEffect(() => {
    if (paused || count < 2) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!motion.matches && !document.hidden) move(1);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [count, move, paused]);

  return (
    <section className={styles.collectionBanner} data-photo={count > 0} aria-labelledby="collection-banner-title">
      <div className={styles.bannerCopy}>
        <p>COLECCIÓN 2026</p>
        <h1 key={slide.revision} id="collection-banner-title">{title}</h1>
        <p>Moda mayorista para impulsar tu negocio.</p>
        <a href={exploreHref}>Explorar {category} <span aria-hidden="true">↓</span></a>
      </div>
      {count > 0 && <div className={styles.bannerPhoto} data-backward={slide.direction < 0}>
      {photos.map((photo, position) => (
        <div key={photo} className={styles.bannerSlide}
          data-state={position === slide.index ? (slide.revision ? "incoming" : "initial")
            : position === slide.previous ? "outgoing" : "hidden"}>
          <Image className={styles.bannerBackdrop} src={photo} alt="" fill sizes="(max-width: 640px) 100vw, 58vw"
            unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
          <Image src={photo} alt="" fill sizes="(max-width: 640px) 100vw, 58vw"
            unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
        </div>
      ))}
      {count > 1 && <div className={styles.bannerPhotoControls} role="group" aria-label="Fotos de la colección">
        <button type="button" aria-label="Foto anterior" onClick={() => move(-1)}>‹</button>
        <button type="button" onClick={() => setPaused(current => !current)}>{paused ? "Reanudar" : "Pausar"}</button>
        <button type="button" aria-label="Siguiente foto" onClick={() => move(1)}>›</button>
      </div>}
      </div>}
    </section>
  );
}
