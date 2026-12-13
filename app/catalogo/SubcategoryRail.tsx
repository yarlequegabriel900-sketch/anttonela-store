"use client";

import { useRef, type ReactNode } from "react";
import styles from "./catalogo.module.css";

export default function SubcategoryRail({ children, count }: { children: ReactNode; count: number }) {
  const track = useRef<HTMLDivElement>(null);

  function move(direction: number) {
    const rail = track.current;
    const first = rail?.children[0];
    const second = rail?.children[1];
    if (!rail || !first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const end = rail.scrollWidth - rail.clientWidth;
    const next = direction > 0 && rail.scrollLeft >= end - 2 ? 0
      : direction < 0 && rail.scrollLeft <= 2 ? end : rail.scrollLeft + step * direction;
    rail.scrollTo({ left: next, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return (
    <div className={styles.subcategoryFrame}>
      <div id="subcategory-track" className={styles.subcategoryTrack} ref={track} data-multiple={count > 1}>
        {children}
      </div>
      {count > 1 && <div className={styles.subcategoryControls} role="group" aria-label="Recorrer subcategorías">
        <button type="button" aria-label="Subcategoría anterior" aria-controls="subcategory-track" onClick={() => move(-1)}>←</button>
        <button type="button" aria-label="Subcategoría siguiente" aria-controls="subcategory-track" onClick={() => move(1)}>→</button>
      </div>}
    </div>
  );
}
