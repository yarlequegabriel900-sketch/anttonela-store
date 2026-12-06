import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import AdminSessionGuard from "../../AdminSessionGuard";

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
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      id, order_number, customer_name, customer_phone, dni, destination,
      agency, address, advisor_name, status, total,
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

  const items = order.order_items ?? [];
  const fields = [
    ["Cliente", order.customer_name],
    ["DNI", order.dni],
    ["Teléfono", order.customer_phone],
    ["Destino", order.destination],
    ["Agencia", order.agency],
    ["Dirección", order.address],
    ["Asesor", order.advisor_name],
  ];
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
          <nav aria-label="Acciones del pedido">
            <Link className="admin-action-button" href="/admin/pedidos">
              Pedidos
            </Link>{" "}
            <Link className="admin-action-button" href="/admin/historial">
              Historial
            </Link>{" "}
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
