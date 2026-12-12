import type { Metadata } from "next";
import Link from "next/link";
import StoreHeader from "../StoreHeader";
import StoreFooter from "../StoreFooter";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Nuestro equipo | Prendas Anttonela" };

export default function NuestroEquipo() {
  return (
    <main className={styles.site}>
      <StoreHeader />
      <section className={styles.aboutAnttonela} aria-labelledby="equipo-titulo">
        <Link href="/" className={styles.aboutBack}>← Volver al inicio</Link>
        <h1 id="equipo-titulo">Nuestro equipo</h1>
        <div className={styles.anttonelaTeamRoles}>
          <div>
            <h2>Asesoría mayorista</h2>
            <p>Te ayuda a elegir modelos y resolver dudas sobre cantidades y precios.</p>
          </div>
          <div>
            <h2>Atención de pedidos</h2>
            <p>Te orienta al enviar tu cotización y coordinar la compra.</p>
          </div>
        </div>
        <Link href="/#como-comprar" className={styles.textLink}>Cómo comprar ↗</Link>
      </section>
      <StoreFooter />
    </main>
  );
}
