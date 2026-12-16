begin;

-- A product can have several showcase slides, one for each uploaded gallery photo.
alter table public.collection_panoramas add column id uuid default gen_random_uuid();
update public.collection_panoramas set id = gen_random_uuid() where id is null;
alter table public.collection_panoramas alter column id set not null;
alter table public.collection_panoramas drop constraint collection_panoramas_pkey;
alter table public.collection_panoramas add primary key (id);
create index if not exists collection_panoramas_product_id_idx on public.collection_panoramas(product_id);

commit;
