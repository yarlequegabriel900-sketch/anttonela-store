create or replace function public.anttonela_presentar_reclamo_cuenta(
  p_order_id uuid,
  p_reason text,
  p_category text default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_claim_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.orders o
    join public.customers c on c.id = o.customer_id
    where o.id = p_order_id
      and c.auth_user_id = (select auth.uid())
      and o.status = 'shipped'
  ) then
    raise exception 'Pedido no autorizado o no enviado';
  end if;

  if p_reason is null
     or char_length(btrim(p_reason)) not between 3 and 2000 then
    raise exception 'El reclamo debe tener entre 3 y 2000 caracteres';
  end if;

  insert into public.order_privacy_claims (order_id, reason, category)
  values (p_order_id, btrim(p_reason), nullif(btrim(p_category), ''))
  on conflict (order_id) do nothing
  returning id into v_claim_id;

  if v_claim_id is null then
    raise exception 'Este pedido ya tiene un reclamo registrado';
  end if;

  return jsonb_build_object('success', true, 'claim_id', v_claim_id, 'status', 'pendiente');
end;
$function$;

create or replace function public.anttonela_consultar_reclamo_cuenta(
  p_order_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when auth.uid() is null or not exists (
      select 1
      from public.orders o
      join public.customers c on c.id = o.customer_id
      where o.id = p_order_id
        and c.auth_user_id = (select auth.uid())
    ) then null
    else (
      select jsonb_build_object(
        'reason', claim.reason,
        'category', claim.category,
        'opened_at', claim.opened_at,
        'resolved_at', claim.resolved_at
      )
      from public.order_privacy_claims claim
      where claim.order_id = p_order_id
    )
  end;
$function$;

revoke all on function public.anttonela_presentar_reclamo_cuenta(uuid, text, text)
  from public, anon;
revoke all on function public.anttonela_consultar_reclamo_cuenta(uuid)
  from public, anon;
grant execute on function public.anttonela_presentar_reclamo_cuenta(uuid, text, text)
  to authenticated;
grant execute on function public.anttonela_consultar_reclamo_cuenta(uuid)
  to authenticated;
