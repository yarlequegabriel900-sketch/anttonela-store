"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import type { Campaign } from "@/utils/store-campaigns";
import PortadaInteractiva from "./PortadaInteractiva";
import styles from "./page.module.css";

export default function CampaignCarousel({ campaigns }: { campaigns: Campaign[] }) {
  const [{ index, previous, direction }, setSlide] = useState({ index: 0, previous: -1, direction: 1 });
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [canRotate, setCanRotate] = useState(false);
  const [mobile, setMobile] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = campaigns.length;

  useEffect(() => {
    const screen = window.matchMedia("(max-width: 640px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateScreen = () => setMobile(screen.matches);
    updateScreen();
    screen.addEventListener("change", updateScreen);
    const update = () => setCanRotate(!motion.matches && !document.hidden);
    update();
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      screen.removeEventListener("change", updateScreen);
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (count < 2 || !canRotate || paused || hovered || focused) return;
    const timer = window.setTimeout(() => {
      setSlide({ index: (index + 1) % count, previous: index, direction: 1 });
    }, 8500);
    return () => window.clearTimeout(timer);
  }, [count, index, canRotate, paused, hovered, focused]);

  function move(step: number) {
    setSlide(current => ({
      index: (current.index + step + count) % count,
      previous: current.index,
      direction: step,
    }));
  }

  function swipe(event: TouchEvent) {
    const start = touch.current;
    const end = event.changedTouches[0];
    touch.current = null;
    if (!start || !end || count < 2) return;
    const dx = end.clientX - start.x;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(end.clientY - start.y)) {
      move(dx < 0 ? 1 : -1);
    }
  }

  return (
    <section className={styles.campaignCarousel} aria-label="Campañas vigentes"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}>
      <div className={styles.campaignTrack} data-direction={direction}
        onTouchStart={(event) => {
          const point = event.touches[0];
          touch.current = { x: point.clientX, y: point.clientY };
        }}
        onTouchEnd={swipe} onTouchCancel={() => { touch.current = null; }}>
        {campaigns.map((campaign, position) => {
          const active = position === index;
          const state = active ? (previous < 0 ? "initial" : "enter") : position === previous ? "exit" : "hidden";
          const Title = active ? "h1" : "h2";
          return (
            <div key={campaign.slug} className={styles.campaignSlide} data-state={state} inert={!active} aria-hidden={!active}>
              <div className={styles.campaignNotice}>
                <div>
                  <Title>{campaign.title}</Title>
                  {campaign.notice && <p>{campaign.notice}</p>}
                </div>
                <Link href={"/catalogo?campana=" + encodeURIComponent(campaign.slug)} prefetch={false}>
                  Ver prendas de la campaña ↗
                </Link>
              </div>
              <div className={styles.refinedHero + " " + styles.campaignMedia}
                style={{ backgroundImage: "url(" + JSON.stringify(campaign.poster) + ")" }}>
                {active && mobile && <PortadaInteractiva campaignVideo={campaign.desktop_video} poster={campaign.poster} />}
              </div>
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div className={styles.campaignControls} aria-label="Controles de campañas">
          <button type="button" aria-label="Campaña anterior" onClick={() => move(-1)}>←</button>
          <span aria-live={paused || focused ? "polite" : "off"}>{index + 1} / {count}</span>
          <button type="button" aria-label="Campaña siguiente" onClick={() => move(1)}>→</button>
          {canRotate && <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Reanudar" : "Pausar"}</button>}
        </div>
      )}
    </section>
  );
}
