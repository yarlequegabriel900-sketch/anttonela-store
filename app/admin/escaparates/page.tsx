import Link from "next/link";
import { requireAdmin } from "@/utils/require-admin";
import { PANORAMA_BUCKET } from "@/utils/collection-panoramas";
import { getCatalogCategories, getCatalogProducts, getPublicClassification } from "@/utils/public-catalog";
import { selectSubcategoryRepresentatives, hasPrincipalPanorama } from "@/utils/collection-slides";
import { auditExistingPanoramas, requestPanoramaRegeneration, requestPanoramaRegenerationBatch, togglePanoramaVisibility } from "./actions";
import styles from "./escaparates.module.css";
import "../admin.css";

type Panorama = {
  product_id: string;
  desktop_path: string;
  mobile_path: string;
  approved: boolean;
  enabled: boolean;
  updated_at: string;
  generated_at: string | null;
  source_image_url: string | null;
  source_type: string;
};

type PanoramaJob = {
  product_id: string;
  operation: "generate" | "regenerate";
  status: "pending" | "processing" | "completed" | "failed";
  error_message: string | null;
  updated_at: string;
};

type SearchParams = {
  categoria?: string;
  vista?: string;
  estado?: string;
  q?: string;
  error?: string;
  guardado?: string;
  aviso?: string;
  auditados?: string;
};

export default async function EscaparatesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const { supabase } = await requireAdmin();

  const [
    { data: categories, error: categoryError },
    { data: products, error },
    { data: panoramas, error: panoramaError },
    { data: jobs },
    catalogData,
  ] = await Promise.all([
    supabase
      .from("categories")
      .select("id,name")
      .eq("active", true)
      .order("name"),

    supabase
      .from("products")
      .select("id,code,name,category_id,product_images(image_url,sort_order)")
      .eq("status", "published")
      .order("created_at", { ascending: false }),

    supabase
      .from("collection_panoramas")
      .select(
        "product_id,desktop_path,mobile_path,approved,enabled,updated_at,generated_at,source_image_url,source_type"
      )
      .eq("source_type", "studio_ai")
      .returns<Panorama[]>(),
    supabase
      .from("panorama_jobs")
      .select("product_id,operation,status,error_message,updated_at")
      .in("status", ["pending", "processing", "failed"])
      .order("updated_at", { ascending: false })
      .returns<PanoramaJob[]>(),
    Promise.all([getCatalogCategories(), getCatalogProducts()]).catch(() => null),
  ]);

  const byId = new Map<string, Panorama>();
  const jobByProduct = new Map<string, PanoramaJob>();

  for (const job of jobs ?? []) {
    if (!jobByProduct.has(job.product_id)) jobByProduct.set(job.product_id, job);
  }

  for (const photo of panoramas ?? []) {
    const previous = byId.get(photo.product_id);

    if (!previous || photo.updated_at > previous.updated_at) {
      byId.set(photo.product_id, photo);
    }
  }

  const storage = supabase.storage.from(PANORAMA_BUCKET);

  const showAll = params.vista === "todos";
  const catalogProducts = catalogData?.[1] ?? [];
  const { categories: classifiedCategories, publicSlugs } = getPublicClassification(catalogData?.[0] ?? [], catalogProducts);
  const representatives = new Set<string>();
  const singleCodeIds = new Set<string>();
  const catalogById = new Map(catalogProducts.map(product => [product.id, product]));
  for (const category of classifiedCategories) {
    const members = catalogProducts.filter(product => product.category_id === category.id);
    const codes = new Set(members.map(product => product.code.trim().toUpperCase() || product.id));
    if (codes.size === 1) {
      for (const product of members.slice(0, 1)) {
        representatives.add(product.id);
        singleCodeIds.add(product.id);
      }
    } else {
      for (const product of selectSubcategoryRepresentatives(members, product => publicSlugs.get(product))) {
        representatives.add(product.id);
      }
    }
  }

  // The storefront and this default view accept the same exact principal.
  // Legacy/nonprincipal images remain accessible in the full maintenance view.
  if (!showAll && catalogData) {
    byId.clear();
    for (const photo of panoramas ?? []) {
      const product = catalogById.get(photo.product_id);
      if (!product || !representatives.has(product.id)) continue;
      if (!singleCodeIds.has(product.id) && !hasPrincipalPanorama(product, {
        id: photo.desktop_path,
        productId: product.id,
        sourceImageUrl: photo.source_image_url,
        updatedAt: photo.updated_at,
        desktop: storage.getPublicUrl(photo.desktop_path).data.publicUrl,
        mobile: storage.getPublicUrl(photo.mobile_path).data.publicUrl,
      })) continue;
      const previous = byId.get(product.id);
      if (!previous || photo.updated_at > previous.updated_at) byId.set(product.id, photo);
    }
  }
  const categoryProducts = (products ?? []).filter(
    product =>
      (showAll || representatives.has(product.id)) &&
      (!params.categoria || product.category_id === params.categoria)
  );

  const total = categoryProducts.length;

  const ready = categoryProducts.filter(
    product => byId.has(product.id)
  ).length;

  const active = categoryProducts.filter(product => {
    const image = byId.get(product.id);
    return image?.approved && image.enabled;
  }).length;

  const disabled = categoryProducts.filter(product => {
    const image = byId.get(product.id);
    return image && !image.enabled;
  }).length;

  const unpublished = categoryProducts.filter(product => {
    const image = byId.get(product.id);
    return image && !image.approved && image.enabled;
  }).length;

  const pending = total - ready;

  const failed = categoryProducts.filter(product =>
    jobByProduct.get(product.id)?.status === "failed" &&
    !jobByProduct.get(product.id)?.error_message?.startsWith("REVISION_VISUAL:")
  ).length;

  const visualReview = categoryProducts.filter(product =>
    jobByProduct.get(product.id)?.status === "failed" &&
    jobByProduct.get(product.id)?.error_message?.startsWith("REVISION_VISUAL:")
  ).length;

  const failedCodes = categoryProducts
    .filter(product => jobByProduct.get(product.id)?.status === "failed")
    .map(product => product.code)
    .slice(0, 25);

  const coverage = total > 0
    ? Math.round((ready / total) * 100)
    : 0;

  const query = (params.q ?? "").trim().toLowerCase();

  const visible = categoryProducts.filter(product => {
    const image = byId.get(product.id);

    if (
      query &&
      !String(product.code).toLowerCase().includes(query) &&
      !product.name.toLowerCase().includes(query)
    ) {
      return false;
    }

    switch (params.estado) {
      case "pendiente":
        return !image;

      case "revision":
        return image && !image.approved && image.enabled;

      case "aprobada":
        return image?.approved && image.enabled;

      case "desactivada":
        return image && !image.enabled;

      case "error":
        return jobByProduct.get(product.id)?.status === "failed" &&
          !jobByProduct.get(product.id)?.error_message?.startsWith("REVISION_VISUAL:");

      case "revision-visual":
        return jobByProduct.get(product.id)?.status === "failed" &&
          jobByProduct.get(product.id)?.error_message?.startsWith("REVISION_VISUAL:");

      default:
        return true;
    }
  });

  function filterHref(categoria: string, estado: string, vista = params.vista ?? "") {
    const filters = new URLSearchParams();

    if (categoria) filters.set("categoria", categoria);
    if (estado) filters.set("estado", estado);
    if (params.q) filters.set("q", params.q);
    if (vista === "todos") filters.set("vista", vista);

    const search = filters.toString();

    return "/admin/escaparates" + (search ? `?${search}` : "");
  }

  const missingMigration =
    panoramaError &&
    ["42P01", "PGRST205"].includes(panoramaError.code);

  return (
    <main className={styles.page}>
      <div className={styles.content}>

        <Link href="/admin" className={styles.back}>
          ← Volver al administrador
        </Link>

        <h1>Escaparates inteligentes</h1>

        <p className={styles.subtitle}>
          Centro de supervisión de escaparates generados con
          inteligencia artificial para PRENDAS ANTTONELA.
        </p>

        {params.error && (
          <p className={styles.notice} role="alert">
            {params.error}
          </p>
        )}

        {params.guardado && (
          <p className={styles.notice} role="status">
            Cambios guardados correctamente.
          </p>
        )}

        {params.aviso && (
          <p className={styles.notice} role="status">
            {params.aviso}
          </p>
        )}

        {params.auditados && (
          <p className={styles.notice} role="status">
            Auditoría terminada: {params.auditados} escaparates marcados para revisión visual.
          </p>
        )}

        {failedCodes.length > 0 && (
          <p className={styles.notice} role="alert">
            Códigos con error de generación: {failedCodes.join(", ")}
          </p>
        )}

        {error || panoramaError || categoryError || !catalogData ? (
          <div className={styles.notice} role="alert">
            {missingMigration
              ? "La tabla de escaparates no está disponible."
              : "No se pudieron cargar los escaparates. Revisa la conexión y los permisos de Supabase."}
          </div>
        ) : (
          <>

            <section className={styles.dashboard}>

              <div className={styles.metric}>
                <span>{showAll ? "Productos publicados" : "Portadas de subcategorías"}</span>
                <strong>{total}</strong>
              </div>

              <div className={styles.metric}>
                <span>Escaparates IA</span>
                <strong>{ready}</strong>
              </div>

              <div className={`${styles.metric} ${styles.metricSuccess}`}>
                <span>Activos</span>
                <strong>{active}</strong>
              </div>

              <div className={`${styles.metric} ${styles.metricWarning}`}>
                <span>Pendientes</span>
                <strong>{pending}</strong>
              </div>

              <div className={styles.metric}>
                <span>Desactivados</span>
                <strong>{disabled}</strong>
              </div>

              <div className={styles.metric}>
                <span>Sin publicar</span>
                <strong>{unpublished}</strong>
              </div>

              <div className={`${styles.metric} ${styles.metricWarning}`}>
                <span>Con error</span>
                <strong>{failed}</strong>
              </div>

              <div className={`${styles.metric} ${styles.metricWarning}`}>
                <span>Revisión visual</span>
                <strong>{visualReview}</strong>
              </div>

            </section>

            <section className={styles.coverage}>

              <div className={styles.coverageHeader}>
                <span>Cobertura de escaparates IA</span>
                <strong>{coverage}%</strong>
              </div>

              <div
                className={styles.coverageTrack}
                role="progressbar"
                aria-label="Cobertura de escaparates IA"
                aria-valuenow={coverage}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={styles.coverageFill}
                  style={{ width: `${coverage}%` }}
                />
              </div>

              <small>
                {ready} de {total} {showAll ? "productos" : "portadas"} cuentan con panorámicas válidas.
              </small>

            </section>

            <form
              method="get"
              action="/admin/escaparates"
              className={styles.searchBar}
            >

              <input
                type="hidden"
                name="categoria"
                value={params.categoria ?? ""}
              />
              <input type="hidden" name="vista" value={params.vista ?? ""} />

              <input
                type="hidden"
                name="estado"
                value={params.estado ?? ""}
              />

              <input
                type="search"
                name="q"
                aria-label="Buscar producto"
                placeholder="Buscar por código o nombre..."
                defaultValue={params.q ?? ""}
                className={styles.searchInput}
              />

              <button
                type="submit"
                className="admin-action-button"
              >
                Buscar
              </button>

              <Link
                href="/admin/escaparates"
                className={styles.filterButton}
              >
                Limpiar
              </Link>

            </form>

            <div className={styles.filters}>
              <div className={styles.filterGroup}>
                <span>Vista</span>
                <div className={styles.filterButtons}>
                  <Link href={filterHref(params.categoria ?? "", "", "")} className={!showAll ? styles.filterButtonActive : styles.filterButton}>Portadas por subcategoría</Link>
                  <Link href={filterHref(params.categoria ?? "", "", "todos")} className={showAll ? styles.filterButtonActive : styles.filterButton}>Todos los productos</Link>
                </div>
              </div>

              <div className={styles.filterGroup}>

                <span>Categoría</span>

                <div className={styles.filterButtons}>

                  {[
                    { id: "", name: "Todas" },
                    ...(categories ?? []),
                  ].map(category => (
                    <Link
                      key={category.id || "all-categories"}
                      href={filterHref(
                        category.id,
                        params.estado ?? ""
                      )}
                      className={
                        (params.categoria ?? "") === category.id
                          ? styles.filterButtonActive
                          : styles.filterButton
                      }
                    >
                      {category.name}
                    </Link>
                  ))}

                </div>

              </div>

              <div className={styles.filterGroup}>

                <span>Estado</span>

                <div className={styles.filterButtons}>

                  {[
                    { id: "", name: "Todos" },
                    { id: "aprobada", name: "Activos" },
                    { id: "pendiente", name: "Pendientes" },
                    { id: "revision", name: "Sin publicar" },
                    { id: "desactivada", name: "Desactivados" },
                    { id: "error", name: "Con error" },
                    { id: "revision-visual", name: "Revisión visual" },
                  ].map(status => (
                    <Link
                      key={status.id || "all-statuses"}
                      href={filterHref(
                        params.categoria ?? "",
                        status.id
                      )}
                      className={
                        (params.estado ?? "") === status.id
                          ? styles.filterButtonActive
                          : styles.filterButton
                      }
                    >
                      {status.name}
                    </Link>
                  ))}

                </div>

              </div>

            </div>

            <p className={styles.results}>
              Mostrando {visible.length} de {total} {showAll ? "productos" : "portadas"}
            </p>

            <form id="batch-regeneration" action={requestPanoramaRegenerationBatch} className={styles.productActions}>
              <input type="hidden" name="categoria" value={params.categoria ?? ""} />
              <input type="hidden" name="vista" value={params.vista ?? ""} />
              <input type="hidden" name="estado" value={params.estado ?? ""} />
              <input type="hidden" name="q" value={params.q ?? ""} />
              <button type="submit" className="admin-action-button">Regenerar seleccionados (máximo 25)</button>
              <small>Marca los escaparates que se ven mal y regénéralos juntos.</small>
            </form>

            <form action={auditExistingPanoramas} className={styles.productActions}>
              <input type="hidden" name="categoria" value={params.categoria ?? ""} />
              <input type="hidden" name="vista" value={params.vista ?? ""} />
              <input type="hidden" name="estado" value={params.estado ?? ""} />
              <input type="hidden" name="q" value={params.q ?? ""} />
              <button type="submit" className="admin-action-button">Auditar escaparates existentes</button>
              <small>Revisa las imágenes actuales sin reemplazarlas.</small>
            </form>

            {visible.map(product => {

              const image = byId.get(product.id);
              const job = jobByProduct.get(product.id);

              const original = image?.source_image_url;
              const principal = [...(product.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url;

              const catalogProduct = catalogById.get(product.id);
              const subcategorySlug = catalogProduct ? publicSlugs.get(catalogProduct) : undefined;
              const subcategory = classifiedCategories.find(item => item.id === product.category_id)?.category_subcategories.find(item => item.slug === subcategorySlug);
              const category = categories?.find(
                item => item.id === product.category_id
              );

              const visualReview = job?.status === "failed" && job.error_message?.startsWith("REVISION_VISUAL:");

              const status = job?.status === "processing"
                ? "Generando IA…"
                : job?.status === "pending"
                  ? "En cola IA"
                  : visualReview
                    ? "Revisión visual"
                    : job?.status === "failed"
                      ? "Error de generación"
                    : !image
                      ? "Pendiente"
                      : !image.enabled
                        ? "Desactivado"
                        : image.approved
                          ? "Publicado"
                          : "Sin publicar";

              const statusClass = job?.status === "failed"
                ? styles.statusInactive
                : !image
                ? styles.statusPending
                : image.enabled && image.approved
                  ? styles.statusActive
                  : styles.statusInactive;

              return (
                <details
                  key={product.id}
                  className={styles.card}
                >

                  <summary className={styles.productSummary}>

                    <div className={styles.productIdentity}>

                      <strong>{product.code}</strong>

                      <span>{product.name}</span>

                      <small>
                        {category?.name ?? "Sin categoría"}{subcategory ? ` · ${subcategory.name}` : ""}{representatives.has(product.id) ? " · Portada" : ""}
                      </small>

                    </div>

                    <span className={`${styles.badge} ${statusClass}`}>
                      {status}
                    </span>

                  </summary>

                  <div className={styles.productBody}>

                    <label>
                      <input type="checkbox" name="regenerate_product_id" value={product.id} form="batch-regeneration" disabled={job?.status === "pending" || job?.status === "processing"} />
                      Seleccionar para regeneración visual
                    </label>

                    <div className={styles.productMeta}>

                      <p>
                        <strong>Motor:</strong>{" "}
                        {image ? "Studio AI · rembg" : "Sin generar"}
                      </p>

                      <p>
                        <strong>Fecha de generación:</strong>{" "}
                        {image?.generated_at
                          ? new Date(image.generated_at).toLocaleString(
                              "es-PE",
                              { timeZone: "America/Lima" }
                            )
                          : "No registrada"}
                      </p>

                      {principal && <p><a href={principal} target="_blank" rel="noopener noreferrer">Ver fotografía principal</a></p>}
                      {image && !original && <p>Origen de la panorámica no registrado.</p>}
                      {original && (
                        <a
                          href={original}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Ver fotografía original
                        </a>
                      )}

                    </div>

                    {!image && (
                      <p className={styles.notice}>
                        {showAll ? "Este producto todavía no tiene escaparates generados mediante IA." : "Pendiente de generar la panorámica de la fotografía principal. La gama antigua no se muestra en el escaparate."}
                      </p>
                    )}

                    {job?.status === "failed" && (
                      <p className={styles.notice} role="alert">
                        {visualReview
                          ? (job.error_message?.replace("REVISION_VISUAL: ", "") || "Requiere revisión visual.")
                          : (job.error_message || "La generación no terminó correctamente.")}
                      </p>
                    )}

                    <form action={requestPanoramaRegeneration} className={styles.productActions}>
                      <input type="hidden" name="product_id" value={product.id} />
                      <input type="hidden" name="categoria" value={params.categoria ?? ""} />
              <input type="hidden" name="vista" value={params.vista ?? ""} />
                      <input type="hidden" name="estado" value={params.estado ?? ""} />
                      <input type="hidden" name="q" value={params.q ?? ""} />
                      <button type="submit" className="admin-action-button" disabled={job?.status === "pending" || job?.status === "processing"}>
                        {image ? "Regenerar con IA" : "Solicitar generación IA"}
                      </button>
                      {job && <small>{job.status === "failed" ? "Puedes volver a intentarlo." : "Solicitud en proceso; la imagen actual se conserva."}</small>}
                    </form>

                    {image && (
                      <>

                        <div className={styles.previewGrid}>

                          {([
                            ["Escritorio", image.desktop_path, 1920, 430],
                            ["Móvil", image.mobile_path, 780, 600],
                          ] as const).map(
                            ([label, path, width, height]) => (
                              <figure
                                key={label}
                                className={styles.preview}
                              >

                                <figcaption>
                                  <strong>{label}</strong>
                                  <span>{width} × {height} px</span>
                                </figcaption>

                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={storage.getPublicUrl(path).data.publicUrl}
                                  alt={`${label} · ${product.name}`}
                                  width={width}
                                  height={height}
                                  loading="lazy"
                                />

                              </figure>
                            )
                          )}

                        </div>

                        <div className={styles.productActions}>

                          <form action={togglePanoramaVisibility}>

                            <input
                              type="hidden"
                              name="product_id"
                              value={product.id}
                            />

                            <input
                              type="hidden"
                              name="categoria"
                              value={params.categoria ?? ""}
                            />
              <input type="hidden" name="vista" value={params.vista ?? ""} />

                            <input
                              type="hidden"
                              name="estado"
                              value={params.estado ?? ""}
                            />

                            <input
                              type="hidden"
                              name="enabled"
                              value={String(!image.enabled)}
                            />

                            <button
                              type="submit"
                              className="admin-action-button"
                            >
                              {image.enabled
                                ? "Desactivar escaparate"
                                : "Habilitar escaparate"}
                            </button>

                          </form>

                        </div>

                      </>
                    )}

                  </div>

                </details>
              );
            })}

            {!visible.length && (
              <div className={styles.notice}>
                No se encontraron productos para estos filtros.
              </div>
            )}

          </>
        )}

      </div>
    </main>
  );
}
