"use server";

import sharp from "sharp";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import { PANORAMA_BUCKET } from "@/utils/collection-panoramas";

const page = "/admin/escaparates";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function panorama(value: FormDataEntryValue | null, width: number, height: number) {
  if (!(value instanceof File) || !value.size || value.size > 10_000_000) throw new Error("Adjunta ambas imágenes, de hasta 10 MB por archivo.");
  const { data, info } = await sharp(Buffer.from(await value.arrayBuffer()), { limitInputPixels: 15_000_000 })
    .rotate().webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height) throw new Error(`La imagen debe medir ${width} × ${height} píxeles.`);
  return data;
}

function refresh() {
  revalidateTag("collection-panoramas");
  revalidatePath("/");
  revalidatePath(page);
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
    const { data: current, error: readError } = await supabase.from("collection_panoramas")
      .select("desktop_path").eq("product_id", id).maybeSingle();
    if (readError) throw new Error("No se pudo consultar el escaparate.");
    const files = await Promise.all([panorama(form.get("desktop"), 1920, 430), panorama(form.get("mobile"), 780, 600)]);
    for (const [index, file] of files.entries()) {
      const { error } = await storage.upload(paths[index], file, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) throw new Error("No se pudo almacenar la imagen.");
      uploaded.push(paths[index]);
    }
    const update = {
      desktop_path: paths[0], mobile_path: paths[1],
      approved: false, updated_at: new Date().toISOString(),
    };
    const table = supabase.from("collection_panoramas");
    const { error, data } = await (current
      ? table.update(update).eq("product_id", id).eq("desktop_path", current.desktop_path)
      : table.insert({ product_id: id, ...update })
    ).select("product_id");
    if (error || data?.length !== 1) throw new Error("No se pudo guardar la revisión. Vuelve a abrir el producto e inténtalo otra vez.");
  } catch (error) {
    if (uploaded.length) await storage.remove(uploaded);
    failure = error instanceof Error ? error.message : "Error al procesar los archivos.";
  }
  refresh();
  redirect(page + "?" + new URLSearchParams(failure ? { error: failure } : { guardado: "1" }));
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
  if (!paths.length || !patch) redirect(page + "?error=Selecciona+productos+y+una+acción");
  const { data, error } = await supabase.from("collection_panoramas").update(patch).in("desktop_path", paths).select("product_id");
  refresh();
  redirect(page + (error ? "?error=No+se+pudo+actualizar+la+selección" : data?.length !== paths.length
    ? "?error=Una+o+más+panorámicas+cambiaron.+Revisa+las+versiones+actuales." : "?guardado=1"));
}
