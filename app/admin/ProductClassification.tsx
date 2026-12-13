"use client";

import { useId, useRef, useState } from "react";
import { categoryIcon } from "@/utils/category-icons";
import { canonicalSubcategories, subcategoryKey, type SubcategoryOption } from "@/utils/catalog-classification";
import styles from "./product-classification.module.css";

type Category = {
  id: string;
  name: string;
  slug: string;
  category_subcategories: SubcategoryOption[];
};

const order = ["varon", "dama", "nino", "nina", "accesorios"];

function normalizeSlug(slug: string) {
  return slug.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export default function ProductClassification({ categories, initialCategory = "", initialSubcategory = "", initialOtherType = "", editing = false }: {
  categories: Category[];
  initialCategory?: string;
  initialSubcategory?: string;
  initialOtherType?: string;
  editing?: boolean;
}) {
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [subcategory, setSubcategory] = useState(() => {
    const options = categories.find(item => item.id === initialCategory)?.category_subcategories ?? [];
    const stored = options.find(option => option.slug === initialSubcategory);
    return stored
      ? canonicalSubcategories(options).find(option => subcategoryKey(option.name) === subcategoryKey(stored.name))?.slug ?? initialSubcategory
      : initialSubcategory;
  });
  const disclosure = useRef<HTMLDetailsElement>(null);
  const groupId = useId();
  const category = categories.find(option => option.id === categoryId);
  const ordered = [...categories].sort((a, b) => {
    const rank = (slug: string) => (order.indexOf(normalizeSlug(slug)) + 1 || order.length + 1);
    return rank(a.slug) - rank(b.slug) || a.name.localeCompare(b.name, "es");
  });
  const required = !(editing && categoryId === initialCategory && !initialSubcategory);

  return (
    <div className={styles.classification}>
      <details ref={disclosure} className={styles.disclosure}>
        <summary id={groupId}>
          <span>Categoría <span aria-hidden="true">*</span></span>
          <strong>{category?.name ?? "Selecciona una categoría"}</strong>
        </summary>
        <fieldset aria-labelledby={groupId} className={styles.categories}>
          {ordered.map(option => (
            <label className={styles.option} key={option.id}>
              <input type="radio" name="category_id" value={option.id} checked={categoryId === option.id}
                required
                onInvalid={() => { if (disclosure.current) disclosure.current.open = true; }}
                onChange={() => { setCategoryId(option.id); setSubcategory(""); }} />
              <span className={styles.icon} aria-hidden="true">{categoryIcon(option.slug)}</span>
              <span className={styles.optionName}>{option.name}</span>
            </label>
          ))}
          {!ordered.length && <p role="alert">No hay categorías activas disponibles.</p>}
        </fieldset>
      </details>

      {Boolean(category?.category_subcategories.length) && (
        <fieldset className={styles.subcategories} key={categoryId}>
          <legend>Subcategoría {required && <span aria-hidden="true">*</span>}</legend>
          {canonicalSubcategories(category?.category_subcategories ?? []).map(option => (
            <label className={styles.option} key={option.slug}>
              <input type="radio" name="subcategory_slug" value={option.slug}
                checked={subcategory === option.slug} required={required}
                onChange={() => setSubcategory(option.slug)} />
              <span className={styles.icon} aria-hidden="true">{categoryIcon(option.slug)}</span>
              <span className={styles.optionName}>{option.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {subcategory === "otros" && (
        <label className={styles.otherType}>
          <span>Tipo de prenda</span>
          <input name="other_product_type" required maxLength={60} defaultValue={categoryId === initialCategory ? initialOtherType : ""}
            placeholder="Ejemplo: Enterizo" />
        </label>
      )}
    </div>
  );
}
