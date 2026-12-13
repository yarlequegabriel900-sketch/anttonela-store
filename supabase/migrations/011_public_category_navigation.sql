begin;

-- Expose only labels for active categories, including labels without products.
-- Existing policies continue to govern which products are visible.
alter policy "Public can read subcategories with published products"
  on public.category_subcategories
  rename to "Public can read subcategories of active categories";

alter policy "Public can read subcategories of active categories"
  on public.category_subcategories
  using (
    exists (
      select 1 from public.categories c
      where c.id = category_subcategories.category_id and c.active
    )
  );

commit;
