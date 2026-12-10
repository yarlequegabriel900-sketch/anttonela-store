"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import styles from "./page.module.css";

const escenas = [
  { foto: "portada", nombre: "Colección Anttonela" },
  { foto: "dama", nombre: "Dama" },
  { foto: "varon", nombre: "Varón" },
  { foto: "nina", nombre: "Niña" },
  { foto: "nino", nombre: "Niño" },
];

export default function PortadaInteractiva() {
  const [indice, setIndice] = useState(0);
  const [reproducir, setReproducir] = useState(false);
  const [imagenesListas, setImagenesListas] = useState<number[]>([0]);

  useEffect(() => {
    const preferencia = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sincronizar = () => setReproducir(!preferencia.matches);
    sincronizar();
    preferencia.addEventListener("change", sincronizar);
    return () => preferencia.removeEventListener("change", sincronizar);
  }, []);

  useEffect(() => {
    if (!reproducir) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden) setIndice(actual => (actual + 1) % escenas.length);
    }, 4200);
    const pausarAlSalir = () => {
      if (document.hidden) setReproducir(false);
    };
    document.addEventListener("visibilitychange", pausarAlSalir);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", pausarAlSalir);
    };
  }, [indice, reproducir]);

  function irA(paso: number) {
    setReproducir(false);
    setIndice(actual => (actual + paso + escenas.length) % escenas.length);
  }

  const visible = imagenesListas.includes(indice) ? indice : 0;

  return (
    <div className={styles.heroArt + " " + styles.portadaInteractiva} aria-label="Galería de la portada">
      {escenas.map((escena, i) => (
        <div key={escena.foto} className={styles.portadaEscena}
          data-visible={visible === i} data-colectiva={i === 0} aria-hidden={visible !== i}>
          <Image src={"/colecciones/" + escena.foto + ".webp"} alt={escena.nombre} fill
            sizes={i === 0 ? "100vw" : "(max-width: 640px) 100vw, 55vw"}
            priority={i === 0} onLoad={() => setImagenesListas(actual => actual.includes(i) ? actual : [...actual, i])} />
        </div>
      ))}
      <div className={styles.portadaMandos}>
        <button type="button" onClick={() => irA(-1)} aria-label="Foto anterior">‹</button>
        <span aria-live={reproducir ? "off" : "polite"}>{visible + 1} / {escenas.length}</span>
        <button type="button" onClick={() => irA(1)} aria-label="Foto siguiente">›</button>
        <button type="button" onClick={() => setReproducir(actual => !actual)}>
          {reproducir ? "Pausar" : "Reproducir"}
        </button>
      </div>
    </div>
  );
}
