import { MINIMO_POR_CODIGO } from "@/utils/pricing";
import WholesalePriceNotice from "./WholesalePriceNotice";
import { LegalLinks } from "@/app/_legal/LegalPage";
import legalStyles from "@/app/_legal/legal.module.css";

import Link from "next/link";
import { connection } from "next/server";
import { getActiveCampaign } from "@/utils/store-campaigns";
import { Suspense } from "react";
import NovedadesInicio from "./NovedadesInicio";
import PortadaInteractiva from "./PortadaInteractiva";
import StoreHeader from "./StoreHeader";
import { collections } from "./store-collections";
import styles from "./page.module.css";


export default async function Home() {
  await connection();
  const campaign = await getActiveCampaign();
  const campaignHref = campaign ? "/catalogo?campana=" + encodeURIComponent(campaign.slug) : "/catalogo";
  return (
    <main className={styles.site} id="inicio">
      <StoreHeader />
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
              Mínimo {MINIMO_POR_CODIGO} unidades por modelo · 12 por pedido
            </span>
          </div>}

          <PortadaInteractiva key={campaign?.slug} campaignVideo={campaign?.desktop_video} poster={campaign?.poster} />
        </div>

      </section>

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
