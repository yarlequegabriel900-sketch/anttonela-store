"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import type { CampaignSlide } from "@/utils/store-campaigns";
import styles from "./page.module.css";

export default function CampaignCarousel({ slides }: { slides: CampaignSlide[] }) {
  const [{ index, previous, direction }, setSlide] = useState({ index: 0, previous: -1, direction: 1 });
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const [canRotate, setCanRotate] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const videoDialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = slides.length;
  const campaignId = slides[index].id.split("/")[0];
  const campaign = slides.find(({ id }) => id === campaignId) ?? slides[0];

  useEffect(() => {
    const update = () => setCanRotate(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (count < 2 || !canRotate || paused || focused || showVideo) return;
    const timer = window.setTimeout(() => {
      setSlide({ index: (index + 1) % count, previous: index, direction: 1 });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [count, index, canRotate, paused, focused, showVideo]);

  function openVideo(url?: string) {
    const dialog = videoDialog.current;
    const video = player.current;
    if (!url || !dialog || !video) return;

    video.src = url;
    dialog.showModal();
    setShowVideo(true);
    void video.play().catch(() => {
      // The native play button remains available if autoplay is blocked.
    });
  }

  function closeVideo() {
    player.current?.pause();
    player.current?.removeAttribute("src");
    player.current?.load();
    setShowVideo(false);
  }

  function selectSlide(destination: number, direction: number) {
    setSlide(current => destination === current.index ? current : ({
      index: destination,
      previous: current.index,
      direction,
    }));
  }

  function move(step: number) {
    selectSlide((index + step + count) % count, step);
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
        data-rotate={Boolean(campaign.notice)} data-paused={paused || showVideo}>
        <h1>{campaign.title}</h1>
        {campaign.notice && <p>{campaign.notice}</p>}
      </div>
      <div className={styles.campaignFrame}>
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
              </div>
            </div>
          );
        })}
      </div>
        {count > 1 && (
          <>
            <button type="button" className={styles.campaignPrev} aria-label="Portada anterior" onClick={() => move(-1)}>‹</button>
            <button type="button" className={styles.campaignNext} aria-label="Portada siguiente" onClick={() => move(1)}>›</button>
          </>
        )}
      </div>
      {(count > 1 || campaign.notice || campaign.video) && (
        <div className={styles.campaignControls} role="group" aria-label="Controles del carrusel">
          {count > 1 && (
            <div className={styles.campaignDots} role="group" aria-label="Elegir portada">
              {slides.map((slide, position) => (
                <button key={slide.id} type="button" aria-label={slide.title + ", " + (position + 1) + " de " + count}
                  aria-current={position === index ? "true" : undefined}
                  onClick={() => selectSlide(position, position < index ? -1 : 1)} />
              ))}
            </div>
          )}
          {(count > 1 || campaign.notice) && (
            <button type="button" className={styles.campaignRotation} onClick={() => setPaused(!paused)}>
              {paused ? "Reanudar" : "Pausar"}
            </button>
          )}
          {campaign.video && (
            <button type="button" className={styles.campaignVideoToggle}
              aria-haspopup="dialog" onClick={() => openVideo(campaign.video)}>
              <span aria-hidden="true">▶</span> Ver video
            </button>
          )}
        </div>
      )}
      <dialog ref={videoDialog} className={styles.campaignVideoDialog}
        aria-label="Video de la campaña" onClose={closeVideo}>
        <button type="button" className={styles.campaignVideoClose}
          onClick={() => videoDialog.current?.close()}>
          Cerrar video
        </button>
        <video ref={player} controls playsInline aria-label="Video de la campaña" />
      </dialog>
    </section>
  );
}
