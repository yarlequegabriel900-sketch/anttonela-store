"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./page.module.css";

export default function CampaignFeature({ children }: { children: ReactNode }) {
  const feature = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = feature.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!panel || motion.matches || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.15) return;
      observer.disconnect();
      if (motion.matches || panel.contains(document.activeElement)) return;
      panel.animate(
        [{ opacity: 0.42, transform: "translateY(14px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 440, easing: "ease-out" },
      );
    }, { threshold: 0.15 });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  return <section ref={feature} className={styles.editorial} aria-labelledby="editorial-title">{children}</section>;
}
