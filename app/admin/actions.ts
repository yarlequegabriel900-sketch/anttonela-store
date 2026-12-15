
"use server";

import { createClient } from "@/utils/supabase/server";
import { requireAdmin } from "@/utils/require-admin";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prepareUploadedProductPhotos } from "@/utils/prepare-uploaded-product-photos";
import { refreshPublicCatalog } from "@/utils/refresh-pilot-catalog";
import { validateProductClassification } from "./product-classification";
import { prepareAutomaticCollectionFromForm } from "@/utils/automatic-collection-panoramas";


export async function cerrarSesion() {
  const supabase = await createClient();

  await supabase.auth.signOut();

  redirect("/admin/login");
}

export async function actualizarProducto(formData: FormData) {

  const { supabase, user } = await requireAdmin();

  const id = String(formData.get("id") || "");
  const code = String(formData.get("code") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const fabric = String(formData.get("fabric") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const status = String(formData.get("status") || "draft");
  const priceDozen = Number(formData.get("price_dozen"));

  if (!id || !code || !name) {
    throw new Error("Faltan datos obligatorios del producto.");
  }
  if (!Number.isFinite(priceDozen) || priceDozen < 0) {
    throw new Error("Precio inválido.");
  }
  const { classification, preserveLegacy } = await validateProductClassification(supabase, formData, id);

  const images = await prepareUploadedProductPhotos(formData);
  const orden: unknown = JSON.parse(String(formData.get("image_order") ?? "null"));
  if (!Array.isArray(orden) || orden.some(clave => typeof clave !== "string")) {
    throw new Error("El orden de las imágenes no es válido.");
  }

  const { data: existentes, error: errorFotos } = await supabase
    .from("product_images").select("id, sort_order").eq("product_id", id);
  if (errorFotos) throw new Error("No se pudieron consultar las fotos del producto.");
  const publicadas = orden.filter(clave => clave !== "nueva");
  const retiradas = formData.getAll("removed_image_id").map(String);
  const originales = new Set([...publicadas, ...retiradas]);
  if (originales.size !== existentes.length ||
      originales.size !== publicadas.length + retiradas.length ||
      existentes.some(foto => !originales.has(foto.id)) ||
      orden.length - publicadas.length !== images.length) {
    throw new Error("La galería cambió. Recarga el producto antes de guardar.");
  }
  // ACTUALIZAR DATOS DEL PRODUCTO
  let update = supabase
    .from("products")
    .update({
  code,
  name,
  fabric,
  description,
  price_dozen: priceDozen,
  status,
  ...classification,
})
    .eq("id", id);
  if (preserveLegacy) {
    update = update.eq("category_id", classification.category_id).is("subcategory_slug", null);
  }
  const { data: savedProduct, error } = await update.select("id").maybeSingle();

  if (error) {
    throw new Error(`No se pudo actualizar el producto: ${error.message}`);
  }
  if (!savedProduct) throw new Error("El producto cambió. Recárgalo antes de guardarlo.");

  let nueva = 0;
  for (let posicion = 0; posicion < orden.length; posicion++) {
    const clave = orden[posicion];
    if (clave !== "nueva") {
      if (existentes.find(foto => foto.id === clave)?.sort_order === posicion) continue;
      const { error } = await supabase.from("product_images")
        .update({ sort_order: posicion }).eq("product_id", id).eq("id", clave);
      if (error) throw new Error("No se pudo guardar el orden de las imágenes.");
      continue;
    }

    const filePath = id + "/" + crypto.randomUUID() + ".webp";
    const bucket = supabase.storage.from("product-images");
    const { error: uploadError } = await bucket.upload(filePath, images[nueva++], {
      contentType: "image/webp", cacheControl: "2592000", upsert: false,
    });
    if (uploadError) throw new Error("No se pudo subir la imagen: " + uploadError.message);
    const { data } = bucket.getPublicUrl(filePath);
    const { error: imageError } = await supabase.from("product_images").insert({
      product_id: id, image_url: data.publicUrl, sort_order: posicion,
    });
    if (imageError) {
      await bucket.remove([filePath]);
      throw new Error("No se pudo guardar la imagen: " + imageError.message);
    }
  }

  if (retiradas.length) {
    const { data, error } = await supabase.from("product_images").delete()
      .eq("product_id", id).in("id", retiradas).select("id");
    if (error || data?.length !== retiradas.length) {
      throw new Error("No se pudieron retirar todas las fotos seleccionadas.");
    }
  }

  if (status === "published") await prepareAutomaticCollectionFromForm(supabase, id, formData);
  revalidatePath("/admin/escaparates");
  revalidatePath("/producto/" + id);
  revalidatePath("/");
  revalidatePath("/catalogo");
  revalidatePath("/admin");
  revalidatePath(`/admin/editar/${id}`);

  refreshPublicCatalog();
  if (formData.get("origen") === "pendientes") {
    const query = new URLSearchParams({ clasificacion: "pendientes", guardado: id });
    redirect("/admin?" + query.toString() + "#productos");
  }
  redirect("/admin");
}
export async function eliminarProducto(formData: FormData) {

  const { supabase } = await requireAdmin();

  const id = String(formData.get("id") || "");

  if (!id) {
    throw new Error("No se encontró el producto.");
  }

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error(`No se pudo eliminar el producto: ${error.message}`);
  }

  revalidatePath("/catalogo");
  refreshPublicCatalog();
  redirect("/admin");
}
export async function cambiarEstadoProducto(formData: FormData) {

  const { supabase } = await requireAdmin();


  const id = String(formData.get("id") || "");
  const estadoActual = String(formData.get("status") || "");

  if (!id) {
    throw new Error("No se encontró el producto.");
  }

  const nuevoEstado =
    estadoActual === "published" ? "draft" : "published";

  const { error } = await supabase
    .from("products")
    .update({
      status: nuevoEstado,
    })
    .eq("id", id);

  if (error) {
    throw new Error(
      `No se pudo cambiar el estado del producto: ${error.message}`
    );
  }

  revalidatePath("/catalogo");
  refreshPublicCatalog();
  revalidatePath("/admin");
}
export async function eliminarImagenProducto(formData: FormData) {
   const { supabase } = await requireAdmin();
const imageId = String(formData.get("image_id") || "");
  const productId = String(formData.get("product_id") || "");
  if (!imageId || !productId) throw new Error("No se encontró la imagen.");

  const { data: image, error: imageError } = await supabase
    .from("product_images")
    .select("image_url")
    .eq("id", imageId)
    .eq("product_id", productId)
    .maybeSingle();

  if (imageError) throw new Error("No se pudo consultar la imagen: " + imageError.message);
  if (!image) return;

  const { data: removed, error: deleteError } = await supabase
    .from("product_images")
    .delete()
    .eq("id", imageId)
    .eq("product_id", productId)
    .select("id");

  if (deleteError) throw new Error("No se pudo quitar la imagen del producto: " + deleteError.message);
  if (!removed?.length) throw new Error("Supabase no permitió quitar esta imagen del producto.");

  revalidatePath("/");
  revalidatePath("/catalogo");
  revalidatePath("/admin");
  revalidatePath(`/admin/editar/${productId}`);
  revalidatePath(`/producto/${productId}`);
  refreshPublicCatalog();

  // Si la limpieza del archivo falla, la foto ya no aparece en la prenda.
  try {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const url = new URL(image.image_url, base);
    const bucketPath = "/storage/v1/object/public/product-images/";
    if (url.origin !== new URL(base).origin || !url.pathname.startsWith(bucketPath)) return;

    const filePath = decodeURIComponent(url.pathname.slice(bucketPath.length));
    if (!filePath.startsWith(`${productId}/`)) return;

    const { data: shared, error: sharedError } = await supabase
      .from("product_images")
      .select("id")
      .eq("image_url", image.image_url)
      .limit(1);
    if (sharedError || shared?.length) return;

    const { error: storageError } = await supabase.storage.from("product-images").remove([filePath]);
    if (storageError) console.warn("La foto se quitó del catálogo, pero el archivo quedó en Storage.");
  } catch {
    console.warn("La foto se quitó del catálogo, pero no se pudo limpiar el archivo.");
  }
}
export async function actualizarDatosPedido(formData: FormData) {

  const { supabase } = await requireAdmin();


  const id = String(formData.get("id") || "");

  const customerName = String(
    formData.get("customer_name") || ""
  ).trim();

  const dni = String(
    formData.get("dni") || ""
  ).trim();

  const customerPhone = String(
    formData.get("customer_phone") || ""
  ).trim();

  const destination = String(
    formData.get("destination") || ""
  ).trim();

  const agency = String(
    formData.get("agency") || ""
  ).trim();

  const address = String(
    formData.get("address") || ""
  ).trim();

  if (!id) {
    throw new Error("No se encontró el pedido.");
  }

  if (!customerName || !customerPhone) {
    throw new Error(
      "El nombre y teléfono del cliente son obligatorios."
    );
  }

  if (dni && !/^\d{8}$/.test(dni)) {
    throw new Error("El DNI debe tener 8 dígitos.");
  }

  const { error } = await supabase
    .from("orders")
    .update({
      customer_name: customerName,
      dni,
      customer_phone: customerPhone,
      destination,
      agency,
      address,
    })
    .eq("id", id);

  if (error) {
    throw new Error(
      `No se pudo actualizar el pedido: ${error.message}`
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/editar/${id}`);
  revalidatePath(`/pedido/${id}`);

  redirect(`/admin/pedidos/editar/${id}`);
}

export async function actualizarCantidadPedido(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(formData.get("order_id") || "");
  const itemId = String(formData.get("item_id") || "");
  const quantityUnits = Number(formData.get("quantity_units"));

  if (!orderId || !itemId) {
    throw new Error("No se encontró el pedido o producto.");
  }

  if (!Number.isInteger(quantityUnits) || quantityUnits < 3) {
    throw new Error("La cantidad mínima es de 3 prendas.");
  }

  const { error } = await supabase.rpc(
    "anttonela_editar_reserva",
    {
      p_order_id: orderId,
      p_operacion: "actualizar",
      p_item_id: itemId,
      p_product_id: null,
      p_cantidad: quantityUnits,
    }
  );

  if (error) {
    throw new Error(
      `No se pudo actualizar la cantidad: ${error.message}`
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);

  redirect(`/admin/pedidos/editar/${orderId}`);
}

export async function eliminarProductoPedido(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(formData.get("order_id") || "");
  const itemId = String(formData.get("item_id") || "");

  if (!orderId || !itemId) {
    throw new Error("No se encontró el pedido o producto.");
  }

  const { error } = await supabase.rpc(
    "anttonela_editar_reserva",
    {
      p_order_id: orderId,
      p_operacion: "quitar",
      p_item_id: itemId,
      p_product_id: null,
      p_cantidad: null,
    }
  );

  if (error) {
    throw new Error(
      `No se pudo quitar el producto: ${error.message}`
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);

  redirect(`/admin/pedidos/editar/${orderId}`);
}

export async function agregarProductoPedido(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(formData.get("order_id") || "");
  const productId = String(formData.get("product_id") || "");
  const quantityUnits = Number(formData.get("quantity_units"));

  if (!orderId || !productId) {
    throw new Error("No se encontró el pedido o producto.");
  }

  if (!Number.isInteger(quantityUnits) || quantityUnits < 3) {
    throw new Error("La cantidad mínima es de 3 prendas.");
  }

  const { error } = await supabase.rpc(
    "anttonela_editar_reserva",
    {
      p_order_id: orderId,
      p_operacion: "agregar",
      p_item_id: null,
      p_product_id: productId,
      p_cantidad: quantityUnits,
    }
  );

  if (error) {
    throw new Error(
      `No se pudo agregar el producto: ${error.message}`
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);

  redirect(`/admin/pedidos/editar/${orderId}`);
}


export async function anularPedido(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(
    formData.get("order_id") || ""
  ).trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  ) {
    throw new Error("Identificador de pedido inválido.");
  }

  const { data, error } = await supabase.rpc(
    "admin_cancel_order",
    {
      p_order_id: orderId,
    }
  );

  if (error) {
    throw new Error(
      `No se pudo anular el pedido: ${error.message}`
    );
  }

  if (
    !data ||
    data.success !== true ||
    data.status !== "cancelled"
  ) {
    throw new Error(
      "Supabase no confirmó la anulación."
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/historial");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);
  revalidatePath("/mis-pedidos");
  revalidatePath("/catalogo");

  redirect("/admin/historial");
}


export async function confirmarPedido(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(
    formData.get("order_id") || ""
  ).trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  ) {
    throw new Error("Identificador de pedido inválido.");
  }

  const { data, error } = await supabase.rpc(
    "admin_confirm_order_payment",
    {
      p_order_id: orderId,
    }
  );

  if (error || data?.success !== true || data.status !== "confirmed") {
    console.error("No se pudo confirmar el pago", {
      orderId,
      code: error?.code,
      message: error?.message,
      status: data?.status,
    });
    revalidatePath(`/admin/pedidos/editar/${orderId}`);
    const motivo = error?.message?.includes("RESERVA_ERP_NO_APLICADA")
      ? "reserva-erp-pendiente"
      : "error";
    redirect(`/admin/pedidos/editar/${orderId}?pago=${motivo}`);
  }

  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/historial");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);
  revalidatePath("/mis-pedidos");

  redirect(`/admin/pedidos/editar/${orderId}`);
}

export async function prepararPedido(formData: FormData) {

  const { supabase } = await requireAdmin();
 const orderId = String(formData.get("order_id") || "");

  if (!orderId) {
    throw new Error("No se encontró el pedido.");
  }

  const { data: currentOrder, error: currentOrderError } =
    await supabase
      .from("orders")
      .select("status")
      .eq("id", orderId)
      .single();

  if (currentOrderError || !currentOrder) {
    throw new Error("No se encontró el pedido.");
  }

  if (currentOrder.status !== "confirmed") {
    throw new Error(
      "Solo un pedido confirmado puede pasar a preparación."
    );
  }

  const { error } = await supabase
    .from("orders")
    .update({
      status: "preparing",
      preparing_at: new Date().toISOString(),
      alistamiento_enviado_at: new Date().toISOString(),
    })
    .eq("id", orderId).eq("status", "confirmed");

  if (error) {
    throw new Error(
      `No se pudo enviar el pedido a preparación: ${error.message}`
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);

  redirect(`/admin/pedidos/editar/${orderId}`);
}
export async function enviarPedido(formData: FormData) {
   const { supabase } = await requireAdmin();

  const orderId = String(formData.get("order_id") || "");

  if (!orderId) {
    throw new Error("No se encontró el pedido.");
  }

  const { data: currentOrder, error: currentOrderError } =
    await supabase
      .from("orders")
      .select("status, alistamiento_enviado_at, alistamiento_fin_at")
      .eq("id", orderId)
      .single();

  if (currentOrderError || !currentOrder) {
    throw new Error("No se encontró el pedido.");
  }

  if (currentOrder.status !== "preparing") {
    throw new Error(
      "Solo un pedido en preparación puede marcarse como enviado."
    );
  }

  if (currentOrder.alistamiento_enviado_at && !currentOrder.alistamiento_fin_at) {
    throw new Error("El área de alistamiento debe terminar el pedido antes del envío.");
  }

  const { error } = await supabase
    .from("orders")
    .update({
      status: "shipped",
      shipped_at: new Date().toISOString(),
    })
    .eq("id", orderId).eq("status", "preparing");

  if (error) {
    throw new Error(
      `No se pudo marcar el pedido como enviado: ${error.message}`
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/historial");
  revalidatePath(`/pedido/${orderId}`);

  redirect("/admin/historial");
}

export async function renovarReservaPedido(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(
    formData.get("order_id") || ""
  ).trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  ) {
    throw new Error("Identificador de pedido inválido.");
  }

  const { data, error } = await supabase.rpc(
    "anttonela_renovar_reserva",
    { p_order_id: orderId }
  );

  if (error) {
    throw new Error(
      `No se pudo recuperar la reserva: ${error.message}`
    );
  }

  if (!data || data.success !== true) {
    throw new Error(
      "Supabase no confirmó la recuperación."
    );
  }

  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/editar/${orderId}`);
  revalidatePath(`/pedido/${orderId}`);
  revalidatePath("/catalogo");

  redirect(`/admin/pedidos/editar/${orderId}`);
}

export async function registrarReclamo(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(formData.get("order_id") || "").trim();
  const reason = String(formData.get("reason") || "").trim();

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuid.test(orderId)) {
    throw new Error("Identificador de pedido inválido.");
  }

  if (reason.length < 3 || reason.length > 300) {
    throw new Error("El motivo debe tener entre 3 y 300 caracteres.");
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError || !order) {
    throw new Error("No se encontró el pedido.");
  }

  const { error } = await supabase
    .from("order_privacy_claims")
    .insert({
      order_id: orderId,
      reason,
    });

  if (error) {
    throw new Error(
      "No se pudo registrar el reclamo. Comprueba que no exista otro abierto."
    );
  }

  revalidatePath("/admin/historial");
}

export async function resolverReclamo(formData: FormData) {
  const { supabase } = await requireAdmin();

  const orderId = String(formData.get("order_id") || "").trim();
  const resolution = String(formData.get("resolution") || "").trim();

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuid.test(orderId)) {
    throw new Error("Identificador de pedido inválido.");
  }

  if (resolution.length < 3 || resolution.length > 2000) {
    throw new Error("Registra una solución de entre 3 y 2000 caracteres.");
  }

  const { data, error } = await supabase
    .from("order_privacy_claims")
    .update({
      resolved_at: new Date().toISOString(),
      resolution,
    })
    .eq("order_id", orderId)
    .is("resolved_at", null)
    .select("id");

  if (error || !data || data.length !== 1) {
    throw new Error(
      "No se pudo resolver el reclamo o ya estaba cerrado."
    );
  }

  revalidatePath("/admin/historial");
}
