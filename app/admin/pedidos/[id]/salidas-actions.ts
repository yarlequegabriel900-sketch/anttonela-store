"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";

async function enviarSalida(id: string, action: "guardar" | "eliminar", prueba = false) {
  const { supabase } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/historial");

  const url = process.env.ANTTONELA_SALIDAS_WEBAPP_URL;
  const apiKey = process.env.ANTTONELA_SALIDAS_API_KEY;
  const path = `/admin/pedidos/${id}`;
  if (!url || !apiKey) redirect(`${path}?salida=configuracion`);

  const { data: pedido, error } = await supabase.from("orders")
    .select("id, order_number, customer_name, dni, customer_phone, destination, agency, address, advisor_name, status, confirmed_at, order_items(id, product_code, product_name, quantity_units, subtotal)")
    .eq("id", id)
    .maybeSingle();
  if (error || !pedido) redirect(`${path}?salida=error`);
  if (action === "guardar" && (
    !["confirmed", "preparing", "shipped"].includes(pedido.status) ||
    !pedido.order_items?.length
  )) redirect(`${path}?salida=error`);

  let resultado = "error";
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey, action, id, prueba,
        ...(action === "guardar" ? { pedido } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) {
      const data = await response.json();
      if (data.ok === true) resultado = action === "guardar" ? "guardada" : "eliminada";
      if (data.error === "SOLO_PRUEBAS") resultado = "solo-pruebas";
    }
  } catch {
    // Reintentar es seguro: el receptor comprueba el ID antes de escribir.
  }
  redirect(`${path}?salida=${resultado}${resultado === "guardada" ? "&ficha=1&imprimir=1" : ""}`);
}

export async function guardarSalidaWeb(id: string, formData: FormData) {
  await enviarSalida(id, "guardar", formData.get("prueba") === "on");
}

export async function eliminarSalidaWeb(id: string) {
  await enviarSalida(id, "eliminar");
}