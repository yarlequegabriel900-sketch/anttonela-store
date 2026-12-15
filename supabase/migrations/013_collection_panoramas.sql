begin;

create table public.collection_panoramas (
  product_id uuid primary key references public.products(id) on delete cascade,
  desktop_path text not null,
  mobile_path text not null,
  approved boolean not null default false,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.collection_panoramas enable row level security;
grant select on public.collection_panoramas to anon, authenticated;
grant insert, update, delete on public.collection_panoramas to authenticated;

create policy "Read eligible collection panoramas" on public.collection_panoramas
for select to anon, authenticated using (
  approved and enabled and exists (
    select 1 from public.products p where p.id = product_id and p.status = 'published'
  )
);

create policy "Admins manage collection panoramas" on public.collection_panoramas
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('collection-panoramas', 'collection-panoramas', true, 2500000, array['image/webp']);

create policy "Admins manage panorama files" on storage.objects
for all to authenticated
using (bucket_id = 'collection-panoramas' and (select public.is_admin()))
with check (bucket_id = 'collection-panoramas' and (select public.is_admin()));

commit;
