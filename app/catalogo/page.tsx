import { MINIMO_POR_CODIGO, RECARGO_UNIDAD } from "@/utils/pricing";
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
import CatalogCategoryField from "./CatalogCategoryField";
import CollectionShowcase from "./CollectionShowcase";




type SearchParams = Promise<{
  q?: string;
  categoria?: string;
  subcategoria?: string;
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
      .select("id, name, slug, category_subcategories(slug, name, sort_order)")
      .eq("active", true)
      .order("name")
      .throwOnError();

    return data;
  },
  ["public-catalog-categories-with-subcategories"],
  { revalidate: 60 }
);

async function loadProducts(ids?: string[]) {
  let query = storefrontClient()
    .from("products")
    .select("id, code, name, fabric, price_dozen, category_id, subcategory_slug, product_images(image_url)")
    .eq("status", "published");
  if (ids) query = query.in("id", ids);

  const { data } = await query
    .order("created_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images" })
    .limit(4, { referencedTable: "product_images" })
    .throwOnError();

  return data;
}

const getCatalogProducts = unstable_cache(() => loadProducts(), ["public-catalog-classified-products"], { revalidate: 60 });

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
  const subcategorias = (categoriaSeleccionada?.category_subcategories ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order);
  const subcategoria = subcategorias.find(option => option.slug === params.subcategoria);
  const collectionTitle = subcategoria ? `${subcategoria.name} · ${categoriaSeleccionada?.name}`
    : `Colección ${categoriaSeleccionada?.name}`;
  if (subcategoria) regreso.set("subcategoria", subcategoria.slug);

  function catalogHref(category?: string, subcategory?: string) {
    const query = new URLSearchParams();
    if (campaign) query.set("campana", campaign.slug);
    if (busqueda) query.set("q", busqueda);
    if (orden !== "novedades") query.set("orden", orden);
    if (category) query.set("categoria", category);
    if (subcategory) query.set("subcategoria", subcategory);
    return query.size ? "/catalogo?" + query : "/catalogo";
  }

  const photosBySubcategory = new Map<string, string>();
  let categoryPhoto = categoryLinks.find(entry => entry.href === "/catalogo?categoria=" + categoriaSeleccionada?.slug)?.image;
  if (categoriaSeleccionada) {
    for (const product of products) {
      if (product.category_id !== categoriaSeleccionada.id) continue;
      const original = product.product_images?.find(image => image.image_url)?.image_url;
      if (!original) continue;
      const photo = productImageSource(original);
      categoryPhoto ??= photo;
      if (product.subcategory_slug && !photosBySubcategory.has(product.subcategory_slug)) {
        photosBySubcategory.set(product.subcategory_slug, photo);
      }
    }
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

    return coincideBusqueda && coincideCategoria && (!subcategoria || producto.subcategory_slug === subcategoria.slug);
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
        activeSubcategory={subcategoria?.slug}
        campaign={campaign?.slug}
        sort={orden}
        categories={navCategories}
      />
      <WholesalePriceNotice />

      {categoriaSeleccionada && <CollectionShowcase category={categoriaSeleccionada} photo={categoryPhoto}
        active={subcategoria?.slug} entries={subcategorias.map(option => ({
          slug: option.slug,
          name: option.name,
          href: catalogHref(categoriaSeleccionada.slug, option.slug) + "#prendas-del-catalogo",
          photo: photosBySubcategory.get(option.slug),
        }))} />}

      <section className={styles.catalogIntro} id="prendas-del-catalogo">
        {campaign && categoriaSeleccionada && <p>{campaign.title}</p>}
        {categoriaSeleccionada ? <h2 className={styles.resultsTitle}>{collectionTitle}</h2>
          : <h1>{campaign?.title ?? "Catálogo mayorista"}</h1>}
        <p>Precio publicado por prenda desde 12 del mismo modelo. De {MINIMO_POR_CODIGO} a 11, se suman S/ {RECARGO_UNIDAD.toFixed(2)} por prenda.</p>
        {slug && !campaign && <p>Esta campaña ya no está disponible. Puedes seguir explorando el catálogo.</p>}
        {campaign && <Link href="/catalogo">Ver todo el catálogo</Link>}
        <div className={styles.catalogToolbar}>
          {!error && <p>{filtrados.length === 1 ? "1 prenda" : `${filtrados.length} prendas`}{busqueda && <> para «{busqueda}»</>}</p>}
          {categoriaSeleccionada && <Link href={catalogHref()}>Todas las categorías</Link>}
          {categoriaSeleccionada && subcategoria && (
            <Link href={catalogHref(categoriaSeleccionada.slug) + "#prendas-del-catalogo"}>Todas las prendas de {categoriaSeleccionada.name}</Link>
          )}
          <form action="/catalogo" className={styles.catalogSort}>
            {campaign && <input type="hidden" name="campana" value={campaign.slug} />}
            {categories.length > 0 && (
              <CatalogCategoryField key={categoriaSeleccionada?.slug ?? ""} categories={categories}
                category={categoriaSeleccionada?.slug ?? ""} subcategory={subcategoria?.slug} />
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
            <p>{subcategoria && !busqueda
              ? `Todavía no hay prendas publicadas en ${subcategoria.name} para esta selección.`
              : "No encontramos prendas con esos filtros."}</p>
            <Link href={subcategoria && categoriaSeleccionada ? catalogHref(categoriaSeleccionada.slug) + "#prendas-del-catalogo" : "/catalogo"}>
              {subcategoria && categoriaSeleccionada ? `Ver todas las prendas de ${categoriaSeleccionada.name}` : "Ver todo el catálogo"} ↗
            </Link>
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
                  <h2><Link href={`/producto/${producto.id}?${regreso.toString()}`}>{producto.name}</Link></h2>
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
