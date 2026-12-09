import SeguimientoPedido from "@/app/mis-pedidos/SeguimientoPedido";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

type OrderItem = {
  code: string;
  name: string;
  quantity: number;
  price: number;
  subtotal: number;
};

type OrderDetail = {
  order_number: string;
  status: string;
  total: number;
  created_at: string;
  reserved_until: string | null;
  items: OrderItem[];
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
};

export default async function PedidoPage({
  params,
  searchParams,
}: Props) {
  const { id } = await params;
  const { key } = await searchParams;

  if (!key) {
    return (
      <main className="order-view-page">
        <section className="order-view-container">
          <h1>Enlace incompleto</h1>
          <p>
            Para consultar este pedido necesitas su
            enlace privado completo.
          </p>
        </section>
      </main>
    );
  }

  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "anttonela_pedido_con_fase",
    {
      p_order_id: id,
      p_request_key: key,
    }
  );

  if (error || !data) {
    notFound();
  }

  const order = data as OrderDetail;
  const items = order.items ?? [];

  const totalUnits = items.reduce(
    (total, item) => total + Number(item.quantity),
    0
  );

const estadosPedido: Record<string, string> = {
  pending: "PENDIENTE DE PAGO",
  reserved: "PENDIENTE DE PAGO",
  confirmed: "PAGO CONFIRMADO",
  processing: "EN PROCESO",
  preparing: "ESTAMOS PREPARANDO TU PEDIDO",
  ready_to_ship: "LISTO PARA DESPACHO",
  shipped: "ENVIADO",
  cancelled: "ANULADO",
  expired: "RESERVA VENCIDA",
};

const mensajesPedido: Record<string, string> = {
  pending:
    "Tu pedido está pendiente de pago. Contacta a tu asesor para continuar.",
  reserved:
    "Tus prendas están reservadas. Coordina el pago con tu asesor.",
  confirmed:
    "Tu pago fue confirmado correctamente. Pronto prepararemos tu pedido.",
  preparing:
    "Estamos preparando tus prendas para su envío.",
  shipped:
    "Tu pedido fue marcado como enviado. Contacta a tu asesor para conocer los detalles del despacho.",
  cancelled:
    "Este pedido fue anulado. Contacta a tu asesor si necesitas ayuda.",
  expired:
    "Esta reserva anterior venció. Contacta a tu asesor para verificar disponibilidad.",
};

  return (
    <main className="order-view-page">
      <section className="order-view-container">
        <div className="order-view-brand">
          <span>PRENDAS</span>
          <strong>ANTTONELA</strong>
        </div>

        <p className="order-view-eyebrow">
          COTIZACIÓN MAYORISTA
        </p>

        <h1>Detalle del pedido</h1>

        <div className="order-view-number">
          <span>NÚMERO DE PEDIDO</span>
          <strong>{order.order_number}</strong>
        </div>

        <section className="order-view-customer">
          <p>ESTADO DEL PEDIDO</p>
          <strong>
  {estadosPedido[order.status] ??
    order.status.toUpperCase()}
</strong>

<p style={{ marginTop: 12, lineHeight: 1.7 }}>
  {mensajesPedido[order.status] ??
    "Consulta con tu asesor el estado de tu pedido."}
</p>

        </section>

        <SeguimientoPedido status={order.status} />

        <section className="order-view-products">
          <p>PRODUCTOS SOLICITADOS</p>

          {items.map((item, index) => (
            <article
              key={`${item.code}-${index}`}
              className="order-view-product"
            >
              <div>
                <span>CÓDIGO {item.code}</span>
                <h2>{item.name}</h2>
              </div>

              <div>
                <span>CANTIDAD</span>
                <strong>{item.quantity} unidades</strong>
              </div>

              <div>
                <span>PRECIO UNITARIO</span>
                <strong>
                  S/ {Number(item.price).toFixed(2)}
                </strong>
              </div>

              <div>
                <span>SUBTOTAL</span>
                <strong>
                  S/ {Number(item.subtotal).toFixed(2)}
                </strong>
              </div>
            </article>
          ))}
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

        <section className="order-view-advisor">
          <span>PRENDAS ANTTONELA</span>
          <strong>
           <strong>
  {order.status === "reserved"
    ? "PEDIDO RESERVADO · PENDIENTE DE PAGO"
    : estadosPedido[order.status] ??
      "CONSULTA EL ESTADO DE TU PEDIDO"}
</strong>

          </strong>
        </section>
      </section>
    </main>
  );
}
