import { LegalLinks } from "@/app/_legal/LegalPage";
import legalStyles from "@/app/_legal/legal.module.css";

import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import Image from "next/image";
import Link from "next/link";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import { consultarStockERP, normalizarCodigoERP } from "@/utils/erp-stock";
import { MINIMO_POR_CODIGO, MINIMO_POR_PEDIDO, precioUnitarioMayorista } from "@/utils/pricing";
import styles from "./catalogo.module.css";




type SearchParams = Promise<{
  q?: string;
  pagina?: string;
  categoria?: string;
}>;

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function publicCatalogClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

const getCatalogCategories = unstable_cache(
  async () => {
    const { data } = await publicCatalogClient()
      .from("categories")
      .select("id, name, slug")
      .eq("active", true)
      .order("name")
      .throwOnError();

    return data;
  },
  ["public-catalog-categories"],
  { revalidate: 60 }
);

const getCatalogProducts = unstable_cache(
  async () => {
    const { data } = await publicCatalogClient()
      .from("products")
      .select("id, code, name, fabric, price_dozen, category_id, product_images(image_url)")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .order("sort_order", { referencedTable: "product_images" })
      .limit(1, { referencedTable: "product_images" })
      .throwOnError();

    return data;
  },
  ["public-catalog-products"],
  { revalidate: 60 }
);

export default async function CatalogoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const busqueda = (params.q ?? "").trim().slice(0, 100);
  const termino = normalizar(busqueda);
  const categoria = params.categoria ?? "";

  const [categoriesResult, productsResult] = await Promise.allSettled([
    getCatalogCategories(),
    getCatalogProducts(),
  ]);
  const categoriesError = categoriesResult.status === "rejected";
  const categories = categoriesResult.status === "fulfilled" ? categoriesResult.value ?? [] : [];
  const error = productsResult.status === "rejected";
  const products = productsResult.status === "fulfilled" ? productsResult.value ?? [] : [];

  const categorias = [
    { nombre: "Todas", valor: "" },
    ...categories.map((item) => ({
      nombre: item.name,
      valor: item.slug,
    })),
  ];

 
const categoriaSeleccionada = categories.find(
  (item) =>
    item.slug === categoria ||
    normalizar(item.name) === normalizar(categoria)
);


  const filtrados = products.filter((producto) => {
    const contenido = normalizar(
      [
        producto.code,
        producto.name,
        producto.fabric ?? "",
      ].join(" ")
    );

    const coincideBusqueda =
      !termino || contenido.includes(termino);

    const coincideCategoria =
      !categoria ||
      (categoriaSeleccionada !== undefined &&
        producto.category_id === categoriaSeleccionada.id);

    return coincideBusqueda && coincideCategoria;
  });

  const porPagina = 24;
  const paginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const pagina = Math.min(paginas, Math.max(1, Number.parseInt(params.pagina ?? "", 10) || 1));
  const visibles = filtrados.slice((pagina - 1) * porPagina, pagina * porPagina);
  const stock = visibles.length ? await consultarStockERP(visibles.map(p => p.code)) : new Map<string, number>();

  function urlPagina(numero: number) {
    const query = new URLSearchParams({ pagina: String(numero) });
    if (busqueda) query.set("q", busqueda);
    if (categoria) query.set("categoria", categoria);
    return "/catalogo?" + query.toString();
  }
  return (
    <main
      style={{
        background: "#f5f0e9",
        minHeight: "100vh",
        color: "#241b15",
        paddingBottom: 80,
      }}
    >
      <div
        style={{
          background: "#211812",
          color: "#e6c38a",
          textAlign: "center",
          padding: 12,
          fontSize: 12,
          letterSpacing: 2,
        }}
      >
        PRENDAS ANTTONELA · VENTA MAYORISTA
      </div>

      <header
        style={{
          background: "#fffaf3",
          padding: "24px 6%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 20,
        }}
      >
        <Link href="/" style={{ color: "#241b15" }}>
          <strong style={{ fontSize: 24 }}>
            PRENDAS ANTTONELA
          </strong>
        </Link>

        <nav style={{ display: "flex", gap: 22 }}>
          <Link href="/">Inicio</Link>
          <Link href="/catalogo">Catálogo</Link>
          <Link href="/carrito">Mi carrito</Link>
        </nav>
      </header>

     <section className={styles.catalogIntro}>
        <p style={{ color: "#a27a43", letterSpacing: 2 }}>
          COLECCIÓN MAYORISTA
        </p>

        <h1 style={{ fontSize: "clamp(32px, 5vw, 52px)" }}>
          Descubre nuestro catálogo
        </h1>

        <p>
          Encuentra prendas por código, nombre o tela.
          Mínimo {MINIMO_POR_CODIGO} unidades por modelo y {MINIMO_POR_PEDIDO} unidades por pedido.
        </p>

       <form
  action="/catalogo"
  method="GET"
  className={styles.searchForm}
>
        
<input
  type="search"
  name="q"
  defaultValue={busqueda}
  placeholder="Buscar código, prenda o tela..."
  aria-label="Buscar prendas"
  className={styles.searchInput}
/>


          {categoria && (
            <input
              type="hidden"
              name="categoria"
              value={categoria}
            />
          )}

       
<button
  type="submit"
  className={styles.searchButton}
>
  Buscar
</button>

        </form>
      </section>

      <section className={styles.catalogResults}>
        {categoriesError && (
          <p role="alert">
            No se pudieron cargar las categorías.
          </p>
        )}

        <div
          className={styles.categoryFilters}
        >
          {categorias.map((item) => {
            const query = new URLSearchParams();

            if (busqueda) query.set("q", busqueda);
            if (item.valor) query.set("categoria", item.valor);

            const url = query.toString()
              ? `/catalogo?${query.toString()}`
              : "/catalogo";

            return (
              <Link
                key={item.valor || "todas"}
                href={url}
                className={styles.categoryLink}
                style={{
                borderRadius: 30,
                  textDecoration: "none",
                  background:
                    categoria === item.valor
                      ? "#241b15"
                      : "#ffffff",
                  color:
                    categoria === item.valor
                      ? "#ffffff"
                      : "#241b15",
                  border: "1px solid #ddcfbd",
                }}
              >
                {item.nombre}
              </Link>
            );
          })}
        </div>

        <p style={{ marginBottom: 24 }}>
          {error
            ? "No se pudo cargar el catálogo"
            : `${filtrados.length} productos encontrados`}
        </p>

        {error ? (
          <p>No se pudo cargar el catálogo.</p>
        ) : filtrados.length === 0 ? (
          <p>No encontramos prendas con esos filtros.</p>

) : (
  <div className={styles.productGrid}>

{visibles.map((producto) => {
  const unidades = stock.get(normalizarCodigoERP(producto.code));
  const precio = Number(producto.price_dozen);
  const original = producto.product_images?.[0]?.image_url;

  const imagen = original
    ? productImageSource(original)
    : undefined;

  return (
    <Link
      key={producto.id}
      href={`/producto/${producto.id}`}
      prefetch={false}
      className={styles.productCard}
      aria-label={`Ver ${producto.name}, código ${producto.code}`}
    >
      <div className={styles.imageFrame}>
        {imagen ? (
          <Image
            src={imagen}
            alt={producto.name}
            fill
            sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw"
            loading="lazy"
            unoptimized={!canOptimizeProductImage(imagen)}
            className={styles.productImage}
          />
        ) : (
          <div className={styles.imageFallback}>
            Imagen próximamente
          </div>
        )}
      </div>
      <div className={styles.datosCompra}>
        <span className={styles.codigoCompra}>{producto.code}</span>
        <h2>{producto.name}</h2>
        {precio > 0 ? (
          <>
            <strong>S/ {precio.toFixed(2)} / un.</strong>
            <span>Desde 12 del mismo modelo</span>
            <span>S/ {precioUnitarioMayorista(precio, MINIMO_POR_CODIGO).toFixed(2)} / un. de 3 a 11</span>
          </>
        ) : <span>Consulta el precio</span>}
        <span className={styles.stockCompra}>
          {unidades === undefined ? "Stock por confirmar" : unidades === 0 ? "Agotado" :
            unidades < MINIMO_POR_CODIGO ? "Stock menor al mínimo" : unidades + " unidades disponibles"}
        </span>
      </div>
    </Link>
  );
})}


          </div>
        )}
        {paginas > 1 && (
          <nav className={styles.paginacion} aria-label="Páginas del catálogo">
            {pagina > 1 && <Link href={urlPagina(pagina - 1)} prefetch={false}>Anterior</Link>}
            <span>Página {pagina} de {paginas}</span>
            {pagina < paginas && <Link href={urlPagina(pagina + 1)} prefetch={false}>Siguiente</Link>}
          </nav>
        )}
      </section>
      <footer className={legalStyles.footer}><LegalLinks /></footer>
    </main>
  );
}
