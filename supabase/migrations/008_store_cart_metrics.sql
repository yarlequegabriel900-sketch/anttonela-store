create table public.store_cart_events (
  cart_id uuid not null,
  stage text not null check (stage in ('cart', 'quote')),
  recorded_at timestamptz not null default now(),
  primary key (cart_id, stage)
);

alter table public.store_cart_events enable row level security;
revoke all on public.store_cart_events from anon, authenticated;
grant insert (cart_id, stage) on public.store_cart_events to anon, authenticated;
grant select on public.store_cart_events to authenticated;

create policy "Store visitors record checkout stages" on public.store_cart_events
for insert to anon, authenticated with check (true);

create policy "Admin reads checkout stages" on public.store_cart_events
for select to authenticated using ((select public.is_admin()));

create index store_cart_events_recorded_at on public.store_cart_events (recorded_at)
where stage = 'cart';

create function public.weekly_store_funnel(p_from timestamptz, p_to timestamptz)
returns table (carts bigint, carts_quoted bigint)
language sql stable security invoker set search_path = ''
as $$
  select count(*), count(quote.cart_id)
  from public.store_cart_events as cart
  left join public.store_cart_events as quote
    on quote.cart_id = cart.cart_id and quote.stage = 'quote'
    and quote.recorded_at >= cart.recorded_at
  where (select public.is_admin()) and cart.stage = 'cart'
    and cart.recorded_at >= p_from and cart.recorded_at < p_to;
$$;

revoke all on function public.weekly_store_funnel(timestamptz, timestamptz) from public, anon;
grant execute on function public.weekly_store_funnel(timestamptz, timestamptz) to authenticated;
