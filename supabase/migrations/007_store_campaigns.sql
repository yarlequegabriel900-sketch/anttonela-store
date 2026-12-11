create table public.store_campaigns (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  title text not null check (length(trim(title)) between 1 and 80),
  notice text not null default '' check (length(notice) <= 160),
  desktop_video text not null check (length(desktop_video) between 1 and 2048),
  mobile_video text not null check (length(mobile_video) between 1 and 2048),
  poster text not null check (length(poster) between 1 and 2048),
  product_ids uuid[] not null check (cardinality(product_ids) between 1 and 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  enabled boolean not null default false
);

alter table public.store_campaigns enable row level security;
revoke all on public.store_campaigns from anon, authenticated;
grant select on public.store_campaigns to anon, authenticated;
grant insert, update on public.store_campaigns to authenticated;

create policy "Public reads active store campaigns"
on public.store_campaigns for select to anon, authenticated
using (enabled and starts_at <= now() and now() < ends_at);

create policy "Admin reads store campaigns"
on public.store_campaigns for select to authenticated
using ((select public.is_admin()));

create policy "Admin inserts store campaigns"
on public.store_campaigns for insert to authenticated
with check ((select public.is_admin()));

create policy "Admin updates store campaigns"
on public.store_campaigns for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-media', 'campaign-media', true, 25000000,
  array['video/mp4', 'image/jpeg', 'image/png', 'image/webp']);

create policy "Admin uploads campaign media"
on storage.objects for insert to authenticated
with check (bucket_id = 'campaign-media' and (select public.is_admin()));

insert into public.store_campaigns
  (slug, title, notice, desktop_video, mobile_video, poster, product_ids, starts_at, ends_at)
select
  'verano-anttonela', 'Verano Anttonela', 'Descubre la selección mayorista de verano.',
  '/colecciones/campana-escritorio.mp4', '/colecciones/campana-celular.mp4',
  '/colecciones/campana-portada.webp', array_agg(id order by code),
  '2026-12-21 09:00:00-05'::timestamptz, '2027-01-31 23:00:00-05'::timestamptz
from public.products
where upper(code) in ('A0723', 'A0768', 'A0767', 'A0654') and status = 'published'
having count(*) > 0;
