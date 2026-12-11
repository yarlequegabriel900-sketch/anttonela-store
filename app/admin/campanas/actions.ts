"use server";

import { requireAdmin } from "@/utils/require-admin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function media(value: string, extensions: string) {
  if (value.length > 2048) return false;
  if (new RegExp(`^/colecciones/[a-z0-9_-]+\\.(${extensions})$`, "i").test(value)) return true;
  try {
    const url = new URL(value);
    const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
    return url.origin === storage.origin &&
      new RegExp(`^/storage/v1/object/public/campaign-media/[a-z0-9-]+\\.(${extensions})$`, "i")
        .test(url.pathname) && !url.search && !url.hash;
  } catch {
    return false;
  }
}

function limaDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00-05:00");
  if (!Number.isFinite(date.getTime())) return null;
  const local = new Date(date.getTime() - 5 * 3600000).toISOString().slice(0, 16);
  return local === value ? date : null;
}

export async function saveCampaign(_previous: string, form: FormData): Promise<string> {
  const { supabase } = await requireAdmin();
  if (form.has("uploading")) return "Espera a que terminen las cargas antes de guardar.";
  const read = (key: string) => String(form.get(key) ?? "").trim();
  const slug = read("slug");
  const title = read("title");
  const notice = read("notice");
  const desktopVideo = read("desktop_video");
  const mobileVideo = read("mobile_video");
  const poster = read("poster");
  const starts = limaDate(read("starts_at"));
  const ends = limaDate(read("ends_at"));
  const enabled = form.get("enabled") === "on";
  const productIds = [...new Set(form.getAll("product_ids").map(String))];

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60 || !title || title.length > 80 || notice.length > 160) {
    return "Revisa el nombre, el identificador y el texto del aviso.";
  }
  if (!media(desktopVideo, "mp4") || !media(mobileVideo, "mp4") || !media(poster, "webp|png|jpe?g")) {
    return "Selecciona el video MP4 para cada pantalla y una imagen de portada.";
  }
  if (!starts || !ends || ends <= starts) return "La fecha de fin debe ser posterior a la de inicio.";
  if (!productIds.length || productIds.length > 100 ||
      productIds.some(id => !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) {
    return "Selecciona entre 1 y 100 prendas.";
  }

  const { data: products, error: productsError } = await supabase.from("products")
    .select("id").in("id", productIds).eq("status", "published");
  if (productsError || products?.length !== productIds.length) {
    return "Hay prendas que ya no están publicadas. Actualiza la selección.";
  }

  const values = {
    slug, title, notice, enabled, poster, desktop_video: desktopVideo, mobile_video: mobileVideo,
    product_ids: productIds, starts_at: starts.toISOString(), ends_at: ends.toISOString(),
  };
  const original = read("original");
  const save = original
    ? supabase.from("store_campaigns").update(values).eq("slug", original)
    : supabase.from("store_campaigns").insert(values);
  const { data, error } = await save.select("slug").single();

  if (error?.code === "23505") return "Ya existe una campaña con ese identificador.";
  if (error || !data) return "No se pudo guardar la campaña. Intenta nuevamente.";

  revalidatePath("/");
  revalidatePath("/catalogo");
  revalidatePath("/admin/campanas");
  redirect("/admin/campanas?editar=" + encodeURIComponent(data.slug) + "&guardado=1");
}
