import WholesalePriceNotice from "./WholesalePriceNotice";
import { LegalLinks } from "@/app/_legal/LegalPage";
import legalStyles from "@/app/_legal/legal.module.css";

import Link from "next/link";
import Form from "next/form";
import { connection } from "next/server";
import { getActiveCampaign } from "@/utils/store-campaigns";
import { Suspense } from "react";
import NovedadesInicio from "./NovedadesInicio";
import PortadaInteractiva from "./PortadaInteractiva";
import StoreMenu from "./StoreMenu";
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


const categoryLinks = [...collections.map(category => ({ ...category, image: "/colecciones/" + category.className + ".webp" })), { name: "Accesorios", href: "/catalogo?categoria=accesorios" }];

export default async function Home() {
  await connection();
  const campaign = await getActiveCampaign();
  const campaignHref = campaign ? "/catalogo?campana=" + encodeURIComponent(campaign.slug) : "/catalogo";
  return (
    <main className={styles.site} id="inicio">
      <div className={styles.announcement}>
        MODA MAYORISTA · GAMARRA · ENVÍOS A TODO EL PERÚ
      </div>

      <header className={styles.header}>
        <div className={styles.headerIdentity}>
          <Link href="/" className={styles.brand} aria-label="Prendas Anttonela, inicio">
            <span>PRENDAS</span>
            <strong>ANTTONELA</strong>
          </Link>
          <StoreMenu categories={categoryLinks} />
        </div>

        <Form action="/catalogo" role="search" aria-label="Buscar en Anttonela" className={styles.homeSearch} prefetch={false}>
          <input type="search" name="q" aria-label="Busca por código, prenda o tela"
            placeholder="Busca por código, prenda o tela" maxLength={100} required />
          <button type="submit"><span className={styles.searchIcon} aria-hidden="true" />Buscar</button>
        </Form>

        <div className={styles.headerTools}>
          <Link href="/mis-pedidos">Mis pedidos</Link>
          <Link href="/carrito">Mi carrito</Link>
        </div>

        <nav className={styles.navigation} aria-label="Categorías del catálogo">
          {categoryLinks.map(category => (
            <Link key={category.href} href={category.href}>{category.name}</Link>
          ))}
        </nav>
      </header>
      <WholesalePriceNotice />
      {campaign && (
        <aside className={styles.campaignNotice} aria-label="Campaña vigente">
          <div><h1 id="hero-title">{campaign.title}</h1>{campaign.notice && <p>{campaign.notice}</p>}</div>
          <Link href={campaignHref} prefetch={false}>Ver prendas de la campaña ↗</Link>
        </aside>
      )}

      <section className={styles.hero + " " + styles.refinedHero} aria-labelledby="hero-title">
        <div className={styles.heroContent}>
          {!campaign && <div className={styles.heroText}>
            <span className={styles.kicker}>COLECCIÓN ANTTONELA / 2026</span>

            <h1 id="hero-title">
              Moda que impulsa <em>tu negocio.</em>
            </h1>

            <p>
              Moda mayorista desde Gamarra. Elige tus prendas y cotiza con un asesor.
            </p>

            <Link href="/catalogo" className={styles.darkButton}>
              Ver catálogo mayorista
              <span aria-hidden="true">↗</span>
            </Link>

            <span className={styles.heroFootnote}>
              Mínimo 3 unidades por modelo · 12 por pedido
            </span>
          </div>}

          <PortadaInteractiva key={campaign?.slug} campaignVideo={campaign?.desktop_video} poster={campaign?.poster} />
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

      <Suspense fallback={null}><NovedadesInicio /></Suspense>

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
            <p>Lleva desde 3 prendas por modelo y completa un mínimo de 12 por pedido. Desde 12 del mismo modelo se aplica el precio publicado por prenda. De 3 a 11 del mismo modelo, se suman S/ 0.50 por prenda.</p>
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
