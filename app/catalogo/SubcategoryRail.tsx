"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./catalogo.module.css";

export default function SubcategoryRail({ children, count }: { children: ReactNode; count: number }) {
  const track = useRef<HTMLDivElement>(null);

  const frame = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  const move = useCallback((direction: number) => {
    const rail = track.current;
    const first = rail?.children[0];
    const second = rail?.children[1];
    if (!rail || !first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const end = rail.scrollWidth - rail.clientWidth;
    if (end <= 1) return;
    const next = direction > 0 && rail.scrollLeft >= end - 2 ? 0
      : direction < 0 && rail.scrollLeft <= 2 ? end : rail.scrollLeft + step * direction;
    rail.scrollTo({ left: next, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, []);

  useEffect(() => {
    if (paused || count < 2) return;
    const desktop = matchMedia("(min-width: 641px) and (hover: hover) and (pointer: fine)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      const container = frame.current;
      if (!container || !desktop.matches || reducedMotion.matches || document.hidden ||
        container.matches(":hover, :focus-within")) return;
      const bounds = container.getBoundingClientRect();
      if (bounds.top < window.innerHeight && bounds.bottom > 0) move(1);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [count, move, paused]);

  return (
    <div className={styles.subcategoryFrame} ref={frame}>
      <div id="subcategory-track" className={styles.subcategoryTrack} ref={track} data-multiple={count > 1}>
        {children}
      </div>
      {count > 1 && <div className={styles.subcategoryControls} role="group" aria-label="Recorrer subcategorías">
        <button type="button" aria-label="Subcategoría anterior" aria-controls="subcategory-track" onClick={() => move(-1)}>←</button>
        <button className={styles.subcategoryPlayback} type="button" onClick={() => setPaused(value => !value)}>
          {paused ? "Reanudar" : "Pausar"}
        </button>
        <button type="button" aria-label="Subcategoría siguiente" aria-controls="subcategory-track" onClick={() => move(1)}>→</button>
      </div>}
    </div>
  );
}
