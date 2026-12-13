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
import { canonicalSubcategories, classificationKey, subcategoryKey } from "@/utils/catalog-classification";
import AutoCatalogFilters from "./AutoCatalogFilters";




type SearchParams = Promise<{
  q?: string;
  categoria?: string;
  subcategoria?: string;
  orden?: string;
  campana?: string;
  tela?: string;
  precio?: string;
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
    .select("id, code, name, fabric, price_dozen, category_id, subcategory_slug, other_product_type, product_images(image_url)")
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
  const [categoriesResult, productsResult] = await Promise.allSettled([
    getCatalogCategories(),
    campaign ? loadProducts(campaign.product_ids) : getCatalogProducts(),
  ]);
  const categoriesError = categoriesResult.status === "rejected";
  const baseCategories = categoriesResult.status === "fulfilled" ? categoriesResult.value ?? [] : [];
  const error = productsResult.status === "rejected";
  const products = productsResult.status === "fulfilled" ? productsResult.value ?? [] : [];

  const publicSlugs = new Map<(typeof products)[number], string>();
  const storedSlugs = new Map<string, Map<string, string>>();
  const categories = baseCategories.map(category => {
    const canonical = canonicalSubcategories(category.category_subcategories);
    const byName = new Map(canonical.map(option => [subcategoryKey(option.name), option]));
    const bySlug = new Map(category.category_subcategories.map(option => [
      option.slug, byName.get(subcategoryKey(option.name))?.slug ?? option.slug,
    ]));
    storedSlugs.set(category.id, bySlug);
    const available = new Map<string, (typeof canonical)[number]>();
    for (const product of products) {
      if (product.category_id !== category.id) continue;
      const stored = product.subcategory_slug;
      const type = stored === "otros" ? product.other_product_type?.trim() : "";
      const named = type ? byName.get(subcategoryKey(type)) : undefined;
      const slug = named?.slug ?? (type ? "tipo:" + subcategoryKey(type)
        : stored ? bySlug.get(stored) ?? stored : "sin-clasificar");
      publicSlugs.set(product, slug);
      if (available.has(slug)) continue;
      const option = named ?? canonical.find(item => item.slug === slug);
      const lowerType = type?.toLocaleLowerCase("es-PE");
      const label = lowerType && type === type.toLocaleUpperCase("es-PE")
        ? lowerType.charAt(0).toLocaleUpperCase("es-PE") + lowerType.slice(1)
        : type;
      available.set(slug, option ?? {
        slug, name: label || (stored ? "Otros" : "Sin subcategoría"), sort_order: 999,
      });
    }
    return { ...category, category_subcategories: [...available.values()] };
  });

  const categoriaSeleccionada = categories.find(
    (item) => item.slug === categoria || normalizar(item.name) === normalizar(categoria)
  );
  const subcategorias = (categoriaSeleccionada?.category_subcategories ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order);
  const requestedSubcategory = params.subcategoria ?? "";
  const canonicalSlug = categoriaSeleccionada && storedSlugs.get(categoriaSeleccionada.id)?.get(requestedSubcategory);
  const requestedType = requestedSubcategory.startsWith("tipo:") ? requestedSubcategory.slice(5) : "";
  const subcategoria = subcategorias.find(option => option.slug === (canonicalSlug || requestedSubcategory))
    ?? (requestedType ? subcategorias.find(option => subcategoryKey(option.name) === subcategoryKey(requestedType)) : undefined);
  const allCategoryProducts = Boolean(categoriaSeleccionada && requestedSubcategory === "todas");
  const compactCategory = Boolean(categoriaSeleccionada && (requestedSubcategory || busqueda));
  const activeSubcategory = subcategoria?.slug ?? (allCategoryProducts ? "todas" : undefined);
  const collectionTitle = subcategoria ? `${subcategoria.name} · ${categoriaSeleccionada?.name}`
    : `Colección ${categoriaSeleccionada?.name}`;
  const tela = !subcategoria && typeof params.tela === "string" ? params.tela.trim().slice(0, 80) : "";
  const precio = (!subcategoria && ["hasta-10", "10-a-15", "mas-de-15"].find(value => value === params.precio)) || "";
  const orden = !subcategoria && ["precio-menor", "precio-mayor", "nombre"].includes(params.orden ?? "") ? params.orden! : "novedades";
  const regreso = new URLSearchParams({ q: busqueda, categoria, orden });
  if (campaign) regreso.set("campana", campaign.slug);
  if (tela) regreso.set("tela", tela);
  if (precio) regreso.set("precio", precio);
  if (activeSubcategory) regreso.set("subcategoria", activeSubcategory);

  function catalogHref(category?: string, subcategory?: string) {
    const query = new URLSearchParams();
    if (campaign) query.set("campana", campaign.slug);
    if (busqueda) query.set("q", busqueda);
    const general = !subcategory || subcategory === "todas";
    if (general && orden !== "novedades") query.set("orden", orden);
    if (category) query.set("categoria", category);
    if (subcategory) query.set("subcategoria", subcategory);
    if (general && tela) query.set("tela", tela);
    if (general && precio) query.set("precio", precio);
    return query.size ? "/catalogo?" + query : "/catalogo";
  }

  const categoryPhoto = categoryLinks.find(entry => entry.href === "/catalogo?categoria=" + categoriaSeleccionada?.slug)?.image;
  const subcategoryCovers = new Map<string, string>();
  const categoryPhotos = new Set(categoryPhoto ? [categoryPhoto] : []);
  if (categoriaSeleccionada) {
    for (const product of products) {
      if (product.category_id !== categoriaSeleccionada.id) continue;
      const image = product.product_images?.find(photo => photo.image_url)?.image_url;
      if (!image) continue;
      const source = productImageSource(image);
      if (categoryPhotos.size < 4) categoryPhotos.add(source);
      const slug = publicSlugs.get(product);
      if (slug && !subcategoryCovers.has(slug)) {
        subcategoryCovers.set(slug, source);
      }
    }
  }
  const showResults = error || !categoriaSeleccionada || !subcategorias.length || Boolean(requestedSubcategory || busqueda);

  const navCategories = categoriesError ? categoryLinks : categories.map(({ name, slug }) => ({
    name,
    href: catalogHref(slug),
    image: categoryLinks.find((entry) => entry.href === "/catalogo?categoria=" + slug)?.image,
  }));
  const fabricsByCategory = new Map<string, Set<string>>();
  const categorySlugs = new Map(categories.map(option => [option.id, option.slug]));
  const fabricNames = new Map<string, string>();
  for (const product of products) {
    const label = product.fabric?.trim();
    const key = classificationKey(label ?? "");
    if (!label || key === "por definir") continue;
    const categorySlug = categorySlugs.get(product.category_id);
    if (categorySlug) {
      const keys = fabricsByCategory.get(categorySlug) ?? new Set<string>();
      keys.add(key);
      fabricsByCategory.set(categorySlug, keys);
    }
    if (categoriaSeleccionada && product.category_id !== categoriaSeleccionada.id) continue;
    if (subcategoria && publicSlugs.get(product) !== subcategoria.slug) continue;
    if (!fabricNames.has(key)) {
      const lower = label.toLocaleLowerCase("es-PE");
      fabricNames.set(key, lower.charAt(0).toLocaleUpperCase("es-PE") + lower.slice(1));
    }
  }
  const fabrics = [...fabricNames].sort(([, a], [, b]) => a.localeCompare(b, "es-PE"));
  const fabricKey = classificationKey(tela);


  const filtrados = products.filter((producto) => {
    const contenido = normalizar(
      [
        producto.code,
        producto.name,
        producto.fabric ?? "",
        producto.other_product_type ?? "",
      ].join(" ")
    );

    const coincideBusqueda =
      !termino || contenido.includes(termino);

    const coincideCategoria =
      !categoria ||
      (categoriaSeleccionada !== undefined &&
        producto.category_id === categoriaSeleccionada.id);

    const base = Number(producto.price_dozen);
    const coincidePrecio = !precio || (precio === "hasta-10" ? base <= 10 : precio === "10-a-15" ? base > 10 && base <= 15 : base > 15);
    return coincideBusqueda && coincideCategoria && coincidePrecio
      && (!tela || classificationKey(producto.fabric ?? "") === fabricKey)
      && (!requestedSubcategory || allCategoryProducts || !categoriaSeleccionada || publicSlugs.get(producto) === subcategoria?.slug);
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
        activeSubcategory={activeSubcategory}
        campaign={campaign?.slug}
        sort={orden}
        categories={navCategories}
      />
      <WholesalePriceNotice />

      {categoriaSeleccionada && !compactCategory && <CollectionShowcase category={categoriaSeleccionada} photos={[...categoryPhotos]}
        active={subcategoria?.slug} links={subcategorias.map(option => ({
          image: subcategoryCovers.get(option.slug),
          slug: option.slug, name: option.name,
          href: catalogHref(categoriaSeleccionada.slug, option.slug) + "#prendas-del-catalogo",
        }))} />}

      {categoriaSeleccionada && !compactCategory && subcategorias.length > 0 && (
        <div className={styles.collectionAll}>
          <Link href={catalogHref(categoriaSeleccionada.slug, "todas")}>Ver todas las prendas de {categoriaSeleccionada.name} →</Link>
        </div>
      )}

      {showResults && <>
      <section className={styles.catalogIntro} id="prendas-del-catalogo">
        {categoriaSeleccionada && !compactCategory && subcategorias.length === 0 && <div id="subcategorias" className={styles.emptyCategoryAnchor} />}
        {campaign && categoriaSeleccionada && <p>{campaign.title}</p>}
        {categoriaSeleccionada && compactCategory && (
          <nav className={styles.compactCategories} aria-label="Subcategorías">
            <Link href={catalogHref(categoriaSeleccionada.slug)}>{categoriaSeleccionada.name}</Link>
            <Link href={catalogHref(categoriaSeleccionada.slug, "todas")} aria-current={allCategoryProducts ? "page" : undefined}>Todas las prendas</Link>
            {subcategorias.map(option => (
              <Link key={option.slug} href={catalogHref(categoriaSeleccionada.slug, option.slug)}
                aria-current={option.slug === subcategoria?.slug ? "page" : undefined}>{option.name}</Link>
            ))}
          </nav>
        )}
        {categoriaSeleccionada ? <h1 className={styles.resultsTitle}>{collectionTitle}</h1>
          : <h1>{campaign?.title ?? "Catálogo mayorista"}</h1>}
        <p>Precio publicado por prenda desde 12 del mismo modelo. De {MINIMO_POR_CODIGO} a 11, se suman S/ {RECARGO_UNIDAD.toFixed(2)} por prenda.</p>
        {slug && !campaign && <p>Esta campaña ya no está disponible. Puedes seguir explorando el catálogo.</p>}
        {campaign && <Link href="/catalogo">Ver todo el catálogo</Link>}
        <div className={styles.catalogToolbar}>
          {!error && <p>{filtrados.length === 1 ? "1 prenda" : `${filtrados.length} prendas`}{busqueda && <> para «{busqueda}»</>}</p>}
          {categoriaSeleccionada && <Link href={catalogHref()}>Todas las categorías</Link>}
          {!subcategoria && <AutoCatalogFilters fabricsByCategory={Object.fromEntries([...fabricsByCategory].map(([key, values]) => [key, [...values]]))}>
            {campaign && <input type="hidden" name="campana" value={campaign.slug} />}
            {categories.length > 0 && (
              <CatalogCategoryField key={(categoriaSeleccionada?.slug ?? "") + "/" + (activeSubcategory ?? "")} categories={categories}
                category={categoriaSeleccionada?.slug ?? ""} subcategory={activeSubcategory} />
            )}
            {busqueda && <input type="hidden" name="q" value={busqueda} />}
            {fabrics.length > 0 && <label>
              <span>Tela</span>
              <select key={fabricKey} name="tela" defaultValue={fabricKey}>
                <option value="">Todas</option>
                {fabricKey && !fabricNames.has(fabricKey) && <option value={fabricKey}>{tela}</option>}
                {fabrics.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>}
            <label>
              <span>Precio por prenda</span>
              <select key={precio} name="precio" defaultValue={precio}>
                <option value="">Todos</option>
                <option value="hasta-10">Hasta S/ 10</option>
                <option value="10-a-15">Más de S/ 10 hasta S/ 15</option>
                <option value="mas-de-15">Más de S/ 15</option>
              </select>
            </label>
            <label>
              <span>Ordenar por</span>
              <select key={orden} name="orden" defaultValue={orden}>
                <option value="novedades">Más recientes</option>
                <option value="precio-menor">Menor precio</option>
                <option value="precio-mayor">Mayor precio</option>
                <option value="nombre">Nombre A–Z</option>
              </select>
            </label>
          </AutoCatalogFilters>}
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
            <Link href={subcategoria && categoriaSeleccionada ? catalogHref(categoriaSeleccionada.slug) + "#subcategorias" : "/catalogo"}>
              {subcategoria && categoriaSeleccionada ? "Volver a subcategorías" : "Ver todo el catálogo"} ↗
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
                  <h2><Link href={`/producto/${producto.id}?${regreso.toString()}`}><strong>{producto.code}</strong> · {producto.name}</Link></h2>
                  {producto.subcategory_slug === "otros" && (
                    <span className={styles.otherType}>{producto.other_product_type || "Otros"}</span>
                  )}
                  <p><strong>S/ {Number(producto.price_dozen).toFixed(2)}</strong><span>Por prenda desde 12 del mismo modelo</span></p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      </>}
      <StoreFooter />
    </main>
  );
}
