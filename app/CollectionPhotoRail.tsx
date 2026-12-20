"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

const ROTATION_MS = 4000;

export default function CollectionPhotoRail({ photos, category }: { photos: { id: string; desktop: string; mobile: string; original?: boolean }[]; category: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const nextImage = useRef<HTMLImageElement>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [slide, setSlide] = useState({ current: photos[0]?.id, previous: "" });
  const available = photos.map(photo => photo.id).filter(id => !failed.includes(id));
  const current = available.includes(slide.current) ? slide.current : available[0];
  const next = available.length > 1 ? available[(available.indexOf(current) + 1) % available.length] : undefined;

  useEffect(() => {
    setSlide({ current: photos[Math.floor(Math.random() * Math.min(5, photos.length))]?.id, previous: "" });
  }, [photos]);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    const element = viewport.current;
    const observer = element && "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 })
      : null;
    if (element) observer?.observe(element);
    return () => {
      observer?.disconnect();
      media.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (!next || !visible || reduced || paused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && nextImage.current?.complete && nextImage.current.naturalWidth > 0) {
        setSlide({ current: next, previous: current });
      }
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [current, next, reduced, visible, paused]);

  const frames = [...new Set([slide.previous, current, next].filter((photo): photo is string => Boolean(photo)))];
  return (
    <div ref={viewport} className={styles.collectionBannerMedia}>
      <div className={styles.collectionPhotoWindow} aria-hidden="true">
        {frames.map(id => {
          const photo = photos.find(item => item.id === id);
          if (!photo) return null;
          return (
            <picture className={styles.collectionPhotoFrame} key={id}
              data-original={photo.original ? "true" : undefined}
              data-state={id === current ? (slide.previous ? "incoming" : "current") : id === slide.previous ? "outgoing" : "waiting"}>
              <source media="(max-width: 640px)" srcSet={photo.mobile} />
              {/* Files are already validated and converted to WebP on upload. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.collectionThumbnail} src={photo.desktop} alt="" loading="lazy" decoding="async"
                ref={id === next ? nextImage : undefined} onError={() => setFailed(items => [...items, id])} />
            </picture>
          );
        })}
      </div>
      {next && !reduced && <button type="button" className={styles.collectionPanoramaPause}
        aria-label={(paused ? "Reanudar" : "Pausar") + " el escaparate de " + category}
        onClick={() => setPaused(value => !value)}>{paused ? "▶" : "Ⅱ"}</button>}
    </div>
  );
}
