"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { collections } from "./store-collections";
import styles from "./page.module.css";

function move(track: HTMLDivElement, direction: number) {
  const first = track.children[0];
  const second = track.children[1];
  if (!first || !second) return;
  const distance = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
  track.scrollBy({ left: direction * distance });
}

export default function CollectionRail() {
  const frame = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const track = rail.current;
    if (!track) return;

    const update = () => {
      const start = track.scrollLeft <= 1;
      const end = track.scrollWidth - track.clientWidth - track.scrollLeft <= 1;
      setEdges(current => current.start === start && current.end === end ? current : { start, end });
    };

    const observer = new ResizeObserver(update);
    observer.observe(track);
    track.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    const track = rail.current;
    const container = frame.current;
    if (!track || !container || paused) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let direction = 1;
    const timer = window.setInterval(() => {
      const { top, bottom } = track.getBoundingClientRect();
      if (document.hidden || reducedMotion.matches || top >= window.innerHeight || bottom <= 0 ||
        container.matches(":hover, :focus-within")) return;
      const end = track.scrollWidth - track.clientWidth;
      if (end <= 1) return;
      if (track.scrollLeft <= 1) direction = 1;
      else if (track.scrollLeft >= end - 1) direction = -1;
      move(track, direction);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <>
      <div className={styles.collectionFrame} ref={frame}>
        <div className={styles.collectionNavigation} role="group" aria-label="Desplazar colecciones">
          <button type="button" aria-label="Colecciones anteriores" aria-controls="collection-track"
            disabled={edges.start} onClick={() => rail.current && move(rail.current, -1)}>←</button>
          <button type="button" aria-label="Colecciones siguientes" aria-controls="collection-track"
            disabled={edges.end} onClick={() => rail.current && move(rail.current, 1)}>→</button>
        </div>
        <div className={styles.collectionGrid} id="collection-track" ref={rail}>
          {collections.map(item => (
            <Link key={item.name} href={item.href} className={styles.collectionCard}>
              <span aria-hidden="true" className={`${styles.collectionPhoto} ${styles[item.className]}`} />
              <h3>{item.name}</h3>
              <span aria-hidden="true" className={styles.collectionArrow}>↗</span>
            </Link>
          ))}
        </div>
      </div>
      <div className={styles.collectionPlayback}>
        <button type="button" onClick={() => setPaused(value => !value)}>
          {paused ? "Reanudar colecciones" : "Pausar colecciones"}
        </button>
      </div>
    </>
  );
}
