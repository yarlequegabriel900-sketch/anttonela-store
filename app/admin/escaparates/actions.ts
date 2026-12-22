"use server";

import sharp from "sharp";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import { PANORAMA_BUCKET } from "@/utils/collection-panoramas";
import { createAutomaticCollectionPanorama } from "@/utils/automatic-collection-panoramas";
import { enqueuePanoramaJob } from "@/utils/panorama-jobs";
import { triggerPanoramaWorkflow } from "@/utils/trigger-panorama-workflow";
const page = "/admin/escaparates";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function returnTo(form: FormData, extra: Record<string, string>) {
  const query = new URLSearchParams(extra);
  for (const key of ["categoria", "estado", "q", "vista"]) {
    const value = String(form.get(key) ?? "");
    if (value) query.set(key, value);
  }
  return page + "?" + query.toString();
}

async function panorama(value: FormDataEntryValue | null, width: number, height: number) {
  if (!(value instanceof File) || !value.size || value.size > 10_000_000) throw new Error("Adjunta ambas imágenes, de hasta 10 MB por archivo.");
  const { data, info } = await sharp(Buffer.from(await value.arrayBuffer()), { limitInputPixels: 15_000_000 })
    .rotate().webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height) throw new Error(`La imagen debe medir ${width} × ${height} píxeles.`);
  return data;
}

async function masterPanoramas(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || !value.size || value.size > 15_000_000) {
    throw new Error("Adjunta una imagen maestra de hasta 15 MB.");
  }
  const source = Buffer.from(await value.arrayBuffer());
  const image = sharp(source, { limitInputPixels: 30_000_000 }).rotate();
  const metadata = await image.metadata();
  if (!metadata.width || !metadata.height) throw new Error("La imagen maestra no es válida.");
  return [
    await image.clone().resize(1920, 430, { fit: "cover", position: "centre" }).webp({ quality: 86 }).toBuffer(),
    await image.clone().resize(780, 600, { fit: "cover", position: "centre" }).webp({ quality: 86 }).toBuffer(),
  ] as const;
}

function refresh() {
  revalidateTag("collection-panoramas");
  revalidatePath("/");
  revalidatePath(page);
}

export async function prepareExistingPanoramas(form: FormData) {
  const { supabase } = await requireAdmin();
  const ids = [...new Set(form.getAll("product_id").map(String).filter(id => uuid.test(id)))].slice(0, 5);
  if (!ids.length) redirect(returnTo(form, { error: "Selecciona productos pendientes" }));
  const counts = { created: 0, replaced: 0, existing: 0, unsupported: 0, error: 0 };
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) redirect(page + "?error=Configuración+de+almacenamiento+no+disponible");
  const origin = new URL(base).origin;
  for (const id of ids) {
    const { data: product, error } = await supabase.from("products")
      .select("id,product_images(image_url,sort_order)").eq("id", id).eq("status", "published").maybeSingle();
    if (error || !product) { counts.error++; continue; }
    const sources: Buffer[] = [];
    const photos = [...(product.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order).slice(0, 5);
    for (const photo of photos) {
      try {
        const url = new URL(photo.image_url, base);
        const prefix = "/storage/v1/object/public/product-images/";
        if (url.origin !== origin || !url.pathname.startsWith(prefix)) continue;
        const path = decodeURIComponent(url.pathname.slice(prefix.length));
        if (!path.startsWith(id + "/") || path.split("/").some(part => part === ".." || part === ".")) continue;
        const { data, error: downloadError } = await supabase.storage.from("product-images").download(path);
        if (!downloadError && data && data.size <= 10_000_000) sources.push(Buffer.from(await data.arrayBuffer()));
      } catch { /* Skip unavailable or invalid image URLs. */ }
    }
    const result = sources.length ? await createAutomaticCollectionPanorama(supabase, id, sources) : "unsupported";
    counts[result]++;
  }
  refresh();
  redirect(returnTo(form, { preparados: String(counts.created), existentes: String(counts.existing),
    incompatibles: String(counts.unsupported), fallidos: String(counts.error) }));
}

export async function regeneratePanorama(form: FormData) {
  const { supabase } = await requireAdmin();
  const id = String(form.get("product_id") || "");
  if (!uuid.test(id)) redirect(page + "?error=Producto+inválido");
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) redirect(page + "?error=Configuración+de+almacenamiento+no+disponible");
  const origin = new URL(base).origin;
  const { data: product } = await supabase.from("products")
    .select("id,product_images(image_url,sort_order)").eq("id", id).eq("status", "published").maybeSingle();
  if (!product) redirect(page + "?error=Producto+no+encontrado");
  const sources: { buffer: Buffer; ratio: number }[] = [];
  const photos = [...(product.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order).slice(0, 5);
  for (const photo of photos) {
    try {
      const url = new URL(photo.image_url, base);
      const prefix = "/storage/v1/object/public/product-images/";
      if (url.origin !== origin || !url.pathname.startsWith(prefix)) continue;
      const path = decodeURIComponent(url.pathname.slice(prefix.length));
      if (!path.startsWith(id + "/") || path.split("/").some(part => part === ".." || part === ".")) continue;
      const { data, error } = await supabase.storage.from("product-images").download(path);
      if (!error && data && data.size <= 10_000_000) {
        const buffer = Buffer.from(await data.arrayBuffer());
        const metadata = await sharp(buffer).metadata();
        sources.push({ buffer, ratio: (metadata.width ?? 0) / Math.max(1, metadata.height ?? 1) });
      }
    } catch { /* Omitir fotos no válidas. */ }
  }
  sources.sort((a, b) => b.ratio - a.ratio);
  const result = sources.length
    ? await createAutomaticCollectionPanorama(supabase, id, sources.filter(source => source.ratio >= 0.62).map(source => source.buffer), true)
    : "unsupported";
  refresh();
  redirect(returnTo(form, result === "replaced" ? { guardado: "1" } : { error: "No se encontró una foto compatible" }));
}

export async function regeneratePanoramasBatch(form: FormData) {
  const { supabase } = await requireAdmin();
  const ids = [...new Set(form.getAll("regenerate_product_id").map(String).filter(id => uuid.test(id)))].slice(0, 25);
  if (!ids.length) redirect(returnTo(form, { error: "Selecciona los códigos que quieres regenerar" }));
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) redirect(page + "?error=Configuración+de+almacenamiento+no+disponible");
  const origin = new URL(base).origin;
  let regenerated = 0;
  let failed = 0;
  for (const id of ids) {
    const { data: product } = await supabase.from("products")
      .select("id,product_images(image_url,sort_order)").eq("id", id).eq("status", "published").maybeSingle();
    if (!product) { failed++; continue; }
    const sources: Buffer[] = [];
    const photos = [...(product.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order).slice(0, 5);
    for (const photo of photos) {
      try {
        const url = new URL(photo.image_url, base);
        const prefix = "/storage/v1/object/public/product-images/";
        if (url.origin !== origin || !url.pathname.startsWith(prefix)) continue;
        const path = decodeURIComponent(url.pathname.slice(prefix.length));
        if (!path.startsWith(id + "/") || path.split("/").some(part => part === ".." || part === ".")) continue;
        const { data, error } = await supabase.storage.from("product-images").download(path);
        if (!error && data && data.size <= 10_000_000) sources.push(Buffer.from(await data.arrayBuffer()));
      } catch { /* Ignorar una foto dañada y continuar con las demás. */ }
    }
    const result = sources.length ? await createAutomaticCollectionPanorama(supabase, id, sources, true) : "unsupported";
    if (result === "replaced" || result === "created") regenerated++; else failed++;
  }
  refresh();
  redirect(returnTo(form, { regenerados: String(regenerated), fallidos: String(failed) }));
}

export async function uploadPanoramas(form: FormData) {
  const { supabase } = await requireAdmin();
  const id = String(form.get("product_id"));
  if (!uuid.test(id)) throw new Error("Producto inválido.");
  const storage = supabase.storage.from(PANORAMA_BUCKET);
  const version = id + "/" + crypto.randomUUID();
  const paths = [version + "/desktop.webp", version + "/mobile.webp"];
  const uploaded: string[] = [];
  let failure = "";
  try {
    const files = form.get("master") instanceof File && (form.get("master") as File).size
      ? await masterPanoramas(form.get("master"))
      : await Promise.all([panorama(form.get("desktop"), 1920, 430), panorama(form.get("mobile"), 780, 600)]);
    for (const [index, file] of files.entries()) {
      const { error } = await storage.upload(paths[index], file, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) throw new Error("No se pudo almacenar la imagen.");
      uploaded.push(paths[index]);
    }
    const revision = {
      desktop_path: paths[0], mobile_path: paths[1],
      approved: false, updated_at: new Date().toISOString(),
    };
    const { error, data } = await supabase.from("collection_panoramas")
      .insert({ product_id: id, ...revision }).select("id");
    if (error || data?.length !== 1) throw new Error("No se pudo guardar la revisión. Vuelve a abrir el producto e inténtalo otra vez.");
  } catch (error) {
    if (uploaded.length) await storage.remove(uploaded);
    failure = error instanceof Error ? error.message : "Error al procesar los archivos.";
  }
  refresh();
  redirect(returnTo(form, failure ? { error: failure } : { guardado: "1" }));
}

export async function reviewPanoramas(form: FormData) {
  const { supabase } = await requireAdmin();
  const paths = [...new Set(form.getAll("products").map(String).filter(path => {
    const [product, revision, name, extra] = path.split("/");
    return uuid.test(product) && uuid.test(revision) && name === "desktop.webp" && extra === undefined;
  }))].slice(0, 500);
  const operation = form.get("operation");
  const patch = operation === "approve" ? { approved: true } : operation === "reject" ? { approved: false }
    : operation === "enable" ? { enabled: true } : operation === "disable" ? { enabled: false } : null;
  if (!paths.length || !patch) redirect(returnTo(form, { error: "Selecciona productos y una acción" }));
  const { data, error } = await supabase.from("collection_panoramas").update(patch).in("desktop_path", paths).select("product_id");
  refresh();
  redirect(returnTo(form, error ? { error: "No se pudo actualizar la selección" } : data?.length !== paths.length
    ? { error: "Una o más panorámicas cambiaron. Revisa las versiones actuales." } : { guardado: "1" }));
}
export async function togglePanoramaVisibility(form: FormData) {
  const { supabase } = await requireAdmin();

  const productId = String(form.get("product_id") ?? "");
  const enabled = form.get("enabled") === "true";

  if (!uuid.test(productId)) {
    redirect(returnTo(form, {
      error: "Producto inválido"
    }));
  }

  const { data, error } = await supabase
    .from("collection_panoramas")
    .update({ enabled })
    .eq("product_id", productId)
    .eq("source_type", "studio_ai")
    .select("product_id");

  refresh();

  redirect(returnTo(form,
    error || data?.length !== 1
      ? { error: "No se pudo actualizar la visibilidad" }
      : { guardado: "1" }
  ));
}
export async function requestPanoramaRegeneration(form: FormData) {
  const { supabase } = await requireAdmin();

  const productId = String(form.get("product_id") ?? "");

  if (!uuid.test(productId)) {
    redirect(returnTo(form, {
      error: "Producto invalido"
    }));
  }

  const { data: panoramas, error: lookupError } = await supabase
    .from("collection_panoramas")
    .select("id")
    .eq("product_id", productId)
    .eq("source_type", "studio_ai")
    .order("updated_at", { ascending: false })
    .limit(1);

  if (lookupError) {
    redirect(returnTo(form, {
      error: "No se pudo consultar el escaparate"
    }));
  }

  try {
    const result = await enqueuePanoramaJob(
      supabase,
      productId,
      panoramas?.length ? "regenerate" : "generate",
    );
    if (!result.created) {
      redirect(returnTo(form, { error: "Este producto ya tiene una solicitud activa" }));
    }
    refresh();
    redirect(returnTo(form, result.dispatched
      ? { guardado: "1" }
      : { guardado: "1", aviso: "Solicitud creada; se procesará en el siguiente ciclo automático." }));
  } catch (error) {
    redirect(returnTo(form, {
      error: error instanceof Error ? error.message : "No se pudo solicitar la generacion",
    }));
  }
}

export async function requestPanoramaRegenerationBatch(form: FormData) {
  const { supabase } = await requireAdmin();
  const ids = [...new Set(form.getAll("regenerate_product_id").map(String).filter(id => uuid.test(id)))].slice(0, 25);
  if (!ids.length) redirect(returnTo(form, { error: "Selecciona al menos un escaparate para regenerar" }));

  const { error } = await supabase.from("panorama_jobs").insert(
    ids.map(product_id => ({ product_id, operation: "regenerate", status: "pending" }))
  );
  if (error && error.code !== "23505") {
    redirect(returnTo(form, { error: "No se pudieron crear las solicitudes de regeneración" }));
  }
  await triggerPanoramaWorkflow();
  refresh();
  redirect(returnTo(form, { guardado: "1" }));
}

export async function auditExistingPanoramas(form: FormData) {
  const { supabase } = await requireAdmin();
  const { data: panoramas, error } = await supabase
    .from("collection_panoramas")
    .select("product_id,desktop_path")
    .eq("source_type", "studio_ai");
  if (error) redirect(returnTo(form, { error: "No se pudieron revisar los escaparates existentes" }));

  const bucket = supabase.storage.from(PANORAMA_BUCKET);
  let marked = 0;
  for (const panorama of panoramas ?? []) {
    try {
      const { data: file, error: downloadError } = await bucket.download(panorama.desktop_path);
      if (downloadError || !file) continue;
      const { data, info } = await sharp(Buffer.from(await file.arrayBuffer()))
        .resize(192, 43, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let pale = 0;
      for (let index = 0; index < data.length; index += info.channels) {
        if (data[index] > 242 && data[index + 1] > 242 && data[index + 2] > 242) pale++;
      }
      const ratio = pale / (info.width * info.height);
      if (ratio < 0.035) continue;
      const { error: jobError } = await supabase.from("panorama_jobs").insert({
        product_id: panorama.product_id,
        operation: "regenerate",
        status: "failed",
        error_message: "REVISION_VISUAL: se detectaron espacios blancos anómalos en el escaparate",
      });
      if (!jobError || jobError.code === "23505") marked++;
    } catch { /* Una imagen dañada no debe detener la auditoría completa. */ }
  }
  refresh();
  redirect(returnTo(form, { auditados: String(marked) }));
}
