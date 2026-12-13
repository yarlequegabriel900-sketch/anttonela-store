import Link from "next/link";
import { LegalLinks } from "./_legal/LegalPage";
import styles from "./page.module.css";

export default function StoreFooter() {
  return (
    <footer className={styles.homeFooter}>
      <div>
        <Link href="/" className={styles.footerBrand}>Prendas Anttonela</Link>
        <p>Moda mayorista desde Gamarra, Perú.</p>
      </div>
      <section>
        <h2>Anttonela</h2>
        <nav aria-label="Sobre Anttonela">
          <Link href="/catalogo">Catálogo</Link>
          <Link href="/nuestra-historia">Nuestra historia</Link>
          <Link href="/nuestro-equipo">Nuestro equipo</Link>
        </nav>
      </section>
      <section>
        <h2>Ayuda</h2>
        <nav aria-label="Ayuda">
          <Link href="/mis-pedidos">Consultar mi pedido</Link>
          <Link href="/carrito">Cotizar con un asesor</Link>
          <Link href="/compra-mayorista">Guía de compra mayorista</Link>
        </nav>
      </section>
      <section>
        <h2>Legal</h2>
        <LegalLinks />
      </section>
    </footer>
  );
}
