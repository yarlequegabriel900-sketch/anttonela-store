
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
  params: Promise<{
    id: string;
  }>;
};

export default async function ProductoPage({ params }: Props) {
  const { id } = await params;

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

  const { data: availableStockData, error: availableStockError } =
    await supabase.rpc("get_available_stock", {
      p_product_id: product.id,
    });

const stockERP = await consultarStockERP([product.code]);

const availableStock = stockERP.get(
  normalizarCodigoERP(product.code)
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

      <div className={styles.breadcrumb}>
        <Link href="/">INICIO</Link>
        <span>/</span>
        <Link href="/catalogo">CATÁLOGO</Link>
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
              Precio unitario mayorista
            </span>

            <strong className={styles.price}>
              S/ {Number(product.price_dozen).toFixed(2)}
            </strong>

            <span className={styles.priceNote}>
              Venta por mayor · Precio en soles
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
              <strong className={styles.detailValue}>
                
{availableStock === undefined
  ? "Por confirmar"
  : availableStock === 0
    ? "Agotado"
    : availableStock < 3
      ? "No disponible para mayorista"
      : `${availableStock} unidades`}

              </strong>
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

        
<div className={styles.cartArea}>
  {availableStock !== undefined && availableStock >= 3 ? (
    <AddToCart
      productId={product.id}
      productCode={product.code}
      productName={product.name}
      priceDozen={Number(product.price_dozen)}
      stockUnits={availableStock}
      availableStock={availableStock}
      imageUrl={images[0]?.image_url || null}
    />
  ) : (
    <div
      style={{
        background: "#241b15",
        color: "#ffffff",
        padding: "18px",
        textAlign: "center",
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: 2,
      }}
    >
      {availableStock === undefined
        ? "DISPONIBILIDAD POR CONFIRMAR"
        : availableStock === 0
          ? "PRODUCTO AGOTADO"
          : "NO DISPONIBLE PARA MAYORISTA"}
    </div>
  )}
</div>


          <p className={styles.note}>
            PRENDAS ANTTONELA · Atención mayorista y coordinación
            de pedidos mediante nuestros canales comerciales.
          </p>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>PRENDAS ANTTONELA — MODA PARA EMPRENDER</span>
        <Link href="/catalogo">
          SEGUIR EXPLORANDO ↗
        </Link>
      </footer>
    </main>
  );
}
