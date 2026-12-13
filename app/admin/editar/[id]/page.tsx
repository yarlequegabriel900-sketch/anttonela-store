import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/utils/require-admin";
import { notFound } from "next/navigation";
import {
  actualizarProducto,
} from "../../actions";
import "../../admin.css";
import { consultarStockERP, normalizarCodigoERP } from "@/utils/erp-stock";
import ImageUploader from "../../nuevo/ImageUploader";
import ProductClassification from "../../ProductClassification";
import { loadProductCategories } from "../../product-classification";
import { visibleProductDetail } from "@/utils/product-detail";

type Props = {
  searchParams: Promise<{ origen?: string }>;
  params: Promise<{
    id: string;
  }>;
};

export default async function EditarProductoPage({ params, searchParams }: Props) {
  const [{ id }, { origen }] = await Promise.all([params, searchParams]);
  const fromPending = origen === "pendientes";
  const backHref = fromPending ? "/admin?clasificacion=pendientes#productos" : "/admin";

  const { supabase } = await requireAdmin();

  const { data: product, error } = await supabase
  .from("products")
  .select(`
    id,
    code,
    name,
    description,
    fabric,
    price_dozen,
   stock_units,
    status,
    featured,
    category_id,
    subcategory_slug,
    other_product_type,
    product_images (
      id,
      image_url,
      sort_order
    )
  `)
  .eq("id", id)
  .single();
  if (error || !product) {
    notFound();
  }

  const [categories, variants] = await Promise.all([
    loadProductCategories(supabase),
    supabase.from("product_variants").select("size, color").eq("product_id", id).eq("active", true),
  ]);
  const missingDetails = [
    !visibleProductDetail(product.fabric) && "tela",
    !visibleProductDetail(product.description) && "descripción",
    variants.data && !variants.data.some(variant => visibleProductDetail(variant.size)) && "tallas",
    variants.data && !variants.data.some(variant => visibleProductDetail(variant.color)) && "colores",
  ].filter(Boolean);

  return (
  <main className="admin-new-product admin-edit-product">
    <div className="admin-new-product-overlay" />

    <div className="admin-new-product-content">
      <div className="admin-new-product-topbar">
        <div>
          <span className="admin-new-product-eyebrow">
            ADMINISTRACIÓN · CATÁLOGO
          </span>
          <h1>Editar producto</h1>
          <p>
            Actualiza la información de la prenda seleccionada.
          </p>
        </div>

        <Link href={backHref} className="admin-back-button">
          {fromPending ? "← VOLVER A PENDIENTES" : "← VOLVER AL ADMINISTRADOR"}
        </Link>
      </div>

      <section className="admin-product-form-card">
        <div className="admin-product-form-header">
          <div>
            <span>EDICIÓN DE PRODUCTO</span>
            <h2>{product.name}</h2>
          </div>

          <div className="admin-edit-code">
            {product.code}
          </div>
        </div>

        <form action={actualizarProducto} className="admin-product-form">
          {missingDetails.length > 0 && <p>Información pendiente de revisar para el catálogo: {missingDetails.join(", ")}.</p>}
          <input type="hidden" name="id" value={product.id} />
          {fromPending && <input type="hidden" name="origen" value="pendientes" />}

          <div className="admin-form-grid">
            <label>
              <span>CÓDIGO</span>
              <input
                type="text"
                name="code"
                defaultValue={product.code}
                required
              />
            </label>

            <label>
              <span>NOMBRE DEL PRODUCTO</span>
              <input
                type="text"
                name="name"
                defaultValue={product.name}
                required
              />
            </label>
          </div>

          <label>
            <span>DESCRIPCIÓN</span>
            <textarea
              name="description"
              defaultValue={product.description || ""}
              rows={5}
            />
          </label>

          <div className="admin-form-grid">
            <label>
              <span>TELA</span>
              <input
                type="text"
                name="fabric"
                defaultValue={product.fabric || ""}
              />
            </label>

            <label>
              <span>ESTADO</span>
              <select name="status" defaultValue={product.status}>
                <option value="draft">Borrador</option>
                <option value="published">Publicado</option>
              </select>
            </label>
          </div>

          <ProductClassification categories={categories} editing
            initialCategory={product.category_id ?? ""}
            initialSubcategory={product.subcategory_slug ?? ""}
            initialOtherType={product.other_product_type ?? ""} />

          <div className="admin-edit-images">
            <div className="admin-edit-images-heading">
              <span>IMÁGENES DEL PRODUCTO</span>
              <p>Ordena las fotos publicadas y nuevas juntas. La primera será la portada al guardar.</p>
            </div>
            <ImageUploader existentes={[...(product.product_images ?? [])]
              .sort((a, b) => a.sort_order - b.sort_order)
              .map(imagen => ({ id: imagen.id, url: imagen.image_url }))} />
          </div>
          <div className="admin-form-grid">
            <label>
              <span>Precio unitario</span>
              <input
                type="number"
                name="price_dozen"
                step="0.01"
                min="0"
                defaultValue={product.price_dozen}
                required
              />
            </label>

            <label>
              <span>STOCK ERP EN UNIDADES</span>
              <Suspense fallback={<input readOnly value="Consultando stock…" />}>
                <ProductStock code={product.code} />
              </Suspense>
              <small>El stock se gestiona en el ERP.</small>
            </label>
          </div>

          <div className="admin-form-actions">
            <Link href={backHref} className="admin-cancel-button">
              CANCELAR
            </Link>

            <button type="submit" className="admin-save-button">
              GUARDAR CAMBIOS →
            </button>
          </div>
        </form>



      </section>
    </div>
  </main>
);
}

async function ProductStock({ code }: { code: string }) {
  const stock = (await consultarStockERP([code])).get(normalizarCodigoERP(code));
  return <input readOnly value={stock ?? "No se pudo consultar"} />;
}
