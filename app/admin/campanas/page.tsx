import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/utils/require-admin";
import type { Campaign } from "@/utils/store-campaigns";
import CampaignEditor from "./CampaignEditor";
import "./campanas.css";

export default async function CampaignsAdmin({ searchParams }: {
  searchParams: Promise<{ editar?: string; guardado?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const [campaignsResult, productsResult] = await Promise.all([
    supabase.from("store_campaigns").select("*").order("starts_at", { ascending: false }).returns<Campaign[]>(),
    supabase.from("products").select("id, code, name").eq("status", "published").order("code"),
  ]);

  if (campaignsResult.error || productsResult.error) {
    return <main className="campaign-admin">
      <Link href="/admin">Volver a Admin</Link>
      <h1>Campañas</h1>
      <p role="alert">No se pudo cargar el panel de campañas. Comprueba que la migración de campañas esté aplicada.</p>
    </main>;
  }

  const campaigns = campaignsResult.data;
  const campaign = campaigns.find(item => item.slug === params.editar);
  if (params.editar && !campaign) notFound();
  const now = Date.now();

  return <main className="campaign-admin">
    <Link href="/admin">← Volver a Admin</Link>
    <h1>Campañas</h1>
    <p>Programa el video y el aviso de portada. Si coinciden dos campañas, se muestra la que empezó más recientemente.</p>
    <nav aria-label="Campañas de la tienda">
      <Link href="/admin/campanas">Nueva campaña</Link>
      {campaigns.map(item => {
        const status = !item.enabled ? "Borrador" : now < Date.parse(item.starts_at) ? "Programada"
          : now >= Date.parse(item.ends_at) ? "Finalizada" : "Vigente";
        return <Link key={item.slug} href={`/admin/campanas?editar=${item.slug}`}
          aria-current={item.slug === campaign?.slug ? "page" : undefined}>{item.title} · {status}</Link>;
      })}
    </nav>
    <h2>{campaign ? "Editar " + campaign.title : "Nueva campaña"}</h2>
    {params.guardado && <p role="status">Campaña guardada.</p>}
    <CampaignEditor key={campaign?.slug ?? "new"} campaign={campaign} products={productsResult.data} />
  </main>;
}
