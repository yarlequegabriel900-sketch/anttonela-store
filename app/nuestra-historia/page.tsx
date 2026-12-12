import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import StoreHeader from "../StoreHeader";
import StoreFooter from "../StoreFooter";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Nuestra historia | Prendas Anttonela" };

export default function NuestraHistoria() {
  return (
    <main className={styles.site}>
      <StoreHeader />
      <section className={styles.aboutAnttonela} aria-labelledby="historia-titulo">
        <Link href="/" className={styles.aboutBack}>← Volver al inicio</Link>
        <div className={styles.anttonelaStory}>
          <div>
            <p className={styles.anttonelaEyebrow}>Prendas Anttonela · Gamarra</p>
            <h1 id="historia-titulo">Nuestra historia</h1>
            <p>Desde Gamarra, acercamos la moda mayorista a quienes venden ropa en todo el Perú. Reunimos prendas para toda la familia y te acompañamos desde la elección de los modelos hasta la coordinación de tu pedido.</p>
            <Link href="/catalogo" className={styles.textLink}>Conoce nuestras prendas ↗</Link>
          </div>
          <div className={styles.anttonelaStoryPhoto}>
            <Image src="/colecciones/dama.webp" alt="Una prenda de la colección Dama de Anttonela"
              fill sizes="(max-width: 700px) 90vw, 35vw" />
          </div>
        </div>
      </section>
      <StoreFooter />
    </main>
  );
}
