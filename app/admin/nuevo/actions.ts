import "server-only";
import { consultarDetalleStockERP } from "@/utils/erp-stock";
import { requireAdmin } from "@/utils/require-admin";
import { revalidatePath } from "next/cache";
import { prepareUploadedProductPhotos } from "@/utils/prepare-uploaded-product-photos";
import { refreshPublicCatalog } from "@/utils/refresh-pilot-catalog";
import { validateProductClassification } from "../product-classification";
import { enqueuePanoramaJob } from "@/utils/panorama-jobs";
export async function crearProducto(formData: FormData) {
  const { supabase } = await requireAdmin();
  
const codigoIngresado = String(
  formData.get("code") || ""
).trim().toUpperCase();

const code = /^\d{1,4}$/.test(codigoIngresado)
  ? "A" + codigoIngresado.padStart(4, "0")
  : codigoIngresado;

if (!/^A\d{4}$/.test(code)) {
  throw new Error("Código de producto inválido");
}

  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const fabric = String(formData.get("fabric") || "").trim();
  const price_dozen = Number(formData.get("price_dozen"));
  const { classification } = await validateProductClassification(supabase, formData);
  

const stockData = await consultarDetalleStockERP([code]);
const stockItem = stockData[code];

if (
  stockItem?.found !== true ||
  !Number.isSafeInteger(stockItem.units) ||
  stockItem.units < 0
) {
  throw new Error("Stock no verificable para " + code);
}

// Se conserva como copia de compatibilidad en Supabase.
// La disponibilidad pública debe consultarse del ERP.
const stock_units = stockItem.units;


  const slug = `${name}-${code}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const images = await prepareUploadedProductPhotos(formData);
  const { data: product, error } = await supabase
  .from("products")
  .insert({
  code,
  name,
  slug,
  description,
  fabric,
  price_dozen,
  stock_units,
  ...classification,
  status: "published",
  featured: false,
})
  .select("id")
  .single();

  if (error) {
    throw new Error(error.message);
  }
  for (let index = 0; index < images.length; index++) {
  const filePath = `${product.id}/${crypto.randomUUID()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from("product-images")
    .upload(filePath, images[index], {
      contentType: "image/webp",
      cacheControl: "2592000",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Error al subir imagen: ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from("product-images")
    .getPublicUrl(filePath);

  const { error: imageError } = await supabase
    .from("product_images")
    .insert({
      product_id: product.id,
      image_url: publicUrlData.publicUrl,
      sort_order: index,
    });

  if (imageError) {
    throw new Error(`Error al guardar imagen: ${imageError.message}`);
  }
}

  // The database trigger remains the source of truth. This idempotent
  // fallback also wakes the worker immediately when the trigger is unavailable.
  await enqueuePanoramaJob(supabase, product.id, "generate");

  revalidatePath("/admin/escaparates");
  revalidatePath("/catalogo");
  revalidatePath("/admin");

  refreshPublicCatalog();
}
