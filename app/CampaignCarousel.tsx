"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import type { CampaignSlide } from "@/utils/store-campaigns";
import PortadaInteractiva from "./PortadaInteractiva";
import styles from "./page.module.css";

export default function CampaignCarousel({ slides }: { slides: CampaignSlide[] }) {
  const [{ index, previous, direction }, setSlide] = useState({ index: 0, previous: -1, direction: 1 });
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const [canRotate, setCanRotate] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = slides.length;
  const campaignId = slides[index].id.split("/")[0];
  const campaign = slides.find(({ id }) => id === campaignId) ?? slides[0];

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
    if (count < 2 || !canRotate || paused || focused) return;
    const timer = window.setTimeout(() => {
      setShowVideo(false);
      setSlide({ index: (index + 1) % count, previous: index, direction: 1 });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [count, index, canRotate, paused, focused]);

  function move(step: number) {
    setShowVideo(false);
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
    <section className={styles.campaignCarousel} aria-label="Campañas y prendas destacadas">
      <div key={campaign.id} className={styles.campaignHeadline}
        data-rotate={Boolean(campaign.notice)} data-paused={paused}>
        <h1>{campaign.title}</h1>
        {campaign.notice && <p>{campaign.notice}</p>}
      </div>
      <div className={styles.campaignTrack} data-direction={direction}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        onTouchStart={(event) => {
          const point = event.touches[0];
          touch.current = { x: point.clientX, y: point.clientY };
        }}
        onTouchEnd={swipe} onTouchCancel={() => { touch.current = null; }}>
        {slides.map((slide, position) => {
          const active = position === index;
          const state = active ? (previous < 0 ? "initial" : "enter") : position === previous ? "exit" : "hidden";
          const nearby = active || position === previous || position === (index + 1) % count || position === (index + count - 1) % count;
          const cover = Boolean(slide.video);
          return (
            <div key={slide.id} className={styles.campaignSlide} data-state={state} data-cover={cover} inert={!active} aria-hidden={!active}>
              <div className={styles.campaignNotice}>
                {!cover && <div>
                  <h2>{slide.title}</h2>
                  {slide.notice && <p>{slide.notice}</p>}
                </div>}
                <Link href={slide.href} prefetch={false}>
                  {slide.label} ↗
                </Link>
                {active && mobile && slide.video && (
                  <button type="button" className={styles.campaignVideoToggle}
                    onClick={() => setShowVideo(!showVideo)}>
                    {showVideo ? "Ver fotos" : "Ver video"}
                  </button>
                )}
              </div>
              <div className={styles.refinedHero + " " + styles.campaignMedia}
                style={nearby && !slide.photos ? { backgroundImage: "url(" + JSON.stringify(slide.poster) + ")" } : undefined}>
                {nearby && slide.photos && (
                  <div className={styles.campaignPhotos} data-multiple={slide.photos.length > 1}>
                    {slide.photos.map(photo => (
                      <div key={photo} data-main={photo === slide.poster} style={{ backgroundImage: "url(" + JSON.stringify(photo) + ")" }} />
                    ))}
                  </div>
                )}
                {active && mobile && showVideo && slide.video && <PortadaInteractiva campaignVideo={slide.video} poster={slide.poster} />}
              </div>
            </div>
          );
        })}
      </div>
      {(count > 1 || campaign.notice) && (
        <div className={styles.campaignControls} aria-label="Controles del carrusel">
          {count > 1 && <>
          <button type="button" aria-label="Portada anterior" onClick={() => move(-1)}>←</button>
          <span aria-live={paused || focused ? "polite" : "off"}>{index + 1} / {count}</span>
          <button type="button" aria-label="Portada siguiente" onClick={() => move(1)}>→</button>
          </>}
          {canRotate && <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Reanudar" : "Pausar"}</button>}
        </div>
      )}
    </section>
  );
}
