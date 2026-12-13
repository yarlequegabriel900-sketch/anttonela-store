begin;

grant select on public.category_subcategories to anon;

create policy "Public can read subcategories with published products"
  on public.category_subcategories for select to anon, authenticated
  using (
    exists (
      select 1 from public.categories c
      where c.id = category_subcategories.category_id and c.active
    )
    and exists (
      select 1 from public.products p
      where p.category_id = category_subcategories.category_id
        and p.subcategory_slug = category_subcategories.slug
        and p.status = 'published'
    )
  );

commit;
