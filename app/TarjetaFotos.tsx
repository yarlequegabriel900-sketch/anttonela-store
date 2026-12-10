"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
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
  const [cargando, setCargando] = useState(false);
  const objetivo = useRef(0);
  const solicitud = useRef(0);
  const fotosEnCarga = useRef(new Map<string, Promise<void>>());
  const foto = fotos[indice] ?? fotos[0];

  function preparar(posicion: number) {
    const imagen = fotos[posicion];
    if (!imagen) return Promise.resolve();
    const previa = fotosEnCarga.current.get(imagen.src);
    if (previa) return previa;
    const { props } = getImageProps({
      src: imagen.src, alt: "", fill: true, sizes, unoptimized: !imagen.optimizar,
    });
    const elemento = new window.Image();
    elemento.sizes = props.sizes ?? sizes;
    elemento.srcset = props.srcSet ?? "";
    elemento.src = props.src;
    const carga = elemento.decode();
    fotosEnCarga.current.set(imagen.src, carga);
    void carga.catch(() => fotosEnCarga.current.delete(imagen.src));
    return carga;
  }

  function anticipar() {
    if (fotos.length > 1) void preparar((objetivo.current + 1) % fotos.length).catch(() => {});
  }

  async function cambiar(paso: number) {
    const destino = (objetivo.current + paso + fotos.length) % fotos.length;
    objetivo.current = destino;
    const turno = ++solicitud.current;
    setCargando(true);
    try {
      await preparar(destino);
      if (turno === solicitud.current) {
        setIndice(destino);
        anticipar();
      }
    } catch {
      if (turno === solicitud.current) objetivo.current = indice;
    } finally {
      if (turno === solicitud.current) setCargando(false);
    }
  }

  return (
    <div id={id} className={styles.tarjeta} onPointerEnter={anticipar} onFocus={anticipar}>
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
          <span className={styles.contador} role="status">
            {cargando ? "Cargando…" : (indice + 1) + " / " + fotos.length}
          </span>
        </>
      )}
    </div>
  );
}
