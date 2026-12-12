"use client";

import { cloneElement, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import styles from "./page.module.css";

type Card = ReactElement<{ id?: string; tabIndex?: number; "aria-hidden"?: boolean; "data-copy"?: boolean }>;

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
      if (touching.current || track.dataset.loop !== "true") return;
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
    };
  }, [count]);

  function move(direction: number) {
    const track = rail.current;
    if (!track || track.dataset.loop !== "true") return;
    const first = track.children[0];
    const second = track.children[1];
    track.scrollBy({ left: direction * (leftWithin(track, second) - leftWithin(track, first)) });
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
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loop, paused]);

  const copy = (side: string) => cards.map(card => cloneElement(card, {
    key: side + card.key, id: undefined, tabIndex: -1, "aria-hidden": true, "data-copy": true,
  }));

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
          onTouchStart={() => { touching.current = true; }} onTouchEnd={finishTouch} onTouchCancel={finishTouch}>
          {count > 1 && copy("before")}
          {cards}
          {count > 1 && copy("after")}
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
