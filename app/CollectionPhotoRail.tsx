"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { canOptimizeProductImage } from "@/utils/product-image";
import styles from "./page.module.css";

const ROTATION_MS = 4000;

export default function CollectionPhotoRail({ photos, framing }: {
  photos: string[];
  framing: Record<string, { desktop: string; mobile: string }>;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const nextImage = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [slide, setSlide] = useState({ current: photos[0], previous: "" });
  const available = photos.filter(photo => !failed.includes(photo));
  const current = available.includes(slide.current) ? slide.current : available[0];
  const next = available.length > 1 ? available[(available.indexOf(current) + 1) % available.length] : undefined;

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
    if (!next || !visible || reduced) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && nextImage.current?.complete && nextImage.current.naturalWidth > 0) {
        setSlide({ current: next, previous: current });
      }
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [current, next, reduced, visible]);

  const frames = [...new Set([slide.previous, current, next].filter((photo): photo is string => Boolean(photo)))];
  return (
    <div ref={viewport} className={styles.collectionBannerMedia}>
      <div className={styles.collectionPhotoWindow} aria-hidden="true">
        {frames.map(photo => (
          <div className={styles.collectionPhotoFrame} key={photo}
            data-state={photo === current ? (slide.previous ? "incoming" : "current") : photo === slide.previous ? "outgoing" : "waiting"}
            style={{ "--photo-desktop": framing[photo]?.desktop, "--photo-mobile": framing[photo]?.mobile } as CSSProperties}>
            <Image className={styles.collectionAmbientPhoto} src={photo} alt="" fill sizes="90vw"
              unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
            <div className={styles.collectionPhotoSubject}>
              <Image className={styles.collectionThumbnail} src={photo} alt="" fill sizes="90vw"
                ref={photo === next ? nextImage : undefined}
                onLoad={event => {
                  const image = event.currentTarget;
                  if (image.naturalHeight > 0) {
                    image.closest<HTMLDivElement>("[data-state]")?.style.setProperty(
                      "--subject-ratio", String(image.naturalWidth / image.naturalHeight),
                    );
                  }
                }}
                onError={() => setFailed(items => [...items, photo])}
                unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
