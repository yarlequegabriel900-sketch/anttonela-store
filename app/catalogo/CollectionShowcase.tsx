import Image from "next/image";
import Link from "next/link";
import { categoryIcon } from "@/utils/category-icons";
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

type Entry = { slug: string; name: string; href: string; photo?: string };

export default function CollectionShowcase({ category, photo, entries, active }: {
  category: { slug: string; name: string };
  photo?: string;
  entries: Entry[];
  active?: string;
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

      {entries.length > 0 && (
        <nav className={styles.collectionCategories} aria-labelledby="subcategory-heading">
          <h2 id="subcategory-heading">Categorías {category.name}</h2>
          <p>Explora nuestras líneas de productos para {category.name.toLocaleLowerCase("es-PE")}.</p>
          <div className={styles.subcategoryCards}>
            {entries.map(entry => (
              <Link key={entry.slug} href={entry.href} aria-current={active === entry.slug ? "page" : undefined}
                className={styles.subcategoryCard}>
                <div className={styles.subcategoryPhoto}>
                  {entry.photo ? <Image src={entry.photo} alt="" fill sizes="(max-width: 640px) 44vw, (max-width: 1000px) 30vw, 16vw"
                    unoptimized={!entry.photo.startsWith("/") && !canOptimizeProductImage(entry.photo)} />
                    : <span aria-hidden="true">{categoryIcon(entry.slug)}</span>}
                </div>
                <span className={styles.subcategoryCaption}>
                  <span aria-hidden="true">{categoryIcon(entry.slug)}</span>{entry.name}<span aria-hidden="true">↗</span>
                </span>
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
