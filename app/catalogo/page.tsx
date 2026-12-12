import { MINIMO_POR_CODIGO } from "@/utils/pricing";
import StoreHeader from "../StoreHeader";
import { categoryLinks } from "../store-collections";
import WholesalePriceNotice from "../WholesalePriceNotice";
import StoreFooter from "../StoreFooter";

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

  const categoriaSeleccionada = categories.find(
    (item) => item.slug === categoria || normalizar(item.name) === normalizar(categoria)
  );

  function catalogHref(category?: string) {
    const query = new URLSearchParams();
    if (campaign) query.set("campana", campaign.slug);
    if (busqueda) query.set("q", busqueda);
    if (orden !== "novedades") query.set("orden", orden);
    if (category) query.set("categoria", category);
    return query.size ? "/catalogo?" + query : "/catalogo";
  }

  const navCategories = categoriesError ? categoryLinks : categories.map(({ name, slug }) => ({
    name,
    href: catalogHref(slug),
    image: categoryLinks.find((entry) => entry.href === "/catalogo?categoria=" + slug)?.image,
  }));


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
        background: "var(--store-backdrop)",
        minHeight: "100vh",
        color: "var(--store-on-dark)",
      }}
    >
      <StoreHeader
        catalog
        query={busqueda}
        activeCategory={categoriaSeleccionada?.slug}
        campaign={campaign?.slug}
        sort={orden}
        categories={navCategories}
      />
      <WholesalePriceNotice />

      <section className={styles.catalogIntro}>
        {campaign && categoriaSeleccionada && <p>{campaign.title}</p>}
        <h1>{categoriaSeleccionada ? `Colección ${categoriaSeleccionada.name}` : campaign?.title ?? "Catálogo mayorista"}</h1>
        <p>Precio publicado por prenda desde 12 del mismo modelo. De {MINIMO_POR_CODIGO} a 11, se suman S/ 0.50 por prenda.</p>
        {slug && !campaign && <p>Esta campaña ya no está disponible. Puedes seguir explorando el catálogo.</p>}
        {campaign && <Link href="/catalogo">Ver todo el catálogo</Link>}
        <div className={styles.catalogToolbar}>
          {!error && <p>{filtrados.length === 1 ? "1 prenda" : `${filtrados.length} prendas`}{busqueda && <> para «{busqueda}»</>}</p>}
          {categoriaSeleccionada && <Link href={catalogHref()}>Todas las categorías</Link>}
          <form action="/catalogo" className={styles.catalogSort}>
            {campaign && <input type="hidden" name="campana" value={campaign.slug} />}
            {categories.length > 0 && (
              <label>
                <span>Categoría</span>
                <select name="categoria" defaultValue={categoriaSeleccionada?.slug ?? ""}>
                  <option value="">Todas</option>
                  {categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
                </select>
              </label>
            )}
            {busqueda && <input type="hidden" name="q" value={busqueda} />}
            <label>
              <span>Ordenar por</span>
              <select name="orden" defaultValue={orden}>
                <option value="novedades">Más recientes</option>
                <option value="precio-menor">Menor precio</option>
                <option value="precio-mayor">Mayor precio</option>
                <option value="nombre">Nombre A–Z</option>
              </select>
            </label>
            <button type="submit">Aplicar</button>
          </form>
        </div>
      </section>

      <section className={styles.catalogResults} aria-label="Prendas del catálogo">
        {categoriesError && <p role="alert">No se pudieron cargar las categorías.</p>}
        {error ? (
          <p>No se pudo cargar el catálogo.</p>
        ) : filtrados.length === 0 ? (
          <div className={styles.noResults}>
            <p>No encontramos prendas con esos filtros.</p>
            <Link href="/catalogo">Ver todo el catálogo ↗</Link>
          </div>
        ) : (
          <div className={styles.productGrid}>
            {filtrados.map(producto => (
              <article key={producto.id} className={styles.catalogTile}>
                <TarjetaFotos id={`prenda-${producto.id}`}
                  href={`/producto/${producto.id}?${regreso.toString()}`}
                  nombre={producto.name}
                  codigo={producto.code}
                  fotos={(producto.product_images ?? []).flatMap(foto => {
                    if (!foto.image_url) return [];
                    const src = productImageSource(foto.image_url);
                    return [{ src, optimizar: canOptimizeProductImage(src) }];
                  })}
                  sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw" />
                <div className={styles.catalogTileInfo}>
                  <h2>{producto.name}</h2>
                  <p><strong>S/ {Number(producto.price_dozen).toFixed(2)}</strong> por prenda desde 12 del mismo modelo</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <StoreFooter />
    </main>
  );
}
