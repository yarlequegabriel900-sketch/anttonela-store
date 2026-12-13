import Image from "next/image";
import Link from "next/link";
import { MINIMO_POR_PEDIDO } from "@/utils/pricing";
import CollectionBannerPhotos from "./CollectionBannerPhotos";
import styles from "./catalogo.module.css";

const headlines: Record<string, string> = {
  varon: "Esencia urbana.",
  dama: "Estilo en movimiento.",
  nino: "Listos para jugar.",
  nina: "Color para cada día.",
  accesorios: "Detalles que completan.",
};

export default function CollectionShowcase({ category, photos, links, active }: {
  category: { slug: string; name: string };
  photos: string[];
  links: { slug: string; name: string; href: string; image?: string }[];
  active?: string;
}) {
  return (
    <div className={styles.showcase}>
      <section className={styles.collectionBanner} data-photo={photos.length > 0} aria-labelledby="collection-banner-title">
        <div className={styles.bannerCopy}>
          <p>COLECCIÓN 2026</p>
          <h1 id="collection-banner-title">{headlines[category.slug] ?? category.name}</h1>
          <p>Moda mayorista para impulsar tu negocio.</p>
          <a href={links.length ? "#subcategorias" : "#prendas-del-catalogo"}>Explorar {category.name} <span aria-hidden="true">↓</span></a>
        </div>
        {photos.length > 0 && <CollectionBannerPhotos key={photos.join("|")} photos={photos} />}
      </section>

      <ul className={styles.collectionBenefits} aria-label="Beneficios mayoristas">
        <li><span aria-hidden="true">▤</span> Mínimo {MINIMO_POR_PEDIDO} prendas por pedido</li>
        <li><span aria-hidden="true">◇</span> Precios por cantidad</li>
        <li><span aria-hidden="true">↗</span> Envíos a todo el Perú</li>
      </ul>
      {links.length > 0 && (
        <nav id="subcategorias" className={styles.categoryNavigation} aria-label={`Subcategorías de ${category.name}`}>
          <h2>Explora {category.name}</h2>
          <div>{links.map(link => (
            <Link key={link.slug} href={link.href} aria-current={link.slug === active ? "page" : undefined}>
              {link.image && <Image src={link.image} alt="" fill sizes="(max-width: 640px) 50vw, 20vw" />}
              <span>{link.name}</span>
            </Link>
          ))}</div>
        </nav>
      )}
    </div>
  );
}
