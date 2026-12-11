import WholesalePriceNotice from "../WholesalePriceNotice";
import { LegalLinks } from "@/app/_legal/LegalPage";
import legalStyles from "@/app/_legal/legal.module.css";

import { getActiveCampaign, storefrontClient } from "@/utils/store-campaigns";
import { unstable_cache } from "next/cache";
import TarjetaFotos from "@/app/TarjetaFotos";
import Link from "next/link";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import styles from "./catalogo.module.css";




type SearchParams = Promise<{
  q?: string;
  categoria?: string;
  orden?: string;
  campana?: string;
}>;

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const getCatalogCategories = unstable_cache(
  async () => {
    const { data } = await storefrontClient()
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

async function loadProducts(ids?: string[]) {
  let query = storefrontClient()
    .from("products")
    .select("id, code, name, fabric, price_dozen, category_id, product_images(image_url)")
    .eq("status", "published");
  if (ids) query = query.in("id", ids);

  const { data } = await query
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(4, { referencedTable: "product_images" })
    .throwOnError();

  return data;
}

const getCatalogProducts = unstable_cache(() => loadProducts(), ["public-catalog-products-fotos"], { revalidate: 60 });

export default async function CatalogoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const slug = typeof params.campana === "string" ? params.campana : "";
  const campaign = slug ? await getActiveCampaign(slug) : null;
  const busqueda = (params.q ?? "").trim().slice(0, 100);
  const termino = normalizar(busqueda);
  const categoria = params.categoria ?? "";
  const orden = ["precio-menor", "precio-mayor", "nombre"].includes(params.orden ?? "") ? params.orden! : "novedades";
  const regreso = new URLSearchParams({ q: busqueda, categoria, orden });
  if (campaign) regreso.set("campana", campaign.slug);

  const [categoriesResult, productsResult] = await Promise.allSettled([
    getCatalogCategories(),
    campaign ? loadProducts(campaign.product_ids) : getCatalogProducts(),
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

  if (orden === "nombre") filtrados.sort((a, b) => a.name.localeCompare(b.name, "es-PE"));
  if (orden === "precio-menor" || orden === "precio-mayor") {
    const sentido = orden === "precio-menor" ? 1 : -1;
    filtrados.sort((a, b) => sentido * (Number(a.price_dozen) - Number(b.price_dozen)));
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
      <WholesalePriceNotice />

     <section className={styles.catalogIntro}>
        <p style={{ color: "#a27a43", letterSpacing: 2 }}>
          COLECCIÓN MAYORISTA
        </p>

        <h1 style={{ fontSize: "clamp(32px, 5vw, 52px)" }}>
          {campaign?.title ?? "Descubre nuestro catálogo"}
        </h1>

        <p>
          Encuentra prendas por código, nombre o tela.
          El precio publicado es por prenda desde 12 del mismo modelo. De 3 a 11, se suman S/ 0.50 por prenda.
        </p>

        {slug && !campaign && <p>Esta campaña ya no está disponible. Puedes seguir explorando el catálogo.</p>}
        {campaign && <Link href="/catalogo">Ver todo el catálogo</Link>}
        <form action="/catalogo" method="GET" className={styles.catalogControls}>
          {campaign && <input type="hidden" name="campana" value={campaign.slug} />}
          <div className={styles.catalogSearch}>
            <input type="search" name="q" defaultValue={busqueda} maxLength={100}
              placeholder="Código, prenda o tela" aria-label="Buscar prendas" className={styles.searchInput} />
            <button type="submit" className={styles.searchButton}>Buscar</button>
          </div>
          <div className={styles.catalogSelectors}>
            {categoriaSeleccionada && <input type="hidden" name="categoria" value={categoriaSeleccionada.slug} />}
            <label>
              Ordenar
              <select name="orden" defaultValue={orden}>
                <option value="novedades">Más recientes</option>
                <option value="precio-menor">Menor precio</option>
                <option value="precio-mayor">Mayor precio</option>
                <option value="nombre">Nombre A–Z</option>
              </select>
            </label>
          </div>
        </form>
        <nav className={styles.categoryFilters} aria-label="Filtrar por colección">
          {categorias.map(item => {
            const query = new URLSearchParams();
            if (campaign) query.set("campana", campaign.slug);
            if (busqueda) query.set("q", busqueda);
            if (orden !== "novedades") query.set("orden", orden);
            if (item.valor) query.set("categoria", item.valor);
            const activa = item.valor === (categoriaSeleccionada?.slug ?? "");
            return <Link key={item.valor} href={query.size ? "/catalogo?" + query : "/catalogo"}
              className={styles.categoryLink} aria-current={activa ? "page" : undefined}>
              {item.nombre}
            </Link>;
          })}
        </nav>
      </section>

      <section className={styles.catalogResults}>
        {categoriesError && (
          <p role="alert">
            No se pudieron cargar las categorías.
          </p>
        )}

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

{filtrados.map(producto => (
  <TarjetaFotos key={producto.id} id={`prenda-${producto.id}`}
    href={`/producto/${producto.id}?${regreso.toString()}`}
    nombre={producto.name}
    fotos={(producto.product_images ?? []).flatMap(foto => {
      if (!foto.image_url) return [];
      const src = productImageSource(foto.image_url);
      return [{ src, optimizar: canOptimizeProductImage(src) }];
    })}
    sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw" />
))}


          </div>
        )}
      </section>
      <footer className={legalStyles.footer}><LegalLinks /></footer>
    </main>
  );
}
