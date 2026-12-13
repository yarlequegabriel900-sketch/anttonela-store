"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./catalogo.module.css";

const AUTO_SLIDE_MS = 4000;
const MANUAL_SLIDE_MS = 750;

export default function SubcategoryRail({ children, count }: { children: ReactNode; count: number }) {
  const track = useRef<HTMLDivElement>(null);

  const animation = useRef(0);
  const frame = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  const stopSlide = useCallback(() => {
    cancelAnimationFrame(animation.current);
    if (track.current) delete track.current.dataset.sliding;
  }, []);

  const move = useCallback((direction: number, duration = MANUAL_SLIDE_MS) => {
    const rail = track.current;
    const first = rail?.children[0];
    const second = rail?.children[1];
    if (!rail || !first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const end = rail.scrollWidth - rail.clientWidth;
    if (end <= 1) return;
    const start = rail.scrollLeft;
    const next = direction > 0 && start >= end - 2 ? 0
      : direction < 0 && start <= 2 ? end
      : Math.max(0, Math.min(end, (Math.round(start / step) + direction) * step));
    stopSlide();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      rail.scrollTo({ left: next, behavior: "instant" });
      return;
    }

    rail.dataset.sliding = "true";
    const started = performance.now();
    function animate(now: number) {
      if (!rail) return;
      const progress = Math.min(1, (now - started) / duration);
      const eased = (1 - Math.cos(Math.PI * progress)) / 2;
      rail.scrollLeft = start + (next - start) * eased;
      if (progress < 1) animation.current = requestAnimationFrame(animate);
      else delete rail.dataset.sliding;
    }
    animation.current = requestAnimationFrame(animate);
  }, [stopSlide]);

  useEffect(() => stopSlide, [stopSlide]);

  useEffect(() => {
    if (paused || count < 2) return;
    const desktop = matchMedia("(min-width: 641px) and (hover: hover) and (pointer: fine)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      const container = frame.current;
      if (!container || !desktop.matches || reducedMotion.matches || document.hidden ||
        container.matches(":hover, :focus-within")) return;
      const bounds = container.getBoundingClientRect();
      if (bounds.top < window.innerHeight && bounds.bottom > 0) move(1, AUTO_SLIDE_MS);
    }, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count, move, paused]);

  return (
    <div className={styles.subcategoryFrame} ref={frame}>
      <div id="subcategory-track" className={styles.subcategoryTrack} ref={track}
        onPointerDown={stopSlide} onWheel={stopSlide}>
        {children}
      </div>
      {count > 1 && <div className={styles.subcategoryControls} role="group" aria-label="Recorrer subcategorías">
        <button type="button" aria-label="Subcategoría anterior" aria-controls="subcategory-track" onClick={() => move(-1)}>←</button>
        <button className={styles.subcategoryPlayback} type="button" onClick={() => { stopSlide(); setPaused(value => !value); }}>
          {paused ? "Reanudar" : "Pausar"}
        </button>
        <button type="button" aria-label="Subcategoría siguiente" aria-controls="subcategory-track" onClick={() => move(1)}>→</button>
      </div>}
    </div>
  );
}
