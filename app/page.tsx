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
import CollectionRail from "./CollectionRail";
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

      <section className={styles.collections} id="colecciones" aria-labelledby="collections-title">
        <div className={styles.sectionHeading}>
          <h2 id="collections-title">Nuestras <em>colecciones</em></h2>
          <Link href="/catalogo" className={styles.textLink}>
            VER TODO EL CATÁLOGO ↗
          </Link>
        </div>

        <CollectionRail />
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

      <section className={styles.aboutAnttonela} aria-label="Conoce Anttonela">
        <div id="nuestra-historia" className={styles.anttonelaStory}>
          <div>
            <p className={styles.anttonelaEyebrow}>Prendas Anttonela · Gamarra</p>
            <h2>Nuestra historia</h2>
            <p>Desde Gamarra, acercamos la moda mayorista a quienes venden ropa en todo el Perú. Reunimos prendas para toda la familia y te acompañamos desde la elección de los modelos hasta la coordinación de tu pedido.</p>
            <Link href="/catalogo" className={styles.textLink}>Conoce nuestras prendas ↗</Link>
          </div>
          <div className={styles.anttonelaStoryPhoto}>
            <Image src="/colecciones/dama.webp" alt="Una prenda de la colección Dama de Anttonela"
              fill sizes="(max-width: 700px) 90vw, 35vw" />
          </div>
        </div>
        <div id="nuestro-equipo" className={styles.anttonelaTeam}>
          <h2>Nuestro equipo</h2>
          <div className={styles.anttonelaTeamRoles}>
            <div>
              <h3>Asesoría mayorista</h3>
              <p>Te ayuda a elegir modelos y resolver dudas sobre cantidades y precios.</p>
            </div>
            <div>
              <h3>Atención de pedidos</h3>
              <p>Te orienta al enviar tu cotización y coordinar la compra.</p>
            </div>
          </div>
          <Link href="#como-comprar" className={styles.textLink}>Cómo comprar ↗</Link>
        </div>
      </section>

      <footer className={styles.homeFooter}>
        <div>
          <Link href="/" className={styles.footerBrand}>Prendas Anttonela</Link>
          <p>Moda mayorista desde Gamarra, Perú.</p>
        </div>
        <nav aria-label="Explorar la tienda">
          <Link href="/catalogo">Catálogo</Link>
          <Link href="/mis-pedidos">Mis pedidos</Link>
          <Link href="#nuestra-historia">Nuestra historia</Link>
          <Link href="#nuestro-equipo">Nuestro equipo</Link>
        </nav>
        <LegalLinks />
      </footer>
    </main>
  );
}
