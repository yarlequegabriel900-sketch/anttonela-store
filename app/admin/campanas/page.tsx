import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import type { Campaign } from "@/utils/store-campaigns";
import CampaignEditor from "./CampaignEditor";
import AdminWorkspace from "../AdminWorkspace";

const dateLabel = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima", dateStyle: "short", timeStyle: "short",
});

export default async function CampaignsAdmin({ searchParams }: {
  searchParams: Promise<{ editar?: string; vista?: string; guardado?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const editing = !!params.editar || params.vista === "nueva";
  const result = await supabase.from("store_campaigns").select("*")
    .order("starts_at", { ascending: false }).returns<Campaign[]>();
  const campaigns = result.data ?? [];
  const campaign = campaigns.find(item => item.slug === params.editar);
  if (!result.error && params.editar && !campaign) notFound();

  const products = editing && !result.error
    ? await supabase.from("products").select("id, code, name").eq("status", "published").order("code")
    : null;
  const now = Date.now();

  return <AdminWorkspace current="/admin/campanas" title={editing ? campaign ? "Editar campaña" : "Nueva campaña" : "Mis campañas"}>
    <nav className="business-toolbar" aria-label="Administrar campañas">
      <Link href="/admin/campanas" aria-current={!editing ? "page" : undefined}>Mis campañas</Link>
      <Link href="/admin/campanas?vista=nueva" className="business-primary" aria-current={params.vista === "nueva" ? "page" : undefined}>+ Nueva campaña</Link>
    </nav>
    {params.guardado === "1" && <p role="status">Campaña guardada.</p>}
    {result.error || products?.error ? (
      <p role="alert">No se pudo cargar el panel de campañas. Intenta nuevamente.</p>
    ) : editing && products ? (
      <>
        {campaign && <h2>{campaign.title}</h2>}
        <p>Las fechas se programan en hora de Lima. Si hay varias campañas vigentes, rotan en la portada. La que empezó más recientemente aparece primero.</p>
        <CampaignEditor key={campaign?.slug ?? "new"} campaign={campaign} products={products.data ?? []} />
      </>
    ) : campaigns.length === 0 ? (
      <p>Todavía no tienes campañas. Crea una para programar el video y el aviso de portada.</p>
    ) : (
      <ul className="campaign-list">
        {campaigns.map(item => {
          const status = !item.enabled ? "Borrador" : now < Date.parse(item.starts_at) ? "Programada"
            : now >= Date.parse(item.ends_at) ? "Finalizada" : "Vigente";
          return <li key={item.slug}>
            <div>
              <h2>{item.title}</h2>
              <p><span className="campaign-status" data-active={status === "Vigente"}>{status}</span> · {item.product_ids.length} prendas</p>
              <p>{dateLabel.format(new Date(item.starts_at))} – {dateLabel.format(new Date(item.ends_at))}</p>
            </div>
            <Link href={`/admin/campanas?editar=${item.slug}`} aria-label={"Editar " + item.title}>Editar</Link>
          </li>;
        })}
      </ul>
    )}
  </AdminWorkspace>;
}
