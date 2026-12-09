alter table public.order_privacy_claims
  add column if not exists resolution text;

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
        'resolved_at', claim.resolved_at,
        'resolution', claim.resolution
      )
      from public.order_privacy_claims claim
      where claim.order_id = p_order_id
    )
  end;
$function$;

revoke all on function public.anttonela_consultar_reclamo_cuenta(uuid)
  from public, anon;
grant execute on function public.anttonela_consultar_reclamo_cuenta(uuid)
  to authenticated;
