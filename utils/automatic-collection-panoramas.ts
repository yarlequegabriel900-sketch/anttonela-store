import "server-only";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PANORAMA_BUCKET } from "./collection-panoramas";

// Extend only a demonstrably uniform studio background. Busy backgrounds
// require a separately composed photograph and remain pending.
async function uniformEdgeColor(data: Buffer) {
  const { data: pixels } = await sharp(data).toColourspace("srgb").removeAlpha().resize(64, 128, { fit: "fill" })
    .raw().toBuffer({ resolveWithObject: true });
  const samples: number[][] = [];
  for (let y = 0; y < 128; y++) {
    for (const x of [0, 1, 62, 63]) {
      const offset = (y * 64 + x) * 3;
      samples.push([pixels[offset], pixels[offset + 1], pixels[offset + 2]]);
    }
  }
  const color = [0, 1, 2].map(channel => Math.round(samples.reduce((sum, pixel) => sum + pixel[channel], 0) / samples.length));
  const differences = samples.map(pixel => Math.max(...pixel.map((value, channel) => Math.abs(value - color[channel]))));
  if (Math.max(...differences) > 24 || differences.reduce((a, b) => a + b, 0) / differences.length > 7) return null;
  return { r: color[0], g: color[1], b: color[2] };
}

export async function prepareCollectionPanorama(source: Buffer, force = true) {
  const image = sharp(source, { limitInputPixels: 60_000_000 });
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) !== 1 || !metadata.width || !metadata.height) return null;
  const { data, info } = await image.rotate().toBuffer({ resolveWithObject: true });
  const ratio = info.width / info.height;
  const target = 1920 / 430;
  if (ratio < target * 0.9 || ratio > target / 0.9) {
    if (info.width < 600 || info.height < 600 || ratio > 1.9) return null;
    const background = await uniformEdgeColor(data);
    if (!background && force) {
      // Difficult backgrounds use the original photo as a continuous cover.
      // This removes the visible inner rectangle while preserving proportions.
      const desktop = await sharp(data).resize(1920, 430, { fit: "cover", position: "centre" })
        .webp({ quality: 86 }).toBuffer();
      const mobile = await sharp(data).resize(780, 600, { fit: "cover", position: "centre" })
        .webp({ quality: 86 }).toBuffer();
      return [desktop, mobile] as const;
    }
    if (!background) return null;
    const render = async (width: number, height: number, anchor: number) => {
      const foreground = await sharp(data).resize({ width, height, fit: "inside" }).toBuffer({ resolveWithObject: true });
      const left = Math.max(0, Math.min(width - foreground.info.width, Math.round(width * anchor - foreground.info.width / 2)));
      return sharp({ create: { width, height, channels: 3, background } })
        .composite([{ input: foreground.data, left, top: Math.round((height - foreground.info.height) / 2) }])
        .webp({ quality: 86 }).toBuffer();
    };
    return [await render(1920, 430, 0.68), await render(780, 600, 0.5)] as const;
  }
  if (info.width < 1280) return null;

  const desktop = await sharp(data).resize(1920, 430, { fit: "cover", position: "centre" })
    .webp({ quality: 86 }).toBuffer();
  // Keep the right-hand subject area of the wide photograph in the mobile crop.
  const width = Math.min(info.width, Math.round(info.height * 780 / 600));
  const left = Math.min(info.width - width, Math.max(0, Math.round(info.width * 0.68 - width / 2)));
  const mobile = await sharp(data).extract({ left, top: 0, width, height: info.height })
    .resize(780, 600, { fit: "cover" }).webp({ quality: 86 }).toBuffer();
  return [desktop, mobile] as const;
}

// Drafts are created once, never replacing an existing reviewed version.
// A failed optional draft must not prevent the product from being saved.
export async function createAutomaticCollectionPanorama(supabase: SupabaseClient, productId: string, sources: Buffer[], replace = false, force = true) {
  const bucket = supabase.storage.from(PANORAMA_BUCKET);
  const uploaded: string[] = [];
  try {
    const { data: existing, error: lookupError } = replace
      ? await supabase.from("collection_panoramas").select("id,desktop_path,mobile_path").eq("product_id", productId).order("updated_at", { ascending: false }).limit(1).maybeSingle()
      : { data: null, error: null };
    if (lookupError) return "error" as const;
    let pair: Awaited<ReturnType<typeof prepareCollectionPanorama>> = null;
    for (const source of sources) {
      pair = await prepareCollectionPanorama(source, force);
      if (pair) break;
    }
    if (!pair) return "unsupported" as const;
    const prefix = `${productId}/${crypto.randomUUID()}`;
    const paths = [`${prefix}/desktop.webp`, `${prefix}/mobile.webp`];
    for (let index = 0; index < paths.length; index++) {
      const { error } = await bucket.upload(paths[index], pair[index], {
        contentType: "image/webp", cacheControl: "31536000", upsert: false,
      });
      if (error) throw error;
      uploaded.push(paths[index]);
    }
    const result = existing
      ? await supabase.from("collection_panoramas").update({ desktop_path: paths[0], mobile_path: paths[1], approved: false, updated_at: new Date().toISOString() }).eq("id", existing.id)
      : await supabase.from("collection_panoramas").insert({ product_id: productId, desktop_path: paths[0], mobile_path: paths[1], approved: false });
    const { error } = result;
    if (error) throw error;
    if (existing) await bucket.remove([existing.desktop_path, existing.mobile_path]).catch(() => undefined);
    return existing ? "replaced" : "created";
  } catch {
    if (uploaded.length) await bucket.remove(uploaded).catch(() => undefined);
    console.warn("No se pudo preparar el escaparate automático; queda pendiente de revisión.");
    return "error" as const;
  }
}

export async function prepareAutomaticCollectionFromForm(supabase: SupabaseClient, productId: string, form: FormData) {
  const files = form.getAll("images").filter((value): value is File => value instanceof File && value.size > 0);
  if (!files.length) return;
  try {
    const sources = await Promise.all(files.map(async file => {
      const buffer = Buffer.from(await file.arrayBuffer());
      const metadata = await sharp(buffer).metadata();
      return { buffer, ratio: (metadata.width ?? 0) / Math.max(1, metadata.height ?? 1) };
    }));
    // Prefer the source that already resembles a banner. This avoids choosing
    // the first portrait photo when a later product photo has a wider, cleaner composition.
    sources.sort((a, b) => b.ratio - a.ratio);
    // Do not discard portrait gallery photos here. The panorama renderer's
    // forced cover fallback preserves them as their own slide instead of
    // replacing the previous photo or silently skipping the upload.
    const compatible = sources.map(source => source.buffer);
    // Every newly uploaded gallery photo becomes its own collection slide.
    for (const source of compatible) await createAutomaticCollectionPanorama(supabase, productId, [source]);
  } catch {
    console.warn("No se pudieron leer las fotos para el escaparate automático.");
  }
}
