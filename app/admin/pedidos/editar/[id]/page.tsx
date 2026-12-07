import Link from "next/link";
import { enlaceFichaPedido } from "../../[id]/FichaPedido";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import AdminSessionGuard from "../../../AdminSessionGuard";
import AnularPedidoButton from "../../../AnularPedidoButton";
import ConfirmarPedidoButton from "../../../ConfirmarPedidoButton";
import PrepararPedidoButton from "../../../PrepararPedidoButton";
import EnviarPedidoButton from "../../../EnviarPedidoButton";
import {
  actualizarDatosPedido,
  actualizarCantidadPedido,
  eliminarProductoPedido,
  agregarProductoPedido,
  anularPedido,
  confirmarPedido,
  prepararPedido,
     enviarPedido,
    renovarReservaPedido,

} from "../../../actions";
type Props = {
  searchParams: Promise<{ pago?: string }>;
  params: Promise<{
    id: string;
  }>;
};

export default async function EditarPedidoPage({ params, searchParams }: Props) {
   const { id } = await params;
  const { supabase } = await requireAdmin();
  const { pago } = await searchParams;

  const { data: order, error } = await supabase
    .from("orders")
    .select(`
      id,
      order_number,
      customer_name,
      customer_phone,
      dni,
      destination,
      agency,
      address,
      advisor_name,
      advisor_phone,
      status,
      total,
       created_at,
       reserved_until,
       order_items (

        id,
        product_id,
        product_code,
        product_name,
        quantity_units,
        price_dozen,
        subtotal
      )
    `)
    .eq("id", id)
    .single();

const { data: products, error: productsError } = await supabase
  .from("products")
  .select("id, code, name, price_dozen, stock_units")
  .order("code", { ascending: true });

if (productsError) {
  console.error("No se pudo cargar el catálogo al gestionar el pedido", {
    code: productsError.code,
    message: productsError.message,
  });
}
  if (error || !order) {
    notFound();
  }
if (
  order.status === "cancelled" ||
  order.status === "shipped"
) {
  redirect("/admin/historial");
}
  const fichaHref = enlaceFichaPedido(order.id, order.status);
  const items = order.order_items ?? [];

  const totalUnits = items.reduce(
    (total, item) => total + Number(item.quantity_units),
    0
  );

  const reservaPermanente =
    order.status === "reserved" &&
    order.reserved_until === "infinity";

  const fechaReserva =
    order.reserved_until &&
    order.reserved_until !== "infinity"
      ? Date.parse(order.reserved_until)
      : null;

  const reservaVencida =
    order.status === "reserved" &&
    !reservaPermanente &&
    (
      fechaReserva === null ||
      !Number.isFinite(fechaReserva) ||
      fechaReserva <= Date.now()
    );

  const puedeEditarProductos =
    order.status === "reserved" &&
    !reservaVencida;

  return (
    <main className="admin-page">
      <AdminSessionGuard />

      <aside className="admin-sidebar">
        <div className="admin-sidebar-logo">
          <div className="admin-sidebar-logo-mark">PA</div>

          <div>
            <span>PRENDAS</span>
            <strong>ANTTONELA</strong>
          </div>
        </div>

        <nav className="admin-sidebar-nav">
          <p>MENÚ PRINCIPAL</p>

          <Link href="/admin" className="admin-sidebar-link">
            <span>▦</span>
            Productos
          </Link>

          <Link href="/admin/nuevo" className="admin-sidebar-link">
            <span>＋</span>
            Agregar producto
          </Link>

          <Link
            href="/admin/pedidos"
            className="admin-sidebar-link active"
          >
            <span>▤</span>
            Pedidos
          </Link>
<Link href="/admin/historial" className="admin-sidebar-link">
  <span>◷</span>
  Historial
</Link>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="admin-sidebar-link"
          >
            <span>◫</span>
            Ver catálogo
          </a>
        </nav>

        <div className="admin-sidebar-bottom">
          <span>Panel administrativo</span>
          <strong>PRENDAS ANTTONELA</strong>
        </div>
      </aside>

      <div className="admin-container">
        <section className="admin-heading">
          <div>
            <p className="admin-eyebrow">
              ADMINISTRACIÓN · PEDIDOS
            </p>

            <h1>Editar pedido</h1>

            <p className="admin-description">
              {order.order_number}
            </p>
          </div>

          <Link
            href="/admin/pedidos"
            className="admin-add-button"
          >
            ← VOLVER A PEDIDOS
          </Link>
        </section>

<section
  className="admin-products"
  style={{ padding: "24px", marginBottom: 22 }}
>
  <p
    style={{
      fontSize: 12,
      fontWeight: 700,
      letterSpacing: 2,
      color: "#d5ac70",
      marginBottom: 22,
    }}
  >
    SEGUIMIENTO DEL PEDIDO · {order.order_number}
  </p>

  <div style={{ overflowX: "auto" }}>
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, minmax(140px, 1fr))",
        minWidth: 560,
        gap: 8,
      }}
    >
      {[
        { status: "reserved", label: "PENDIENTE DE PAGO" },
        { status: "confirmed", label: "PAGO CONFIRMADO" },
        { status: "preparing", label: "EN PREPARACIÓN" },
        { status: "shipped", label: "ENVIADO" },
      ].map((etapa, index) => {
        const estados = [
          "reserved",
          "confirmed",
          "preparing",
          "shipped",
        ];

        const actual = estados.indexOf(order.status);
        const alcanzada = index <= actual;

        return (
          <div key={etapa.status}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span
                style={{
                  width: 30,
                  height: 30,
                  flexShrink: 0,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  background: alcanzada
                    ? "#d5ac70"
                    : "#403630",
                  color: alcanzada ? "#21170f" : "#b5a69b",
                  fontWeight: 700,
                }}
              >
                {index < actual ? "✓" : index + 1}
              </span>

              {index < 3 && (
                <div
                  style={{
                    height: 2,
                    flex: 1,
                    background: index < actual
                      ? "#d5ac70"
                      : "#403630",
                  }}
                />
              )}
            </div>

            <p
              style={{
                marginTop: 12,
                fontSize: 11,
                fontWeight: index === actual ? 700 : 400,
                color: alcanzada ? "#f0d5a7" : "#9e9188",
              }}
            >
              {etapa.label}
            </p>
          </div>
        );
      })}
    </div>
  </div>
</section>

{order.status === "reserved" && (
  <section
    className="admin-products"
    style={{ padding: "22px 25px", marginBottom: 22 }}
  >
    <strong>
      {reservaPermanente
        ? "RESERVADO · SIN VENCIMIENTO"
        : reservaVencida
          ? "RESERVA ANTIGUA VENCIDA"
          : "RESERVA ANTIGUA CON PLAZO"}
    </strong>

    <p style={{ marginTop: 12, lineHeight: 1.7 }}>
      {reservaPermanente
        ? "Las prendas permanecen reservadas hasta confirmar el pago o anular el pedido."
        : reservaVencida
          ? "Esta reserva anterior ya venció. Puedes recuperarla si todavía hay stock suficiente."
          : "Este pedido conserva una fecha antigua de vencimiento. Puedes convertirlo a reserva sin vencimiento."}
    </p>

    {!reservaPermanente && (
      <form
        action={renovarReservaPedido}
        style={{ marginTop: 18 }}
      >
        <input
          type="hidden"
          name="order_id"
          value={order.id}
        />

        <button
          type="submit"
          className="admin-add-button"
        >
          {reservaVencida
            ? "RECUPERAR RESERVA"
            : "CONVERTIR A RESERVA SIN VENCIMIENTO"}
        </button>
      </form>
    )}
  </section>
)}

        <section className="admin-products">
          <div className="admin-products-header">
            <div className="admin-products-title">
              <div className="admin-products-icon">◆</div>
              <h2>Datos del cliente</h2>
            </div>
          </div>

          <form action={actualizarDatosPedido}>
  <input
    type="hidden"
    name="id"
    value={order.id}
  />

  <div className="order-view-grid">
    <div>
      <span>NOMBRE</span>
      <input
        type="text"
        name="customer_name"
        defaultValue={order.customer_name}
        required
      />
    </div>

    <div>
      <span>DNI</span>
      <input
        type="text"
        name="dni"
        defaultValue={order.dni || ""}
        maxLength={8}
      />
    </div>

    <div>
      <span>TELÉFONO</span>
      <input
        type="text"
        name="customer_phone"
        defaultValue={order.customer_phone}
        required
      />
    </div>

    <div>
      <span>DESTINO</span>
      <input
        type="text"
        name="destination"
        defaultValue={order.destination || ""}
      />
    </div>

    <div>
      <span>AGENCIA</span>
      <input
        type="text"
        name="agency"
        defaultValue={order.agency || ""}
      />
    </div>

    <div>
      <span>DIRECCIÓN</span>
      <input
        type="text"
        name="address"
        defaultValue={order.address || ""}
      />
    </div>
  </div>

  <button
    type="submit"
    className="admin-add-button"
    style={{ marginTop: "22px" }}
  >
    GUARDAR DATOS DEL CLIENTE
  </button>
</form>
        </section>

        <section className="admin-products">
          <div className="admin-products-header">
            <div className="admin-products-title">
              <div className="admin-products-icon">◆</div>
              <h2>Productos del pedido</h2>
            </div>
          </div>
{productsError && (
  <p role="status">No se pudo cargar el catálogo para agregar productos.</p>
)}
<form action={agregarProductoPedido} className="admin-add-order-product">
  <input
    type="hidden"
    name="order_id"
    value={order.id}
  />

  <select name="product_id" required defaultValue="">
    <option value="" disabled>
      Seleccionar producto
    </option>

    {(products || []).map((product) => (
      <option key={product.id} value={product.id}>
        {product.code} — {product.name} — Stock: {product.stock_units}
      </option>
    ))}
  </select>

  <input
    type="number"
    name="quantity_units"
  min="3"
defaultValue="3"
    required
  />


<button
  type="submit"
  className="admin-action-button"
  disabled={!puedeEditarProductos || Boolean(productsError)}
>
  AGREGAR PRODUCTO
</button>

</form>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Código</th>
                <th>Cantidad</th>
                <th>Precio</th>
                <th>Subtotal</th>
                <th>Acciones</th>
              </tr>
            </thead>

            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.product_name}</strong>
                  </td>

                  <td>{item.product_code}</td>

                  <td>
  <form action={actualizarCantidadPedido}>
    <input
      type="hidden"
      name="order_id"
      value={order.id}
    />

    <input
      type="hidden"
      name="item_id"
      value={item.id}
    />

    <div className="admin-order-quantity">
      <input
        type="number"
        name="quantity_units"
        min="3"
        defaultValue={item.quantity_units}
        required
      />
      <button
  type="submit"
  className="admin-action-button"
  disabled={!puedeEditarProductos}
>
  ACTUALIZAR
</button>

    </div>
  </form>
</td>

                  <td>
                    S/ {Number(item.price_dozen).toFixed(2)}
                  </td>

                  <td>
                    S/ {Number(item.subtotal).toFixed(2)}
                  </td>
                  <td>
  <form action={eliminarProductoPedido}>
    <input
      type="hidden"
      name="order_id"
      value={order.id}
    />

    <input
      type="hidden"
      name="item_id"
      value={item.id}
    />
<button
  type="submit"
  className="admin-action-button"
  disabled={!puedeEditarProductos}
>
  QUITAR
</button>
 </form>
</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="order-view-summary">
          <div>
            <span>TOTAL DE UNIDADES</span>
            <strong>{totalUnits}</strong>
          </div>

          <div>
            <span>TOTAL DEL PEDIDO</span>
            <strong>
              S/ {Number(order.total).toFixed(2)}
            </strong>
          </div>
        </section>
{(pago === "error" || pago === "reserva-erp-pendiente") && order.status !== "confirmed" && (
  <p role="alert" className="admin-products" style={{ padding: 20 }}>
    {pago === "reserva-erp-pendiente"
      ? "El pago sigue pendiente de confirmación porque el ERP aún no aplicó la reserva de stock de este pedido."
      : "No se pudo completar la confirmación. Revisa el estado actual del pedido."}
  </p>
)}
 {puedeEditarProductos && (

  <section className="admin-order-confirm-zone">
    <div>
      <strong>Confirmar pago</strong>
      <p>
        Confirma el pedido cuando hayas verificado el pago del cliente.
      </p>
    </div>

    <form action={confirmarPedido}>
      <input
        type="hidden"
        name="order_id"
        value={order.id}
      />

     <ConfirmarPedidoButton
  orderNumber={order.order_number}
/>
    </form>
  </section>
)}
{order.status === "confirmed" && (
  <section className="admin-order-preparing-zone">
    <div>
      <strong>Enviar a preparación</strong>
      <p>
        El pago ya fue confirmado. Envía el pedido a preparación para iniciar el embalaje.
      </p>
    </div>

    {fichaHref && (
      <Link className="admin-action-button" href={fichaHref}>
        Generar ficha
      </Link>
    )}
    <form action={prepararPedido}>
      <input
        type="hidden"
        name="order_id"
        value={order.id}
      />

   <PrepararPedidoButton
  orderNumber={order.order_number}
/>
    </form>
  </section>
)}
{order.status === "preparing" && (
  <section className="admin-order-shipping-zone">
    <div>
      <strong>Marcar como enviado</strong>
      <p>
        Confirma que el pedido ya salió hacia la agencia o destino del cliente.
      </p>
    </div>

    <form action={enviarPedido}>
      <input
        type="hidden"
        name="order_id"
        value={order.id}
      />

     <EnviarPedidoButton
  orderNumber={order.order_number}
/>
    </form>
  </section>
)}
        <section className="admin-order-danger-zone">
  <div>
    <strong>Anular pedido</strong>
    <p>
      El pedido se conservará en el historial y no contará como venta.
    </p>
  </div>

  <form action={anularPedido}>
    <input
      type="hidden"
      name="order_id"
      value={order.id}
    />

    <AnularPedidoButton
  orderNumber={order.order_number}
/>
  </form>
</section>
      </div>
    </main>
  );
}