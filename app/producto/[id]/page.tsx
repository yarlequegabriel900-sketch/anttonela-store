import { MINIMO_POR_CODIGO } from "@/utils/pricing";

import WholesalePriceNotice from "../../WholesalePriceNotice";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import ProductGallery from "./ProductGallery";
import AddToCart from "./AddToCart";
import styles from "./producto.module.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

import {
  consultarStockERP,
  normalizarCodigoERP,
} from "@/utils/erp-stock";
type Props = {
  searchParams: Promise<{ q?: string; categoria?: string; orden?: string; origen?: string }>;
  params: Promise<{
    id: string;
  }>;
};

export default async function ProductoPage({ params, searchParams }: Props) {
  const { id } = await params;

  const filtros = await searchParams;
  const regreso = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (["q", "categoria", "orden", "campana"].includes(clave) && typeof valor === "string") regreso.set(clave, valor);
  }
  const catalogoHref = regreso.size ? "/catalogo?" + regreso.toString() + "#prenda-" + encodeURIComponent(id) : "/catalogo";
  const supabase = await createClient();

  const { data: product, error } = await supabase
    .from("products")
    .select(`
      id,
      code,
      name,
      description,
      fabric,
      price_dozen,
      status,
      product_images (
        id,
        image_url,
        sort_order
      )
    `)
    .eq("id", id)
    .eq("status", "published")
    .single();

  if (error || !product) {
    notFound();
  }

  const stock = consultarStockERP([product.code]).then(items =>
    items.get(normalizarCodigoERP(product.code))
  );
  const images = [...(product.product_images || [])].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  return (
    <main className={styles.page}>
      <div className={styles.announcement}>
        PRENDAS ANTTONELA · MODA MAYORISTA · GAMARRA
      </div>

      <header className={styles.topbar}>
        <Link href="/" className={styles.brand}>
          <span>PRENDAS</span>
          <strong>ANTTONELA</strong>
        </Link>

        <nav
          className={styles.navigation}
          aria-label="Navegación principal"
        >
          <Link href="/">Inicio</Link>
          <Link href="/catalogo">Catálogo</Link>
          <Link href="/carrito">Mi carrito</Link>
        </nav>
      </header>
      <WholesalePriceNotice />

      <div className={styles.breadcrumb}>
        <Link href="/">INICIO</Link>
        <span>/</span>
        {filtros.origen === "inicio" ? (
          <Link href={"/#novedad-" + encodeURIComponent(id)}>VOLVER A RECIÉN LLEGADOS</Link>
        ) : <Link href={catalogoHref}>VOLVER AL CATÁLOGO</Link>}
        <span>/</span>
        <span>{product.code}</span>
      </div>

      <section className={styles.layout}>
        <div className={styles.galleryArea}>
          <ProductGallery
            images={images}
            productName={product.name}
          />
        </div>

        <div className={styles.infoArea}>
          <p className={styles.eyebrow}>
            THE ANTTONELA COLLECTION
          </p>

          <span className={styles.productCode}>
            REFERENCIA {product.code}
          </span>

          <h1 className={styles.productName}>
            {product.name}
          </h1>

          <div className={styles.divider} />

          <div>
            <span className={styles.priceLabel}>
              Precio por prenda desde 12 del mismo modelo
            </span>

            <strong className={styles.price}>
              S/ {Number(product.price_dozen).toFixed(2)}
            </strong>

            <span className={styles.priceNote}>
              Al llevar de {MINIMO_POR_CODIGO} a 11 del mismo modelo, se suman S/ 0.50 por prenda.
            </span>
          </div>

          <div className={styles.details}>
            <div className={styles.detail}>
              <span className={styles.detailLabel}>
                COMPOSICIÓN / TELA
              </span>
              <strong className={styles.detailValue}>
                {product.fabric || "Por definir"}
              </strong>
            </div>

            <div className={styles.detail}>
              <span className={styles.detailLabel}>
                DISPONIBILIDAD
              </span>
              <Suspense fallback={<strong className={styles.detailValue}>Consultando stock…</strong>}>
                <Disponibilidad stock={stock} />
              </Suspense>
            </div>
          </div>

          <div className={styles.description}>
            <span className={styles.descriptionLabel}>
              DESCRIPCIÓN DEL PRODUCTO
            </span>
            <p>
              {product.description ||
                "Consulta los detalles de esta prenda con nuestro equipo de ventas."}
            </p>
          </div>

        
          <Suspense fallback={<p className={styles.cartArea}>Comprobando disponibilidad para cotizar…</p>}>
            <CompraProducto stock={stock} producto={product} imagen={images[0]?.image_url ?? null} />
          </Suspense>
          <p className={styles.note}>
            PRENDAS ANTTONELA · Atención mayorista y coordinación
            de pedidos mediante nuestros canales comerciales.
          </p>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>PRENDAS ANTTONELA — MODA PARA EMPRENDER</span>
        <Link href={catalogoHref}>
          SEGUIR EXPLORANDO ↗
        </Link>
      </footer>
    </main>
  );
}

async function Disponibilidad({ stock }: { stock: Promise<number | undefined> }) {
  const cantidad = await stock;
  return <strong className={styles.detailValue}>
    {cantidad === undefined ? "Por confirmar" : cantidad === 0 ? "Agotado" :
      cantidad < MINIMO_POR_CODIGO ? "No disponible para mayorista" : cantidad + " unidades"}
  </strong>;
}

async function CompraProducto({ stock, producto, imagen }: {
  stock: Promise<number | undefined>;
  producto: { id: string; code: string; name: string; price_dozen: string | number };
  imagen: string | null;
}) {
  const cantidad = await stock;
  return <div className={styles.cartArea}>
    {cantidad !== undefined && cantidad >= MINIMO_POR_CODIGO ? (
      <AddToCart productId={producto.id} productCode={producto.code}
        productName={producto.name} priceDozen={Number(producto.price_dozen)}
        stockUnits={cantidad} availableStock={cantidad} imageUrl={imagen} />
    ) : (
      <p>{cantidad === undefined ? "Disponibilidad por confirmar" :
        cantidad === 0 ? "Producto agotado" : "No disponible para mayorista"}</p>
    )}
  </div>;
}