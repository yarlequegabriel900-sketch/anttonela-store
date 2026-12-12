"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useRef, useState, type PointerEvent, type TouchEvent } from "react";
import styles from "./tarjeta-fotos.module.css";

type Foto = { src: string; optimizar: boolean };

export default function TarjetaFotos({ id, href, nombre, codigo, fotos, sizes }: {
  id: string;
  href: string;
  nombre: string;
  codigo: string;
  fotos: Foto[];
  sizes: string;
}) {
  const [{ indice, anterior }, setVista] = useState({ indice: 0, anterior: -1 });
  const [cargando, setCargando] = useState(false);
  const objetivo = useRef(0);
  const solicitud = useRef(0);
  const fotosEnCarga = useRef(new Map<string, Promise<void>>());
  const inicioTacto = useRef<{ x: number; y: number } | null>(null);
  const bloquearClicHasta = useRef(0);
  const foto = fotos[indice] ?? fotos[0];
  const fotoAnterior = fotos[anterior];

  function mostrarIndice(destino: number) {
    setVista(vista => vista.indice === destino ? vista : { indice: destino, anterior: vista.indice });
  }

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

  function mostrarVistaAlterna(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && fotos.length > 1) void mostrarFoto(1);
  }

  function volverAPortada(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    solicitud.current++;
    objetivo.current = 0;
    mostrarIndice(0);
    setCargando(false);
  }

  async function mostrarFoto(destino: number) {
    objetivo.current = destino;
    const turno = ++solicitud.current;
    setCargando(true);
    try {
      await preparar(destino);
      if (turno === solicitud.current) {
        mostrarIndice(destino);
        anticipar();
      }
    } catch {
      if (turno === solicitud.current) objetivo.current = indice;
    } finally {
      if (turno === solicitud.current) setCargando(false);
    }
  }

  function cambiar(paso: number) {
    return mostrarFoto((objetivo.current + paso + fotos.length) % fotos.length);
  }

  function terminarDeslizamiento(event: TouchEvent<HTMLAnchorElement>) {
    const inicio = inicioTacto.current;
    const fin = event.changedTouches[0];
    inicioTacto.current = null;
    if (!inicio || !fin || fotos.length < 2) return;

    const x = fin.clientX - inicio.x;
    const y = fin.clientY - inicio.y;
    if (Math.abs(x) < 36 || Math.abs(x) <= Math.abs(y) * 1.4) return;
    bloquearClicHasta.current = Date.now() + 450;
    void cambiar(x < 0 ? 1 : -1);
  }

  return (
    <div id={id} className={styles.tarjeta} onPointerEnter={mostrarVistaAlterna}
      onPointerLeave={volverAPortada} onFocus={anticipar}>
      <Link href={href} className={styles.foto} aria-label={"Ver " + nombre + ", modelo " + codigo}
        onTouchStart={(event) => {
          bloquearClicHasta.current = 0;
          const toque = event.touches[0];
          inicioTacto.current = event.touches.length === 1 ? { x: toque.clientX, y: toque.clientY } : null;
        }}
        onTouchEnd={terminarDeslizamiento}
        onTouchCancel={() => { inicioTacto.current = null; }}
        onClick={(event) => {
          if (event.detail > 0 && Date.now() < bloquearClicHasta.current) event.preventDefault();
        }}>
        {fotoAnterior && (
          <Image key={"anterior-" + anterior} className={styles.fotoAnterior}
            src={fotoAnterior.src} alt="" fill sizes={sizes}
            unoptimized={!fotoAnterior.optimizar} draggable={false} />
        )}
        {foto ? (
          <Image key={"actual-" + indice} className={fotoAnterior ? styles.fotoEntrante : undefined}
            src={foto.src} alt={nombre} fill sizes={sizes}
            loading={fotoAnterior ? "eager" : "lazy"} unoptimized={!foto.optimizar} draggable={false}
            onAnimationEnd={() => setVista(vista => vista.indice === indice ? { indice, anterior: -1 } : vista)} />
        ) : <span className={styles.sinFoto}>Imagen próximamente</span>}
        <span className={styles.codigo}>{codigo}</span>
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
