import { productImageSource } from "./product-image";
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

  // The anonymous client only sees campaigns currently visible under the database policy.
  let query = storefrontClient().from("store_campaigns").select("*");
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

export type CampaignSlide = {
  id: string;
  title: string;
  notice?: string;
  href: string;
  label: string;
  poster: string;
  photos?: string[];
  video?: string;
};

export async function getCampaignSlides(campaigns: Campaign[]): Promise<CampaignSlide[]> {
  if (!campaigns.length) return [];

  const ids = [...new Set(campaigns.flatMap(({ product_ids }) => product_ids))];
  const { data, error } = await storefrontClient().from("products")
    .select("id, name, code, product_images(image_url)")
    .eq("status", "published")
    .in("id", ids)
    .order("sort_order", { referencedTable: "product_images" })
    .limit(3, { referencedTable: "product_images" });

  if (error) console.error("No se pudieron consultar las prendas de campaña", error.code);
  const products = new Map((data ?? []).map((product) => [product.id, product]));

  return campaigns.flatMap((campaign) => {
    const query = "?campana=" + encodeURIComponent(campaign.slug);
    const cover: CampaignSlide = {
      id: campaign.slug,
      title: campaign.title,
      notice: campaign.notice,
      href: "/catalogo" + query,
      label: "Ver prendas de la campaña",
      poster: campaign.poster,
      video: campaign.desktop_video,
    };
    const featured = campaign.product_ids.flatMap((id) => {
      const product = products.get(id);
      if (!product) return [];
      const photos = [...new Set(product.product_images.flatMap(({ image_url }) =>
        image_url ? [productImageSource(image_url, "detail")] : []
      ))];
      if (!photos.length) return [];
      return [{
        id: campaign.slug + "/" + id,
        title: product.name,
        notice: "Modelo " + product.code,
        href: "/producto/" + encodeURIComponent(id) + query,
        label: "Ver prenda",
        poster: photos[0],
        photos,
      }];
    });
    const siblingPhotos = [...new Set(featured.flatMap(({ poster }) =>
      poster === cover.poster ? [] : [poster]
    ))].slice(0, 2);
    if (siblingPhotos.length) {
      cover.photos = [siblingPhotos[0], cover.poster, ...siblingPhotos.slice(1)];
    }
    return [cover, ...featured];
  });
}
