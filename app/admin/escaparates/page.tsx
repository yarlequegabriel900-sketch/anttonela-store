import Link from "next/link";
import { requireAdmin } from "@/utils/require-admin";
import { PANORAMA_BUCKET } from "@/utils/collection-panoramas";
import { prepareExistingPanoramas, regeneratePanorama, regeneratePanoramasBatch, reviewPanoramas, uploadPanoramas } from "./actions";
import SeleccionarTodas from "./SeleccionarTodas";
import styles from "./escaparates.module.css";
import "../admin.css";

type Panorama = { product_id: string; desktop_path: string; mobile_path: string; approved: boolean; enabled: boolean; updated_at: string };

export default async function EscaparatesPage({ searchParams }: {
  searchParams: Promise<{ categoria?: string; estado?: string; error?: string; guardado?: string; preparados?: string; existentes?: string; incompatibles?: string; fallidos?: string; regenerados?: string }>;
}) {
  const params = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data: categories }, { data: products, error }, { data: panoramas, error: panoramaError }] = await Promise.all([
    supabase.from("categories").select("id,name").eq("active", true).order("name"),
    supabase.from("products").select("id,code,name,category_id,product_images(image_url)")
      .eq("status", "published").order("created_at", { ascending: false }),
    supabase.from("collection_panoramas").select("product_id,desktop_path,mobile_path,approved,enabled,updated_at").returns<Panorama[]>(),
  ]);
  const byId = new Map<string, Panorama>();
  for (const photo of panoramas ?? []) {
    const previous = byId.get(photo.product_id);
    if (!previous || photo.updated_at > previous.updated_at) byId.set(photo.product_id, photo);
  }
  const storage = supabase.storage.from(PANORAMA_BUCKET);
  const categoryProducts = (products ?? []).filter(product => !params.categoria || product.category_id === params.categoria);
  const ready = categoryProducts.filter(product => byId.has(product.id)).length;
  const approved = categoryProducts.filter(product => byId.get(product.id)?.approved).length;
  const reviewCodes = categoryProducts.filter(product => {
    const image = byId.get(product.id);
    return image && !image.approved;
  }).map(product => product.code);
  const visible = categoryProducts.filter(product => {
    const image = byId.get(product.id);
    switch (params.estado) {
      case "pendiente": return !image;
      case "revision": return image && !image.approved;
      case "aprobada": return image?.approved;
      case "desactivada": return image && !image.enabled;
      default: return true;
    }
  });

  const missingMigration = panoramaError && ["42P01", "PGRST205"].includes(panoramaError.code);
  return <main className={styles.page}>
    <div className={styles.content}>
      <Link href="/admin" className={styles.back}>← Volver al administrador</Link>
      <h1>Gestión de escaparates</h1>
      <p>Al publicar una prenda, las fotos panorámicas compatibles y las verticales con fondo uniforme pueden generar ambos formatos para revisión. Las fotos con fondos complejos requieren una panorámica preparada aparte.</p>
      {params.error && <p className={styles.notice} role="alert">{params.error}</p>}
      {params.guardado && <p className={styles.notice} role="status">Cambios guardados.</p>}
      {params.regenerados !== undefined && <p className={styles.notice} role="status">Regenerados {Number(params.regenerados) || 0} códigos · Fallidos {Number(params.fallidos) || 0}.</p>}
      {params.preparados !== undefined && <p className={styles.notice} role="status">Preparados {Number(params.preparados) || 0} · Ya existentes {Number(params.existentes) || 0} · Sin foto compatible {Number(params.incompatibles) || 0} · Errores {Number(params.fallidos) || 0}.</p>}
      {error || panoramaError ? <div className={styles.notice} role="alert">{missingMigration
        ? "La tabla de escaparates todavía no está disponible. Comprueba que la migración 013 esté aplicada en Supabase."
        : "No se pudo cargar la gestión de escaparates. Revisa la conexión y los permisos de Supabase."}</div> : <>
        <p>{categoryProducts.length} publicados · {ready} con panorámicas · {categoryProducts.length - ready} pendientes · {approved} aprobados</p>
        {reviewCodes.length > 0 && <p className={styles.notice} role="status">
          Códigos en revisión: {reviewCodes.slice(0, 30).join(", ")}{reviewCodes.length > 30 ? ` · +${reviewCodes.length - 30} más` : ""}
        </p>}
        <div className={styles.filters}>
          <div className={styles.filterGroup}>
            <span>Categoría</span>
            <div className={styles.filterButtons}>
              {[{ id: "", name: "Todas" }, ...(categories ?? [])].map(category => {
                const href = "/admin/escaparates?" + new URLSearchParams({ ...(params.estado ? { estado: params.estado } : {}), ...(category.id ? { categoria: category.id } : {}) }).toString();
                return <Link className={params.categoria === category.id ? styles.filterButtonActive : styles.filterButton} href={href} key={category.id || "all-categories"}>{category.name}</Link>;
              })}
            </div>
          </div>
          <div className={styles.filterGroup}>
            <span>Estado</span>
            <div className={styles.filterButtons}>
              {[{ id: "", name: "Todos" }, { id: "pendiente", name: "Sin panorámicas" }, { id: "revision", name: "En revisión" }, { id: "aprobada", name: "Aprobadas" }, { id: "desactivada", name: "Desactivadas" }].map(status => {
                const href = "/admin/escaparates?" + new URLSearchParams({ ...(params.categoria ? { categoria: params.categoria } : {}), ...(status.id ? { estado: status.id } : {}) }).toString();
                return <Link className={params.estado === status.id ? styles.filterButtonActive : styles.filterButton} href={href} key={status.id || "all-statuses"}>{status.name}</Link>;
              })}
            </div>
          </div>
        </div>
        <form id="panorama-batch" action={reviewPanoramas} className="admin-actions">
          <input type="hidden" name="categoria" value={params.categoria ?? ""} />
          <input type="hidden" name="estado" value={params.estado ?? ""} />
          <SeleccionarTodas />
          <button className="admin-action-button" name="operation" value="approve">Aprobar selección</button>
          <button className="admin-action-button" name="operation" value="reject">Volver a revisión</button>
          <button className="admin-action-button" name="operation" value="enable">Activar selección</button>
          <button className="admin-action-button" name="operation" value="disable">Desactivar selección</button>
        </form>
        {reviewCodes.length > 0 && <form action={regeneratePanoramasBatch} className={styles.generate}>
          <input type="hidden" name="categoria" value={params.categoria ?? ""} />
          <input type="hidden" name="estado" value={params.estado ?? ""} />
          {reviewCodes.slice(0, 25).map(code => {
            const product = categoryProducts.find(item => item.code === code);
            return product ? <input key={product.id} type="hidden" name="regenerate_product_id" value={product.id} /> : null;
          })}
          <button className="admin-action-button" type="submit">Regenerar códigos en revisión</button>
          <span>Regenera directamente los códigos mostrados en el aviso.</span>
        </form>}
        <form id="panorama-regenerate" action={regeneratePanoramasBatch} className={styles.generate}>
          <input type="hidden" name="categoria" value={params.categoria ?? ""} />
          <input type="hidden" name="estado" value={params.estado ?? ""} />
          <button className="admin-action-button">Regenerar selección</button>
          <span>Selecciona los códigos con un encuadre incorrecto. Máximo 25 por lote.</span>
        </form>
        <form id="panorama-generate" action={prepareExistingPanoramas} className={styles.generate}>
          <input type="hidden" name="categoria" value={params.categoria ?? ""} />
          <input type="hidden" name="estado" value={params.estado ?? ""} />
          <button className="admin-action-button">Preparar seleccionados</button>
          <span>Marca hasta 5 prendas sin panorámicas. Se guardarán para revisión.</span>
        </form>
        {visible.map(product => {
          const image = byId.get(product.id);
          const original = product.product_images?.[0]?.image_url;
          return <details key={product.id} className={styles.card}>
            <summary>{product.code} · {product.name} · {image ? (image.approved ? "Aprobada" : "En revisión") + (image.enabled ? "" : " · Desactivada") : "Sin panorámicas"}</summary>
            {original && <p><a href={original}>Ver foto original</a></p>}
            {!image && <label><input type="checkbox" form="panorama-generate" name="product_id" value={product.id} /> Seleccionar para preparar</label>}
            {image && <>
              <label><input type="checkbox" form="panorama-regenerate" name="regenerate_product_id" value={product.id} /> Regenerar este código</label>
              <label><input type="checkbox" form="panorama-batch" name="products" value={image.desktop_path} /> Seleccionar para revisión por lotes</label>
              <form action={regeneratePanorama}>
                <input type="hidden" name="categoria" value={params.categoria ?? ""} />
                <input type="hidden" name="estado" value={params.estado ?? ""} />
                <input type="hidden" name="product_id" value={product.id} />
                <button className="admin-action-button">Regenerar automáticamente</button>
              </form>
              <div style={{ display: "grid", gap: 12, marginBlock: 12 }}>
                {([["Escritorio", image.desktop_path, 1920, 430], ["Móvil", image.mobile_path, 780, 600]] as const).map(([label, path, width, height]) => (
                  <figure key={label} style={{ margin: 0, maxWidth: label === "Móvil" ? 390 : 900 }}>
                    <figcaption>{label}</figcaption>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={storage.getPublicUrl(path).data.publicUrl} alt={label + " · " + product.name}
                      width={width} height={height} loading="lazy" style={{ width: "100%", height: "auto" }} />
                  </figure>
                ))}
              </div>
            </>}
            <form action={uploadPanoramas} className="admin-form-grid">
              <input type="hidden" name="product_id" value={product.id} />
              <input type="hidden" name="categoria" value={params.categoria ?? ""} />
              <input type="hidden" name="estado" value={params.estado ?? ""} />
              <label>Imagen maestra · 1920 × 1080 recomendado <input required name="master" type="file" accept="image/*" /></label>
              <span>El sistema generará automáticamente escritorio 1920 × 430 y móvil 780 × 600.</span>
              <button className="admin-action-button">Guardar para revisión</button>
            </form>
          </details>;
        })}
        {!visible.length && <p>No hay productos para estos filtros.</p>}
      </>}
    </div>
  </main>;
}
