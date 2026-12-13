import Image from "next/image";


import { canOptimizeProductImage } from "@/utils/product-image";
import { MINIMO_POR_PEDIDO } from "@/utils/pricing";
import styles from "./catalogo.module.css";

const headlines: Record<string, string> = {
  varon: "Esencia urbana.",
  dama: "Estilo en movimiento.",
  nino: "Listos para jugar.",
  nina: "Color para cada día.",
  accesorios: "Detalles que completan.",
};


export default function CollectionShowcase({ category, photo }: {
  category: { slug: string; name: string };
  photo?: string;
}) {
  return (
    <div className={styles.showcase}>
      <section className={styles.collectionBanner} data-photo={Boolean(photo)} aria-labelledby="collection-banner-title">
        <div className={styles.bannerCopy}>
          <p>COLECCIÓN 2026</p>
          <h1 id="collection-banner-title">{headlines[category.slug] ?? category.name}</h1>
          <p>Moda mayorista para impulsar tu negocio.</p>
          <a href="#prendas-del-catalogo">Explorar {category.name} <span aria-hidden="true">↓</span></a>
        </div>
        {photo && <div className={styles.bannerPhoto}>
          <Image src={photo} alt="" fill sizes="(max-width: 640px) 92vw, 40vw"
            unoptimized={!photo.startsWith("/") && !canOptimizeProductImage(photo)} />
        </div>}
      </section>

      <ul className={styles.collectionBenefits} aria-label="Beneficios mayoristas">
        <li><span aria-hidden="true">▤</span> Mínimo {MINIMO_POR_PEDIDO} prendas por pedido</li>
        <li><span aria-hidden="true">◇</span> Precios por cantidad</li>
        <li><span aria-hidden="true">↗</span> Envíos a todo el Perú</li>
      </ul>
    </div>
  );
}
