import { createClient } from "@supabase/supabase-js";

export type Campaign = {
  slug: string;
  title: string;
  notice: string;
  desktop_video: string;
  mobile_video: string;
  poster: string;
  product_ids: string[];
  starts_at: string;
  ends_at: string;
  enabled: boolean;
};

export function storefrontClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

export async function getActiveCampaigns(slug?: string): Promise<Campaign[]> {
  if (slug !== undefined && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return [];

  const now = new Date().toISOString();
  let query = storefrontClient().from("store_campaigns").select("*")
    .eq("enabled", true).lte("starts_at", now).gt("ends_at", now);
  if (slug !== undefined) query = query.eq("slug", slug);

  const { data, error } = await query
    .order("starts_at", { ascending: false })
    .order("slug")
    .returns<Campaign[]>();

  if (error && error.code !== "PGRST205" && error.code !== "42P01") {
    console.error("No se pudieron consultar las campañas activas", error.code);
  }
  return data ?? [];
}

export async function getActiveCampaign(slug: string): Promise<Campaign | null> {
  const [campaign] = await getActiveCampaigns(slug);
  return campaign ?? null;
}
