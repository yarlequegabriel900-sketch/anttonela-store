begin;

create table public.category_subcategories (
  category_id uuid not null references public.categories(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order integer not null,
  primary key (category_id, slug)
);

alter table public.category_subcategories enable row level security;
revoke all on public.category_subcategories from anon, authenticated;
grant select on public.category_subcategories to authenticated;
create policy "Administrators can read product subcategories"
  on public.category_subcategories for select to authenticated
  using ((select public.is_admin()));

with initial(category_slug, slugs, names) as (
  values
    ('varon', array['polos','pantalones','interiores','shorts','camisas','bividis-tank','otros'],
              array['Polos','Pantalones','Interiores','Shorts','Camisas','Bividis / Tank','Otros']),
    ('dama', array['polos','pantalones','interiores','shorts','vestidos','blusas','conjuntos','otros'],
             array['Polos','Pantalones','Interiores','Shorts','Vestidos','Blusas','Conjuntos','Otros']),
    ('nina', array['polos','pantalones','shorts','vestidos','conjuntos','otros'],
             array['Polos','Pantalones','Shorts','Vestidos','Conjuntos','Otros']),
    ('nino', array['polos','pantalones','shorts','conjuntos','otros'],
             array['Polos','Pantalones','Shorts','Conjuntos','Otros']),
    ('accesorios', array['gorras','medias','correas','otros'],
                   array['Gorras','Medias','Correas','Otros'])
)
insert into public.category_subcategories (category_id, slug, name, sort_order)
select c.id, sub.slug, sub.name, sub.position
from public.categories c
join initial i on i.category_slug = translate(lower(trim(c.slug)), 'áéíóúñ', 'aeioun')
cross join lateral unnest(i.slugs, i.names) with ordinality as sub(slug, name, position);

do $$
begin
  if (select count(*) from public.category_subcategories) <> 30
     or (select count(distinct category_id) from public.category_subcategories) <> 5 then
    raise exception 'Se necesitan las categorías existentes varon, dama, nina, nino y accesorios.';
  end if;
end;
$$;

alter table public.products
  add column subcategory_slug text,
  add constraint products_category_subcategory_fk
    foreign key (category_id, subcategory_slug)
    references public.category_subcategories(category_id, slug)
    on delete set null (subcategory_slug);

create index products_category_subcategory_idx
  on public.products (category_id, subcategory_slug)
  where subcategory_slug is not null;

commit;
