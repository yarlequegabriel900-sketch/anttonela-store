import Link from "next/link";
import { requireAdmin } from "@/utils/require-admin";
import AdminSessionGuard from "../AdminSessionGuard";
import "../admin.css";
import { resolverReclamo } from "../actions";
import AtenderReclamo from "./AtenderReclamo";
const historyPath = "/admin/historial";
const pageSize = 25;
const openStatuses = ["pending", "reserved", "confirmed", "preparing"];
const statusFilters = [
  ["", "Todos"],
  ["pending", "Pendientes"],
  ["reserved", "Reservados"],
  ["confirmed", "Confirmados"],
  ["preparing", "En preparación"],
  ["shipped", "Enviados"],
  ["cancelled", "Anulados"],
  ["expired", "Vencidos"],
] as const;

type HistorySearch = {
  [key: string]: string | string[] | undefined;
};

function firstValue(value: HistorySearch[string]) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function limaDateStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(`${value}T00:00:00-05:00`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value ? date : null;
}

export default async function HistorialPedidosPage({
  searchParams,
}: {
  searchParams: Promise<HistorySearch>;
}) {
  const params = await searchParams;
  const { supabase } = await requireAdmin();
  const requestedStatus = firstValue(params.estado);
  const estado = statusFilters.find(([value]) => value === requestedStatus)?.[0] ?? "";
  const numero = firstValue(params.numero).trim().toUpperCase();
  const desde = firstValue(params.desde);
  const hasta = firstValue(params.hasta);
  const scope = firstValue(params.periodo) === "todos" ? "todos" : "";
  const requestedPage = firstValue(params.pagina);
  const page = /^[1-9]\d{0,6}$/.test(requestedPage)
    ? Number(requestedPage)
    : 1;
  const from = limaDateStart(desde);
  const to = limaDateStart(hasta);
  const orderNumber = /^\d{1,12}$/.test(numero)
    ? `ANT-${numero.padStart(4, "0")}`
    : numero;
  const errorFiltro =
    numero && !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(orderNumber)
      ? "Ingresa un número de pedido válido."
      : (desde && !from) || (hasta && !to) || (from && to && from > to)
        ? "Ingresa un rango de fechas válido."
        : "";

  const filtros = { numero, desde, hasta, periodo: scope, estado };
  function historyUrl(overrides: Partial<typeof filtros> = {}, pagina = 1) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filtros, ...overrides })) {
      if (value) query.set(key, value);
    }
    if (pagina > 1) query.set("pagina", String(pagina));
    return query.size ? `${historyPath}?${query}` : historyPath;
  }

  let ordersQuery = supabase
    .from("orders")
    .select("id, order_number, customer_id, customer_name, customer_phone, advisor_name, status, total, created_at, order_items(quantity_units)");

  if (estado) ordersQuery = ordersQuery.eq("status", estado);
  if (numero) ordersQuery = ordersQuery.eq("order_number", orderNumber);
  if (from) ordersQuery = ordersQuery.gte("created_at", from.toISOString());
  if (to) {
    to.setUTCDate(to.getUTCDate() + 1);
    ordersQuery = ordersQuery.lt("created_at", to.toISOString());
  }
  if (!numero && !desde && !hasta && !scope) {
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    ordersQuery = ordersQuery.or(
      `created_at.gte.${cutoff},shipped_at.gte.${cutoff},cancelled_at.gte.${cutoff},status.in.(${openStatuses.join(",")})`
    );
  }

  const offset = (page - 1) * pageSize;
  const { data: orders, error } = errorFiltro
    ? { data: null, error: null }
    : await ordersQuery
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + pageSize);

  if (error) {
    throw new Error(
      `No se pudo cargar el historial: ${error.message}`
    );
  }

  const historyOrders = (orders || []).slice(0, pageSize);
  const hasNextPage = (orders?.length ?? 0) > pageSize;

const customerIds = [
  ...new Set(
    historyOrders
      .map((order) => order.customer_id)
      .filter((id): id is string => Boolean(id))
  ),
];

const { data: customers, error: customersError } =
  customerIds.length > 0
    ? await supabase
        .from("customers")
        .select("id, phone")
        .in("id", customerIds)
    : { data: [], error: null };

if (customersError) {
  throw new Error("No se pudieron consultar los teléfonos de los clientes.");
}

const customerPhonesById = new Map(
  (customers || []).map((customer) => [customer.id, customer.phone])
);

const orderIds = historyOrders.map((order) => order.id);

const { data: openClaims, error: claimsError } =
  orderIds.length > 0
    ? await supabase
        .from("order_privacy_claims")
        .select("order_id, reason, opened_at")
        .in("order_id", orderIds)
        .is("resolved_at", null)
    : { data: [], error: null };

if (claimsError) {
  throw new Error("No se pudieron consultar los reclamos.");
}

const claimsByOrder = new Map(
  (openClaims || []).map((claim) => [
    claim.order_id,
    claim,
  ])
);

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
            <span>+</span>
            Agregar producto
          </Link>

          <Link href="/admin/pedidos" className="admin-sidebar-link">
            <span>▤</span>
            Pedidos
          </Link>

          <Link
            href="/admin/historial"
            className="admin-sidebar-link active"
          >
            <span>◷</span>
            Historial
          </Link>

          <Link href="/catalogo" className="admin-sidebar-link">
            <span>◫</span>
            Ver catálogo
          </Link>
        </nav>
      </aside>

      <section className="admin-content">
        <div className="admin-products">
          <div className="admin-products-header">
            <div className="admin-products-title">
              <div className="admin-products-icon">◆</div>

              <div>
                <h1>Historial de pedidos</h1>
                <p>
                 Por defecto, últimos 90 días y pedidos abiertos.
                </p>
              </div>
            </div>
          </div>
          <form action={historyPath} className="admin-history-search">
            {estado && <input type="hidden" name="estado" value={estado} />}
            {scope && <input type="hidden" name="periodo" value={scope} />}
            <label>
              Número de pedido
              <input name="numero" placeholder="ANT-0032" defaultValue={numero} maxLength={40} />
            </label>
            <label>
              Creado desde
              <input type="date" name="desde" defaultValue={desde} />
            </label>
            <label>
              Creado hasta
              <input type="date" name="hasta" defaultValue={hasta} />
            </label>
            <button className="admin-action-button" type="submit">Buscar</button>
            <Link className="admin-action-button" href={historyPath}>Limpiar</Link>
          </form>

          <nav className="admin-history-filters" aria-label="Filtrar por estado">
            {statusFilters.map(([value, label]) => (
              <Link
                key={value}
                href={historyUrl({ estado: value })}
                className={estado === value ? "active" : ""}
                aria-current={estado === value ? "true" : undefined}
              >
                {label}
              </Link>
            ))}
            <Link href={historyUrl({ periodo: scope ? "" : "todos", numero: "", desde: "", hasta: "" })}>
              {scope ? "Volver a recientes" : "Ver todos los períodos"}
            </Link>
          </nav>
          <div className="admin-history-table">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th>Fecha</th>
                <th>Unidades</th>
                <th>Total</th>
                <th>Asesor</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>

            <tbody>
              {historyOrders.map((order) => {
                const activeClaim = claimsByOrder.get(order.id);
                const units = (order.order_items || []).reduce(
                  (total, item) =>
                    total + Number(item.quantity_units),
                  0
                );

                return (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.order_number}</strong>
                    </td>

                    <td>
                      <strong>{order.customer_name}</strong>
                    </td>

                    <td>
                      {new Date(order.created_at).toLocaleString(
                        "es-PE",
                        {
                          timeZone: "America/Lima",
                        }
                      )}
                    </td>

                    <td>{units}</td>

                    <td>
                      S/ {Number(order.total).toFixed(2)}
                    </td>

                    <td>{order.advisor_name || "—"}</td>

                    <td>
  <span className={`admin-history-status status-${order.status}`}>
    {order.status === "pending"
      ? "PENDIENTE"
      : order.status === "reserved"
      ? "RESERVADO"
      : order.status === "confirmed"
      ? "CONFIRMADO"
      : order.status === "preparing"
      ? "EN PREPARACIÓN"
      : order.status === "shipped"
      ? "ENVIADO"
      : order.status === "cancelled"
      ? "ANULADO"
      : order.status.toUpperCase()}
  </span>
</td>

                    <td>
                      <Link
                        href={`/admin/pedidos/${order.id}`}
                        className="admin-action-button"
                      >
                        VER
                      </Link>

{activeClaim ? (
  <div style={{ marginTop: 10 }}>
    <strong style={{ color: "#a33b32" }}>
      RECLAMO ABIERTO
    </strong>

    <p style={{ fontSize: 12 }}>
      {activeClaim.reason}
    </p>

    <AtenderReclamo
      orderId={order.id}
      orderNumber={order.order_number}
      customerPhone={
        order.customer_phone ||
        customerPhonesById.get(order.customer_id) ||
        null
      }
      reason={activeClaim.reason}
    />
  </div>
) : (
  <span style={{ color: "#8b8178", fontSize: 12 }}>
    Sin reclamo abierto del cliente
  </span>
)}

                    </td>
                  </tr>
                );
              })}

              {historyOrders.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    {errorFiltro || "No hay pedidos para estos filtros."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
          {!errorFiltro && (page > 1 || hasNextPage) && (
            <nav className="admin-history-filters" aria-label="Páginas del historial">
              {page > 1 && <Link href={historyUrl({}, page - 1)}>Anterior</Link>}
              <span>Página {page}</span>
              {hasNextPage && <Link href={historyUrl({}, page + 1)}>Siguiente</Link>}
            </nav>
          )}
        </div>
      </section>
    </main>
  );
 }
