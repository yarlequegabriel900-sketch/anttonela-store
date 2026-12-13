import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function loadProductCategories(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("categories")
    .select("id, name, slug, category_subcategories(slug, name, sort_order)")
    .eq("active", true);
  if (error) throw new Error("No se pudieron cargar las categorías y subcategorías.");
  return data.map(category => ({
    ...category,
    category_subcategories: category.category_subcategories.sort((a, b) => a.sort_order - b.sort_order),
  }));
}

export async function validateProductClassification(
  supabase: SupabaseClient,
  formData: FormData,
  productId?: string,
) {
  const categoryId = String(formData.get("category_id") ?? "").trim();
  const subcategorySlug = String(formData.get("subcategory_slug") ?? "").trim();
  if (!categoryId) throw new Error("Debes seleccionar una categoría.");

  const categories = await loadProductCategories(supabase);
  const category = categories.find(option => option.id === categoryId);
  if (!category) throw new Error("La categoría seleccionada no es válida.");

  const preserveLegacy = !subcategorySlug && category.category_subcategories.length > 0;
  if (subcategorySlug) {
    if (!category.category_subcategories.some(option => option.slug === subcategorySlug)) {
      throw new Error("La subcategoría no pertenece a la categoría seleccionada.");
    }
  } else if (preserveLegacy) {
    if (!productId) throw new Error("Debes seleccionar una subcategoría.");
    const { data: current, error } = await supabase.from("products")
      .select("category_id, subcategory_slug").eq("id", productId).single();
    if (error) throw new Error("No se pudo verificar la clasificación del producto.");
    if (current.category_id !== categoryId || current.subcategory_slug !== null) {
      throw new Error("Debes seleccionar una subcategoría.");
    }
  }

  const otherType = subcategorySlug === "otros"
    ? String(formData.get("other_product_type") ?? "").trim().replace(/\s+/gu, " ")
    : "";
  if (subcategorySlug === "otros" && !otherType) throw new Error("Escribe el tipo de prenda.");
  if ([...otherType].length > 60) throw new Error("El tipo de prenda admite hasta 60 caracteres.");

  return {
    classification: { category_id: categoryId, subcategory_slug: subcategorySlug || null, other_product_type: otherType || null },
    preserveLegacy,
  };
}
