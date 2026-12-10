import { LegalLinks } from "@/app/_legal/LegalPage";
import legalStyles from "@/app/_legal/legal.module.css";

import Image from "next/image";
import Link from "next/link";
import styles from "./page.module.css";


const collections = [
  {
    number: "01",
    name: "Dama",
    description: "Estilo para cada ocasión",
    className: "dama",
    href: "/catalogo?categoria=dama",
  },
  {
    number: "02",
    name: "Varón",
    description: "Esenciales contemporáneos",
    className: "varon",
    href: "/catalogo?categoria=varon",
  },
  {
    number: "03",
    name: "Niña",
    description: "Comodidad y tendencia",
    className: "nina",
    href: "/catalogo?categoria=nina",
  },
  {
    number: "04",
    name: "Niño",
    description: "Diseños para todos los días",
    className: "nino",
    href: "/catalogo?categoria=nino",
  },
] as const;


export default function Home() {
  return (
    <main className={styles.site} id="inicio">
      <div className={styles.announcement}>
        MODA MAYORISTA · GAMARRA · ENVÍOS A TODO EL PERÚ
      </div>

      <header className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="Prendas Anttonela, inicio">
          <span>PRENDAS</span>
          <strong>ANTTONELA</strong>
        </Link>

        
<nav
  className={styles.navigation}
  aria-label="Navegación principal"
>
  <Link href="/">Inicio</Link>
  <Link href="/catalogo">Colecciones</Link>
  <Link href="/catalogo">Catálogo</Link>
  <Link href="/mis-pedidos">Mis pedidos</Link>
  <a href="#como-comprar">Cómo comprar</a>
</nav>


        <Link href="/catalogo" className={styles.headerAction}>
          Explorar <span aria-hidden="true">↗</span>
        </Link>
      </header>

      <section className={styles.storefront} id="colecciones" aria-labelledby="hero-title">
        <div className={styles.storefrontIntro}>
          <p className={styles.storefrontLocation}>Gamarra · Envíos a todo el Perú</p>
          <h1 id="hero-title">Moda mayorista para tu tienda</h1>
          <p>Elige tus modelos y cotiza con un asesor.</p>
          <ul className={styles.storefrontMinimums}>
            <li><strong>3 unidades</strong> por modelo</li>
            <li><strong>12 unidades</strong> por pedido</li>
          </ul>
          <Link href="/catalogo" className={styles.storefrontButton}>Ver catálogo mayorista →</Link>
        </div>
        <nav className={styles.storefrontCollections} aria-label="Comprar por colección">
          {collections.map((item, index) => (
            <Link key={item.name} href={item.href} className={styles.storefrontTile}>
              <Image
                src={"/colecciones/" + item.className + ".webp"}
                alt=""
                fill
                priority={index < 2}
                sizes="(max-width: 760px) 45vw, 25vw"
              />
              <span>{item.name} <span aria-hidden="true">↗</span></span>
            </Link>
          ))}
        </nav>
      </section>
      <section className={styles.wholesale} id="como-comprar">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.kicker}>COMPRA CON NOSOTROS</p>
            <h2>Comprar por mayor, más sencillo.</h2>
          </div>
        </div>

        <div className={styles.steps}>
          <div>
            <span>01 / DESCUBRE</span>
            <h3>Explora el catálogo</h3>
            <p>Conoce nuestros modelos, precios y detalles de cada prenda.</p>
          </div>

          <div>
            <span>02 / SELECCIONA</span>
            <h3>Prepara tu cotización</h3>
            <p>Agrega los productos y cantidades que necesita tu negocio.</p>
          </div>

          <div>
            <span>03 / COORDINA</span>
            <h3>Habla con un asesor</h3>
            <p>Envía tu cotización por WhatsApp y coordina tu compra.</p>
          </div>
        </div>

        <Link href="/catalogo" className={styles.darkButton}>
          EMPEZAR MI COTIZACIÓN <span aria-hidden="true">↗</span>
        </Link>
      </section>

      <footer className={styles.footer}>
        <div>
          <span>PRENDAS</span>
          <strong>ANTTONELA</strong>
        </div>
        <p>Moda mayorista desde Gamarra, Perú.</p>
        <Link href="/catalogo">EXPLORAR CATÁLOGO ↗</Link>
      </footer>
      <div className={legalStyles.footer}><LegalLinks /></div>
    </main>
  );
}
