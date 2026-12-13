import Image from "next/image";
import Link from "next/link";
import { canOptimizeProductImage } from "@/utils/product-image";
import { MINIMO_POR_PEDIDO } from "@/utils/pricing";
import CollectionBannerPhotos from "./CollectionBannerPhotos";
import SubcategoryRail from "./SubcategoryRail";
import { categoryIcon } from "@/utils/category-icons";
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
      <CollectionBannerPhotos key={category.slug + photos.join("|")} photos={photos}
        title={headlines[category.slug] ?? category.name} category={category.name}
        exploreHref={links.length ? "#subcategorias" : "#prendas-del-catalogo"} />

      <ul className={styles.collectionBenefits} aria-label="Beneficios mayoristas">
        <li><BenefitIcon path="M3 7l9-4 9 4-9 4-9-4Zm0 5 9 4 9-4M3 17l9 4 9-4" /> Mínimo {MINIMO_POR_PEDIDO} prendas por pedido</li>
        <li><BenefitIcon path="M3 13 13 3h8v8L11 21l-8-8Zm14-6h.01" /> Precios por cantidad</li>
        <li><BenefitIcon path="M1 4h13v13H1zM14 8h4l4 4v5h-8M4 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z" /> Envíos a todo el Perú</li>
      </ul>
      {links.length > 0 && (
        <nav id="subcategorias" className={styles.categoryNavigation} aria-label={`Subcategorías de ${category.name}`}>
          <h2>Explora {category.name}</h2>
          <SubcategoryRail count={links.length}>{links.map(link => (
            <Link key={link.slug} href={link.href} aria-current={link.slug === active ? "page" : undefined}>
              {link.image && <Image src={link.image} alt="" fill sizes="(max-width: 640px) 55vw, 27vw"
                unoptimized={!link.image.startsWith("/") && !canOptimizeProductImage(link.image)} />}
              <span><i aria-hidden="true">{categoryIcon(link.slug)}</i> {link.name}</span>
            </Link>
          ))}</SubcategoryRail>
        </nav>
      )}
    </div>
  );
}

function BenefitIcon({ path }: { path: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}
