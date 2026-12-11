
"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  canOptimizeProductImage,
  productImageSource,
} from "@/utils/product-image";
import styles from "./ProductGallery.module.css";

type ProductImage = {
  id: string;
  image_url: string;
  sort_order: number;
};

type Props = {
  images: ProductImage[];
  productName: string;
};

export default function ProductGallery({
  images,
  productName,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const lastSwipe = useRef(0);

  function moverZoom(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const zona = event.currentTarget;
    const { left, top, width, height } = zona.getBoundingClientRect();
    if (!width || !height) return;
    const x = Math.max(0, Math.min(100, 100 * (event.clientX - left) / width));
    const y = Math.max(0, Math.min(100, 100 * (event.clientY - top) / height));
    zona.parentElement?.style.setProperty("--zoom-origen", x + "% " + y + "%");
  }

  const currentIndex = Math.min(
    activeIndex,
    Math.max(images.length - 1, 0)
  );

  const previousImage = () => {
    setActiveIndex((index) =>
      index === 0 ? images.length - 1 : index - 1
    );
  };

  const nextImage = () => {
    setActiveIndex((index) =>
      index === images.length - 1 ? 0 : index + 1
    );
  };

  useEffect(() => {
    if (!zoomOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setZoomOpen(false);
      }

      if (event.key === "ArrowRight") {
        setActiveIndex((index) =>
          index === images.length - 1 ? 0 : index + 1
        );
      }

      if (event.key === "ArrowLeft") {
        setActiveIndex((index) =>
          index === 0 ? images.length - 1 : index - 1
        );
      }
    };

    document.addEventListener("keydown", onKeyDown);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [zoomOpen, images.length]);

  if (images.length === 0) {
    return (
      <div className={styles.gallery}>
        <div className={styles.empty}>
          FOTOGRAFÍA PRÓXIMAMENTE
        </div>
      </div>
    );
  }

  const activeImage = images[currentIndex];

  const activeSource = productImageSource(
    activeImage.image_url,
    "detail"
  );

  const lightboxSource = productImageSource(
    activeImage.image_url
  );

  return (
    <div className={styles.gallery}>
      <div className={styles.stage}
        onTouchStart={(event) => {
          const point = event.touches[0];
          lastSwipe.current = 0;
          touchStart.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const end = event.changedTouches[0];
          touchStart.current = null;
          if (!start || !end || event.touches.length || images.length < 2) return;
          const dx = end.clientX - start.x;
          const dy = end.clientY - start.y;
          if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;
          lastSwipe.current = Date.now();
          if (dx < 0) nextImage();
          else previousImage();
        }}>
        <Image
          src={activeSource}
          alt={`${productName} - fotografía ${currentIndex + 1}`}
          fill
          sizes="(max-width: 900px) 100vw, 55vw"
          unoptimized={!canOptimizeProductImage(activeSource)}
          className={styles.mainImage}
          priority={currentIndex === 0}
        />

        <button
          type="button"
          className={styles.zoomTrigger}
          onPointerEnter={moverZoom}
          onPointerMove={moverZoom}
          onClick={(event) => {
            if (event.detail === 0 || Date.now() - lastSwipe.current > 450) setZoomOpen(true);
          }}
          aria-label="Ampliar fotografía"
        />

        <span className={styles.zoomLabel}>
          AMPLIAR +
        </span>

        {images.length > 1 && (
          <>
            <button
              type="button"
              className={`${styles.arrow} ${styles.previous}`}
              onClick={previousImage}
              aria-label="Fotografía anterior"
            >
              ‹
            </button>

            <button
              type="button"
              className={`${styles.arrow} ${styles.next}`}
              onClick={nextImage}
              aria-label="Fotografía siguiente"
            >
              ›
            </button>
          </>
        )}

        <span className={styles.counter}>
          {currentIndex + 1} / {images.length}
        </span>
      </div>

      {images.length > 1 && (
        <div
          className={styles.thumbnails}
          aria-label="Miniaturas del producto"
        >
          {images.map((image, index) => {
            const thumbnail = productImageSource(
              image.image_url,
              "thumbnail"
            );

            return (
              <button
                key={image.id}
                type="button"
                className={`${styles.thumbnail} ${
                  currentIndex === index
                    ? styles.thumbnailActive
                    : ""
                }`}
                onClick={() => setActiveIndex(index)}
                aria-label={`Mostrar fotografía ${index + 1}`}
                aria-pressed={currentIndex === index}
              >
                <Image
                  src={thumbnail}
                  alt={`${productName} miniatura ${index + 1}`}
                  fill
                  sizes="78px"
                  loading="lazy"
                  unoptimized={!canOptimizeProductImage(thumbnail)}
                  className={styles.thumbnailImage}
                />
              </button>
            );
          })}
        </div>
      )}

      {zoomOpen && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`Fotografías ampliadas de ${productName}`}
        >
          <button
            type="button"
            className={styles.close}
            onClick={() => setZoomOpen(false)}
            autoFocus
          >
            CERRAR ×
          </button>

          <div className={styles.lightboxImage}>
            <Image
              src={lightboxSource}
              alt={`${productName} ampliado`}
              fill
              sizes="100vw"
              unoptimized={!canOptimizeProductImage(lightboxSource)}
              priority
            />
          </div>

          {images.length > 1 && (
            <>
              <button
                type="button"
                className={`${styles.lightboxArrow} ${styles.lightboxPrevious}`}
                onClick={previousImage}
                aria-label="Fotografía anterior"
              >
                ‹
              </button>

              <button
                type="button"
                className={`${styles.lightboxArrow} ${styles.lightboxNext}`}
                onClick={nextImage}
                aria-label="Fotografía siguiente"
              >
                ›
              </button>
            </>
          )}

          <span className={styles.lightboxCounter}>
            {currentIndex + 1} / {images.length}
          </span>
        </div>
      )}
    </div>
  );
}
