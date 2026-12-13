import "server-only";
import { canonicalSubcategories, subcategoryKey } from "@/utils/catalog-classification";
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
  let canonicalSlug = subcategorySlug;
  if (subcategorySlug) {
    const chosen = category.category_subcategories.find(option => option.slug === subcategorySlug);
    if (!chosen) {
      throw new Error("La subcategoría no pertenece a la categoría seleccionada.");
    }
    canonicalSlug = canonicalSubcategories(category.category_subcategories)
      .find(option => subcategoryKey(option.name) === subcategoryKey(chosen.name))?.slug ?? subcategorySlug;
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

  const matchingOption = otherType && canonicalSubcategories(category.category_subcategories)
    .find(option => option.slug !== "otros" && subcategoryKey(option.name) === subcategoryKey(otherType));
  if (matchingOption) canonicalSlug = matchingOption.slug;

  return {
    classification: { category_id: categoryId, subcategory_slug: canonicalSlug || null, other_product_type: matchingOption ? null : otherType || null },
    preserveLegacy,
  };
}
