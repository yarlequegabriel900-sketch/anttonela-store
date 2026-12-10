import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import Image from "next/image";
import Link from "next/link";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import styles from "./page.module.css";
import ControlesNovedades from "./ControlesNovedades";

const consultarNovedades = unstable_cache(async () => {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data } = await db.from("products")
    .select("id, name, product_images!inner(image_url)")
    .eq("status", "published")
    .not("product_images.image_url", "is", null)
    .order("created_at", { ascending: false })
    .order("id")
    .order("sort_order", { referencedTable: "product_images" })
    .limit(1, { referencedTable: "product_images" })
    .limit(6)
    .throwOnError();
  return data;
}, ["novedades-inicio-v1"], { revalidate: 300 });

export default async function NovedadesInicio() {
  const prendas = await consultarNovedades().catch(() => []);
  const novedades = prendas.flatMap(prenda => {
    const imagen = prenda.product_images[0]?.image_url;
    return imagen ? [{ ...prenda, imagen: productImageSource(imagen) }] : [];
  });
  if (!novedades.length) return null;

  return (
    <section className={styles.novedadesInicio} aria-labelledby="novedades-titulo">
      <div className={styles.novedadesCabecera}>
        <h2 id="novedades-titulo">Recién llegados</h2>
        <div className={styles.novedadesAcciones}>
          <Link className={styles.textLink} href="/catalogo?orden=novedades">Ver catálogo ↗</Link>
          <ControlesNovedades />
        </div>
      </div>
      <ul id="novedades-fotos" className={styles.novedadesFotos}>
        {novedades.map(prenda => (
          <li key={prenda.id}>
            <Link id={"novedad-" + prenda.id} href={"/producto/" + prenda.id + "?origen=inicio"}
              aria-label={"Ver " + prenda.name}>
              <Image src={prenda.imagen} alt={prenda.name} fill
                sizes="(max-width: 640px) 72vw, (max-width: 1000px) 30vw, 16vw"
                loading="lazy" unoptimized={!canOptimizeProductImage(prenda.imagen)} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
