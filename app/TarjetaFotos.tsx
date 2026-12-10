"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import styles from "./tarjeta-fotos.module.css";

type Foto = { src: string; optimizar: boolean };

export default function TarjetaFotos({ id, href, nombre, fotos, sizes }: {
  id: string;
  href: string;
  nombre: string;
  fotos: Foto[];
  sizes: string;
}) {
  const [indice, setIndice] = useState(0);
  const foto = fotos[indice] ?? fotos[0];
  function cambiar(paso: number) {
    setIndice(actual => (actual + paso + fotos.length) % fotos.length);
  }

  return (
    <div id={id} className={styles.tarjeta}>
      <Link href={href} className={styles.foto} aria-label={"Ver " + nombre}>
        {foto ? (
          <Image src={foto.src} alt={nombre} fill sizes={sizes}
            loading="lazy" unoptimized={!foto.optimizar} />
        ) : <span className={styles.sinFoto}>Imagen próximamente</span>}
      </Link>
      {fotos.length > 1 && (
        <>
          <button type="button" className={styles.anterior}
            onClick={() => cambiar(-1)} aria-label={"Foto anterior de " + nombre}>‹</button>
          <button type="button" className={styles.siguiente}
            onClick={() => cambiar(1)} aria-label={"Siguiente foto de " + nombre}>›</button>
          <span className={styles.contador} role="status">{indice + 1} / {fotos.length}</span>
        </>
      )}
    </div>
  );
}
