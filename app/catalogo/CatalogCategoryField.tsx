"use client";

import { useState } from "react";

export default function CatalogCategoryField({ categories, category, subcategory }: {
  categories: { slug: string; name: string }[];
  category: string;
  subcategory?: string;
}) {
  const [selection, setSelection] = useState(category);

  return (
    <>
      <label>
        <span>Categoría</span>
        <select name="categoria" value={selection} onChange={event => setSelection(event.target.value)}>
          <option value="">Todas</option>
          {categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
        </select>
      </label>
      {subcategory && selection === category && <input type="hidden" name="subcategoria" value={subcategory} />}
    </>
  );
}
