begin;

alter table public.products
  add column other_product_type text,
  add constraint products_other_type_matches_subcategory check (
    other_product_type is null or (
      subcategory_slug is not distinct from 'otros'
      and other_product_type = btrim(other_product_type)
      and char_length(other_product_type) between 1 and 60
    )
  );

commit;
