"use client";

import { useState } from "react";

export default function CatalogCategoryField({ categories, category, subcategory }: {
  categories: { slug: string; name: string; category_subcategories: { slug: string; name: string; sort_order: number }[] }[];
  category: string;
  subcategory?: string;
}) {
  const [selection, setSelection] = useState(category);
  const options = [...(categories.find(item => item.slug === selection)?.category_subcategories ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order);

  return (
    <>
      <label>
        <span>Categoría</span>
        <select name="categoria" value={selection} onChange={event => setSelection(event.target.value)}>
          <option value="">Todas</option>
          {categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
        </select>
      </label>
      {options.length > 0 && <label>
        <span>Tipo de prenda</span>
        <select key={selection} name="subcategoria" defaultValue={selection === category ? subcategory ?? "" : ""}>
          <option value="todas">Todas las prendas</option>
          {options.map(option => <option key={option.slug} value={option.slug}>{option.name}</option>)}
        </select>
      </label>}
    </>
  );
}
