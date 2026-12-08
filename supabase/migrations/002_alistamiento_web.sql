-- Stop before changing the schema if production uses different private RPC contracts.
do $$
begin
  if not exists (
    select 1 from pg_proc where oid = to_regprocedure('public.get_my_orders()')
      and prosecdef and not proretset
  ) or not exists (
    select 1 from pg_proc where oid = to_regprocedure('public.get_order_by_key(uuid,uuid)')
      and prosecdef and not proretset
  ) then
    raise exception 'Verifica las firmas y permisos de get_my_orders y get_order_by_key antes de instalar alistamiento';
  end if;
end $$;

alter table public.orders
  add column if not exists alistamiento_enviado_at timestamptz,
  add column if not exists alistamiento_inicio_at timestamptz,
  add column if not exists alistamiento_fin_at timestamptz,
  add column if not exists alistadora_web text;

create or replace function public.anttonela_fase_cliente(p_id uuid, p_status text)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when p_status <> 'preparing' then p_status
    when o.alistamiento_fin_at is not null then 'ready_to_ship'
    when o.alistamiento_inicio_at is not null then 'preparing'
    when o.alistamiento_enviado_at is not null then 'processing'
    else 'preparing'
  end
  from public.orders o where o.id = p_id;
$$;
revoke all on function public.anttonela_fase_cliente(uuid, text) from public;

create or replace function public.anttonela_mis_pedidos_con_fase()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(
    item || jsonb_build_object('status', coalesce(
      public.anttonela_fase_cliente((item->>'order_id')::uuid, item->>'status'), item->>'status'
    )) order by posicion
  ), '[]'::jsonb)
  from jsonb_array_elements(to_jsonb(public.get_my_orders())) with ordinality as t(item, posicion);
$$;
revoke all on function public.anttonela_mis_pedidos_con_fase() from public;
grant execute on function public.anttonela_mis_pedidos_con_fase() to authenticated;

create or replace function public.anttonela_pedido_con_fase(p_order_id uuid, p_request_key uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  pedido jsonb;
begin
  pedido := to_jsonb(public.get_order_by_key(p_order_id, p_request_key));
  if pedido is null or jsonb_typeof(pedido) <> 'object' or not (pedido ? 'status') then
    return null;
  end if;
  return pedido || jsonb_build_object('status', coalesce(
    public.anttonela_fase_cliente(p_order_id, pedido->>'status'), pedido->>'status'
  ));
end;
$$;
revoke all on function public.anttonela_pedido_con_fase(uuid, uuid) from public;
grant execute on function public.anttonela_pedido_con_fase(uuid, uuid) to anon, authenticated;
