import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import styles from "./page.module.css";
import CircularRail from "./CircularRail";

const consultarNovedades = unstable_cache(async () => {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data } = await db.from("products")
    .select("id, name, code, price_dozen, product_images!inner(image_url)")
    .eq("status", "published")
    .not("product_images.image_url", "is", null)
    .order("created_at", { ascending: false })
    .order("id")
    .order("sort_order", { referencedTable: "product_images" })
    .limit(1, { referencedTable: "product_images" })
    .limit(8)
    .throwOnError();
  return data;
}, ["novedades-inicio-v3"], { revalidate: 300 });

export default async function NovedadesInicio() {
  const prendas = await consultarNovedades().catch(() => []);
  const novedades = prendas.flatMap(prenda => {
    const imagen = prenda.product_images[0]?.image_url;
    return imagen ? [{ ...prenda, imagen: productImageSource(imagen) }] : [];
  });
  if (!novedades.length) return null;

  return (
    <section id="recién-llegados" className={styles.novedadesInicio} aria-labelledby="novedades-titulo">
      <div className={styles.novedadesCabecera}>
        <h2 id="novedades-titulo">Recién llegados</h2>
        <div className={styles.novedadesAcciones}>
          <Link className={styles.textLink} href="/catalogo?orden=novedades">Ver catálogo ↗</Link>
        </div>
      </div>
      <CircularRail id="novedades-fotos" label="recién llegados" className={styles.novedadesFotos}
        cards={novedades.map(prenda => ({
          id: "novedad-" + prenda.id,
          href: "/producto/" + prenda.id + "?origen=inicio",
          name: prenda.name,
          image: prenda.imagen,
          code: prenda.code,
          price: Number(prenda.price_dozen).toFixed(2),
          unoptimized: !canOptimizeProductImage(prenda.imagen),
        }))} />
    </section>
  );
}
