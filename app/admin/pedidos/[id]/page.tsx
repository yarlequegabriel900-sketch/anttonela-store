import "../../admin.css";
import AccionesSalida from "./AccionesSalida";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import AdminSessionGuard from "../../AdminSessionGuard";
import FichaPedido, { enlaceFichaPedido } from "./FichaPedido";

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  reserved: "Reservado · pendiente de pago",
  confirmed: "Pago confirmado",
  preparing: "En preparación",
  shipped: "Enviado",
  cancelled: "Anulado",
  expired: "Reserva vencida",
};

const currency = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

export default async function DetallePedidoAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ficha?: string; salida?: string; imprimir?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const { ficha, salida, imprimir } = await searchParams;
  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      id, order_number, customer_name, customer_phone, dni, destination,
      agency, address, advisor_name, status, total, confirmed_at,
      order_items (id, product_code, product_name, quantity_units, subtotal)
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error("No se pudo consultar el pedido.");
  }
  if (!order) {
    notFound();
  }

  const { data: seguimiento } = await supabase.from("orders").select("pickup_confirmed_at, return_pending").eq("id", id).maybeSingle();

  async function actualizarSeguimiento(form: FormData) {
    "use server";
    const { supabase } = await requireAdmin();
    const accion = form.get("accion");
    if (!["recojo", "abrir", "cerrar"].includes(String(accion))) throw new Error("Acción inválida");
    let cambio = supabase.from("orders").update(accion === "recojo"
      ? { pickup_confirmed_at: new Date().toISOString() }
      : { return_pending: accion === "abrir" }).eq("id", id).is("privacy_anonymized_at", null);
    if (accion === "recojo") cambio = cambio.eq("status", "shipped").is("pickup_confirmed_at", null);
    else cambio = cambio.in("status", ["shipped", "cancelled"]).eq("return_pending", accion === "cerrar");
    const { error } = await cambio.select("id").single();
    if (error) throw new Error("No se pudo actualizar el seguimiento. Recarga el pedido.");
    revalidatePath(`/admin/pedidos/${id}`);
  }

  const items = order.order_items ?? [];
  const fields: Array<[string, string | null]> = [
    ["Cliente", order.customer_name],
    ["DNI", order.dni],
    ["Teléfono", order.customer_phone],
    ["Destino", order.destination],
    ["Agencia", order.agency],
    ["Dirección", order.address],
    ["Asesor", order.advisor_name],
  ];
  const fichaHref = enlaceFichaPedido(order.id, order.status);

  if (ficha === "1" && fichaHref) {
    return (
      <>
        <AdminSessionGuard />
        <FichaPedido
          href={`/admin/pedidos/${order.id}`}
          impresionAutomatica={imprimir === "1" && salida === "guardada"}
          numero={order.order_number}
          estado={statusLabels[order.status] ?? order.status}
          confirmado={order.confirmed_at}
          campos={fields}
          items={items}
          total={Number(order.total)}
        />
      </>
    );
  }

  const mensajesSalida: Record<string, string> = {
    configuracion: "Falta configurar la conexión con Salidas Web.",
    error: "No se pudo completar la operación en Salidas Web. Puedes reintentar.",
    eliminada: "La ficha de prueba ya no está en Salidas Web.",
    "solo-pruebas": "Solo pueden eliminarse fichas guardadas como prueba.",
  };
  const canEdit = !["cancelled", "shipped"].includes(order.status);

  return (
    <main className="admin-page">
      <AdminSessionGuard />
      <div className="admin-container">
        <section className="admin-heading">
          <div>
            <p className="admin-eyebrow">ADMINISTRACIÓN · PEDIDOS</p>
            <h1>Pedido {order.order_number}</h1>
            <p className="admin-description">
              {statusLabels[order.status] ?? order.status}
            </p>
          </div>
          {seguimiento && ["shipped", "cancelled"].includes(order.status) && (
            <form action={actualizarSeguimiento}>
              {order.status === "shipped" && (seguimiento.pickup_confirmed_at
                ? <p>Recojo confirmado por el cliente</p>
                : <button className="admin-action-button" name="accion" value="recojo">Confirmar recojo con el cliente</button>)}
              <button className="admin-action-button" name="accion" value={seguimiento.return_pending ? "cerrar" : "abrir"}>
                {seguimiento.return_pending ? "Cerrar devolución pendiente" : "Registrar devolución pendiente"}
              </button>
            </form>
          )}
          <nav aria-label="Acciones del pedido">
            <Link className="admin-action-button" href="/admin/pedidos">
              Pedidos
            </Link>{" "}
            <Link className="admin-action-button" href="/admin/historial">
              Historial
            </Link>{" "}
            {fichaHref && (
              <Link className="admin-action-button" href={fichaHref} target="_blank" rel="noopener noreferrer">
                Vista previa
              </Link>
            )}{" "}
            {canEdit && (
              <Link
                className="admin-action-button"
                href={`/admin/pedidos/editar/${order.id}`}
              >
                Gestionar pedido
              </Link>
            )}
          </nav>
        </section>

        <div style={{ marginBottom: 16 }}>
          {salida && mensajesSalida[salida] && <p role="status">{mensajesSalida[salida]}</p>}
          {fichaHref && <AccionesSalida id={order.id} numero={order.order_number} />}
        </div>

        <section className="admin-products">
          <div className="admin-products-header">
            <h2>Datos del cliente y despacho</h2>
          </div>
          <dl className="order-view-grid">
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="admin-products">
          <div className="admin-products-header">
            <h2>Productos del pedido</h2>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Producto</th>
                  <th scope="col">Código</th>
                  <th scope="col">Unidades</th>
                  <th scope="col">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.product_name}</td>
                    <td>{item.product_code}</td>
                    <td>{item.quantity_units}</td>
                    <td>{currency.format(Number(item.subtotal))}</td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={4}>No hay productos registrados.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="order-view-summary" aria-label="Resumen del pedido">
          <div>
            <span>TOTAL DE UNIDADES</span>
            <strong>{items.reduce((sum, item) => sum + Number(item.quantity_units), 0)}</strong>
          </div>
          <div>
            <span>TOTAL DEL PEDIDO</span>
            <strong>{currency.format(Number(order.total))}</strong>
          </div>
        </section>
      </div>
    </main>
  );
}
