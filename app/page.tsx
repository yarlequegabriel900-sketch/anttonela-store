import { LegalLinks } from "@/app/_legal/LegalPage";
import legalStyles from "@/app/_legal/legal.module.css";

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

      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroContent}>
          <div className={styles.heroText}>
            <span className={styles.kicker}>COLECCIÓN ANTTONELA / 2026</span>

            <h1 id="hero-title">
              Moda que
              <br />
              impulsa
              <br />
              <em>tu negocio.</em>
            </h1>

            <p>
              Descubre prendas seleccionadas para tu tienda.
              Diseños actuales, variedad y atención mayorista
              desde Gamarra para todo el Perú.
            </p>

            <Link href="/catalogo" className={styles.darkButton}>
              DESCUBRIR COLECCIÓN
              <span aria-hidden="true">↗</span>
            </Link>

            <span className={styles.heroFootnote}>
              PRENDAS ANTTONELA — MODA PARA EMPRENDER
            </span>
          </div>

          <div className={styles.heroArt} aria-label="Presentación editorial Anttonela">
            <div className={styles.artCircle} />
            <div className={styles.artPanel}>
              <span className={styles.artTop}>ANTTONELA / EST. EN GAMARRA</span>
              <div className={styles.artHeadline}>
                <span>STYLE</span>
                <em>FOR</em>
                <span>EVERYONE.</span>
              </div>
              <span className={styles.artBottom}>THE WHOLESALE EDITION</span>
            </div>
            <span className={styles.artIndex}>EDITORIAL Nº 01</span>
          </div>
        </div>

        <div className={styles.heroBottom}>
          <span>DISEÑO · VARIEDAD · ESTILO</span>
          <a href="#colecciones">EXPLORAR CATEGORÍAS ↓</a>
        </div>
      </section>

      <section className={styles.collections} id="colecciones">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.kicker}>EXPLORA ANTTONELA</p>
            <h2>Nuestras colecciones</h2>
          </div>
          <Link href="/catalogo" className={styles.textLink}>
            VER TODO EL CATÁLOGO ↗
          </Link>
        </div>

        <div className={styles.collectionGrid}>

{collections.map((item) => (
  <Link
    key={item.name}
    href={item.href}
    className={`${styles.collectionCard} ${styles[item.className]}`}
  >

              <div className={styles.collectionCardTop}>
                <span>ANTTONELA / {item.number}</span>
                <span aria-hidden="true">↗</span>
              </div>
              <div className={styles.collectionCardBottom}>
                <span>{item.description}</span>
                <h3>{item.name}</h3>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.statement}>
        <span className={styles.kicker}>NUESTRA FILOSOFÍA</span>
        <p>
          Más que prendas.
          <br />
          <em>Oportunidades para crecer.</em>
        </p>
        <span>
          MODA MAYORISTA CON IDENTIDAD PROPIA.
        </span>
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
