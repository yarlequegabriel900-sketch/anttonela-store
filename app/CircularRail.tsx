"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./page.module.css";

const ROTATION_MS = 4000;
const SLIDE_MS = 1050;

type Card = { href: string; name: string } & (
  { photoClass: string } | { id: string; image?: string; unoptimized: boolean; code?: string; price?: string }
);

function leftWithin(track: HTMLDivElement, card: Element) {
  return card.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft;
}

export default function CircularRail({ id, label, className, cards }: {
  id: string;
  label: string;
  className: string;
  cards: Card[];
}) {
  const frame = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const touching = useRef(false);
  const slide = useRef(0);

  function stopSlide() {
    cancelAnimationFrame(slide.current);
    slide.current = 0;
    if (rail.current) delete rail.current.dataset.sliding;
  }
  const scrollFinished = useRef<() => void>(() => {});
  const [paused, setPaused] = useState(false);
  const [loop, setLoop] = useState(false);
  const count = cards.length;

  useLayoutEffect(() => {
    const track = rail.current;
    if (!track || count < 2) return;
    const first = track.children[count];
    const last = track.children[2 * count - 1];
    let settleTimer: number | undefined;

    const measure = () => {
      const width = last.getBoundingClientRect().right - first.getBoundingClientRect().left;
      const enabled = width > track.clientWidth + 1;
      const wasEnabled = track.dataset.loop === "true";
      track.dataset.loop = String(enabled);
      setLoop(enabled);
      if (enabled && !wasEnabled) {
        const target = Array.from(track.children).slice(count, count * 2)
          .find(card => card.id && "#" + encodeURIComponent(card.id) === window.location.hash);
        track.scrollTo({ left: leftWithin(track, target ?? first), behavior: "instant" });
      }
    };

    const normalize = () => {
      if (touching.current || slide.current || track.dataset.loop !== "true") return;
      const firstPosition = leftWithin(track, first);
      const span = leftWithin(track, track.children[count * 2]) - firstPosition;
      if (span <= 0) return;
      const position = track.scrollLeft;
      if (position < firstPosition - 1) {
        track.scrollTo({ left: position + span, behavior: "instant" });
      } else if (position >= firstPosition + span - 1) {
        track.scrollTo({ left: position - span, behavior: "instant" });
      }
    };
    const settle = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(normalize, 140);
    };
    scrollFinished.current = settle;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    track.addEventListener("scroll", settle, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      window.clearTimeout(settleTimer);
      track.removeEventListener("scroll", settle);
      stopSlide();
    };
  }, [count]);

  function move(direction: number) {
    const track = rail.current;
    if (!track || track.dataset.loop !== "true") return;
    const first = track.children[0];
    const second = track.children[1];
    const left = direction * (leftWithin(track, second) - leftWithin(track, first));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      track.scrollBy({ left, behavior: "instant" });
      return;
    }
    if (slide.current) return;
    const start = track.scrollLeft;
    const step = Math.abs(left);
    if (step < 1) return;
    const origin = leftWithin(track, first);
    const target = origin + (Math.round((start - origin) / step) + direction) * step;
    const started = performance.now();
    track.dataset.sliding = "true";
    const animate = (now: number) => {
      const progress = Math.min(1, (now - started) / SLIDE_MS);
      const eased = (1 - Math.cos(Math.PI * progress)) / 2;
      track.scrollTo({ left: start + (target - start) * eased, behavior: "instant" });
      if (progress < 1) slide.current = requestAnimationFrame(animate);
      else {
        stopSlide();
        scrollFinished.current();
      }
    };
    slide.current = requestAnimationFrame(animate);
  }

  useEffect(() => {
    if (!loop || paused) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hover = window.matchMedia("(hover: hover)");
    const timer = window.setInterval(() => {
      const container = frame.current;
      if (!container || document.hidden || reducedMotion.matches || touching.current ||
        container.matches(":focus-within") || (hover.matches && container.matches(":hover"))) return;
      const { top, bottom } = container.getBoundingClientRect();
      if (top < window.innerHeight && bottom > 0) move(1);
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [loop, paused]);

  function renderCards(group: "before" | "original" | "after") {
    const copy = group !== "original";
    return cards.map(card => (
      <Link key={group + card.href} href={card.href}
        id={!copy && "id" in card ? card.id : undefined}
        tabIndex={copy ? -1 : undefined} aria-hidden={copy || undefined} data-copy={copy || undefined}
        className={"photoClass" in card ? styles.collectionCard : card.price ? styles.recentCard : styles.collectionCard}
        aria-label={"photoClass" in card || card.price ? undefined : "Ver " + card.name}>
        {"photoClass" in card ? (
          <>
            <span aria-hidden="true" className={styles.collectionPhoto + " " + card.photoClass} />
            <h3>{card.name}</h3>
            <span aria-hidden="true" className={styles.collectionArrow}>↗</span>
          </>
        ) : (
          <>
            <span className={card.price ? styles.recentPhoto : styles.collectionPhoto}>
              {card.image && <Image src={card.image} alt="" fill
                sizes="(max-width: 640px) 72vw, (max-width: 1000px) 30vw, 22vw"
                loading="lazy" unoptimized={card.unoptimized} />}
            </span>
            {card.price ? (
              <span className={styles.recentDetails}>
                <small>{card.code}</small>
                <span>{card.name}</span>
                <strong>S/ {card.price}</strong>
                <small>Por prenda desde 12 del mismo modelo</small>
              </span>
            ) : <h3>{card.name}</h3>}
          </>
        )}
      </Link>
    ));
  }

  function finishTouch() {
    touching.current = false;
    scrollFinished.current();
  }

  return (
    <>
      <div className={styles.collectionFrame} ref={frame}>
        {loop && (
          <div className={styles.collectionNavigation} role="group" aria-label={"Recorrer " + label}>
            <button type="button" aria-label={"Anterior en " + label} aria-controls={id} onClick={() => move(-1)}>←</button>
            <button type="button" aria-label={"Siguiente en " + label} aria-controls={id} onClick={() => move(1)}>→</button>
          </div>
        )}
        <div id={id} className={className + " " + styles.circularTrack} ref={rail}
          onTouchStart={() => { touching.current = true; stopSlide(); }}
          onTouchEnd={finishTouch} onTouchCancel={finishTouch} onWheel={stopSlide}>
          {count > 1 && renderCards("before")}
          {renderCards("original")}
          {count > 1 && renderCards("after")}
        </div>
      </div>
      {loop && (
        <div className={styles.collectionPlayback}>
          <button type="button" onClick={() => setPaused(value => !value)}>
            {(paused ? "Reanudar " : "Pausar ") + label}
          </button>
        </div>
      )}
    </>
  );
}
