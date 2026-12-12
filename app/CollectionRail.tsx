"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { collections } from "./store-collections";
import styles from "./page.module.css";

export default function CollectionRail() {
  const rail = useRef<HTMLDivElement>(null);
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

  function move(direction: number) {
    const track = rail.current;
    if (!track || track.children.length < 2) return;
    const [first, second] = Array.from(track.children, child => child.getBoundingClientRect().left);
    track.scrollBy({ left: direction * (second - first) });
  }

  return (
    <div>
      <div className={styles.collectionNavigation} role="group" aria-label="Desplazar colecciones">
        <button type="button" aria-label="Colecciones anteriores" aria-controls="collection-track"
          disabled={edges.start} onClick={() => move(-1)}>←</button>
        <button type="button" aria-label="Colecciones siguientes" aria-controls="collection-track"
          disabled={edges.end} onClick={() => move(1)}>→</button>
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
  );
}
