import Link from "next/link";
import { requireAdmin } from "@/utils/require-admin";
import AdminWorkspace from "../AdminWorkspace";

const day = 86_400_000;
const limaOffset = 5 * 3_600_000;
const dateLabel = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima", day: "numeric", month: "short", year: "numeric",
});

export default async function WeeklyMetrics({ searchParams }: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const weeksBack = /^\d{1,2}$/.test(params.semana ?? "") ? Math.min(52, Number(params.semana)) : 0;
  const lima = new Date(Date.now() - limaOffset);
  const localMidnight = Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate());
  const from = new Date(localMidnight + limaOffset - ((lima.getUTCDay() + 6) % 7 + weeksBack * 7) * day);
  const to = new Date(from.getTime() + 7 * day);
  const orders = () => supabase.from("orders").select("id", { count: "exact", head: true })
    .like("order_number", "ANT-%").gte("created_at", from.toISOString()).lt("created_at", to.toISOString());

  const [funnel, quotes, paid] = await Promise.all([
    supabase.rpc("weekly_store_funnel", { p_from: from.toISOString(), p_to: to.toISOString() }).single<{ carts: number; carts_quoted: number }>(),
    orders(),
    orders().not("confirmed_at", "is", null),
  ]);

  const ratio = (part: number, total: number) =>
    total ? new Intl.NumberFormat("es-PE", { style: "percent", maximumFractionDigits: 1 }).format(part / total) : "—";

  return (
    <AdminWorkspace current="/admin/metricas" title="Métricas de venta">
      <p>{dateLabel.format(from)} – {dateLabel.format(to.getTime() - 1)} · Hora de Lima</p>
      <nav className="business-toolbar" aria-label="Cambiar semana">
        {weeksBack < 52 && <Link href={`?semana=${weeksBack + 1}`}>← Semana anterior</Link>}
        {weeksBack > 0 && <Link href={`?semana=${weeksBack - 1}`}>Semana siguiente →</Link>}
      </nav>

      <section className="metric-section" aria-labelledby="cart-metrics">
        <h2 id="cart-metrics">Del carrito a la cotización</h2>
        <p>Incluye carritos con prendas abiertos durante esta semana en sesiones que aceptaron la medición.</p>
        {funnel.error ? <p role="status">La medición de carritos aún no está disponible.</p> :
          <dl className="campaign-metrics">
            <div><dt>Carritos abiertos</dt><dd>{funnel.data.carts}</dd></div>
            <div><dt>Carritos que cotizaron</dt><dd>{funnel.data.carts_quoted}</dd></div>
            <div><dt>Conversión a cotización</dt><dd>{ratio(funnel.data.carts_quoted, funnel.data.carts)}</dd>{funnel.data.carts > 0 && <progress aria-label="Conversión a cotización" value={funnel.data.carts_quoted} max={funnel.data.carts} />}</div>
          </dl>}
      </section>

      <section className="metric-section" aria-labelledby="order-metrics">
        <h2 id="order-metrics">De la cotización al pago</h2>
        <p>Cuenta las cotizaciones web de la semana y cuántas tienen pago confirmado hasta hoy.</p>
        {quotes.error || paid.error ? <p role="alert">No se pudieron cargar los pedidos. Intenta nuevamente.</p> :
          <dl className="campaign-metrics">
            <div><dt>Cotizaciones web</dt><dd>{quotes.count ?? 0}</dd></div>
            <div><dt>Con pago confirmado</dt><dd>{paid.count ?? 0}</dd></div>
            <div><dt>Conversión a pago</dt><dd>{ratio(paid.count ?? 0, quotes.count ?? 0)}</dd>{!!quotes.count && <progress aria-label="Conversión a pago" value={paid.count ?? 0} max={quotes.count} />}</div>
          </dl>}
      </section>
    </AdminWorkspace>
  );
}
