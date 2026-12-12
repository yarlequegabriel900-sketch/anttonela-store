import { MINIMO_POR_CODIGO } from "@/utils/pricing";
import WholesalePriceNotice from "./WholesalePriceNotice";
import { LegalLinks } from "@/app/_legal/LegalPage";

import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { getActiveCampaigns, getCampaignSlides } from "@/utils/store-campaigns";
import { Suspense } from "react";
import NovedadesInicio from "./NovedadesInicio";
import CampaignCarousel from "./CampaignCarousel";
import PortadaInteractiva from "./PortadaInteractiva";
import StoreHeader from "./StoreHeader";
import { collections } from "./store-collections";
import styles from "./page.module.css";


export default async function Home() {
  await connection();
  const slides = await getCampaignSlides(await getActiveCampaigns());
  const campaign = slides[0];
  return (
    <main className={styles.site} id="inicio">
      <StoreHeader />
      <WholesalePriceNotice />
      {slides.length > 0 ? <CampaignCarousel key={slides.map(({ id }) => id).join(",")} slides={slides} /> : (
      <section className={styles.hero + " " + styles.refinedHero} aria-labelledby="hero-title">
        <div className={styles.heroContent}>
          <div className={styles.heroText}>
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
              Mínimo {MINIMO_POR_CODIGO} unidades por modelo · 12 por pedido
            </span>
          </div>

          <PortadaInteractiva />
        </div>

      </section>
      )}

      <section className={styles.collections} id="colecciones">
        <div className={styles.sectionHeading}>
          <h2>Nuestras colecciones</h2>
          <Link href="/catalogo" className={styles.textLink}>
            VER TODO EL CATÁLOGO ↗
          </Link>
        </div>

        <div className={styles.collectionGrid}>
          {collections.map(item => (
            <Link key={item.name} href={item.href} className={styles.collectionCard}>
              <span aria-hidden="true" className={`${styles.collectionPhoto} ${styles[item.className]}`} />
              <h3>{item.name}</h3>
              <span aria-hidden="true" className={styles.collectionArrow}>↗</span>
            </Link>
          ))}
        </div>
      </section>

      {campaign && (
        <section className={styles.editorial} aria-labelledby="editorial-title">
          <div className={styles.editorialCopy}>
            <h2 id="editorial-title">{campaign.title}</h2>
            <Link href={campaign.href} className={styles.darkButton}>
              Ver colección <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className={styles.editorialPhotos} data-pair={Boolean(campaign.photos?.[0])}>
            <div className={styles.editorialPhoto}>
              <Image src={campaign.poster} alt="" fill unoptimized sizes="(max-width: 700px) 70vw, 42vw" />
            </div>
            {campaign.photos?.[0] && (
              <div className={styles.editorialPhoto}>
                <Image src={campaign.photos[0]} alt="" fill unoptimized sizes="(max-width: 700px) 35vw, 22vw" />
              </div>
            )}
          </div>
        </section>
      )}

      <Suspense fallback={null}><NovedadesInicio /></Suspense>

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
            <p>Lleva desde {MINIMO_POR_CODIGO} prendas por modelo y completa un mínimo de 12 por pedido. Desde 12 del mismo modelo se aplica el precio publicado por prenda. De {MINIMO_POR_CODIGO} a 11 del mismo modelo, se suman S/ 0.50 por prenda.</p>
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

      <nav className={styles.homeServices} aria-label="Ayuda para comprar">
        <Link href="#como-comprar">Cómo comprar <span aria-hidden="true">↗</span></Link>
        <Link href="/mis-pedidos">Consultar mi pedido <span aria-hidden="true">↗</span></Link>
        <Link href="/carrito">Cotizar con un asesor <span aria-hidden="true">↗</span></Link>
      </nav>

      <footer className={styles.homeFooter}>
        <div>
          <Link href="/" className={styles.footerBrand}>Prendas Anttonela</Link>
          <p>Moda mayorista desde Gamarra, Perú.</p>
        </div>
        <nav aria-label="Explorar la tienda">
          <Link href="/catalogo">Catálogo</Link>
          <Link href="/mis-pedidos">Mis pedidos</Link>
        </nav>
        <LegalLinks />
      </footer>
    </main>
  );
}
