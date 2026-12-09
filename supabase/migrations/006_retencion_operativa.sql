-- Retención de datos operativos de pedidos.
-- La programación aplica estas reglas diariamente en UTC (03:15 en Perú).
-- El historial financiero básico y las líneas de productos se mantienen separados
-- de los datos que identifican al cliente; los comprobantes tributarios no se tocan.

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

alter table public.orders
  alter column customer_id drop not null;

alter table public.orders
  add column if not exists privacy_anonymized_at timestamptz,
  add column if not exists pickup_confirmed_at timestamptz,
  add column if not exists return_pending boolean not null default false;

create table if not exists public.privacy_retention_runs (
  id bigint generated always as identity primary key,
  executed_at timestamptz not null default now(),
  dni_cleared integer not null default 0,
  orders_anonymized integer not null default 0,
  claims_redacted integer not null default 0
);

alter table public.privacy_retention_runs enable row level security;
revoke all on public.privacy_retention_runs from public, anon, authenticated;

create or replace function public.anttonela_aplicar_retencion_privacidad()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_dni_cleared integer := 0;
  v_orders_anonymized integer := 0;
  v_claims_redacted integer := 0;
  v_log_rows_pruned integer := 0;
begin
  -- El DNI deja de estar en la copia operativa del pedido cancelado antes del despacho.
  -- Para envíos, se depura a los 90 días; un reclamo aún abierto conserva su expediente.
  update public.orders o
  set dni = null
  where o.dni is not null
    and not o.return_pending
    and (
      (o.status = 'cancelled' and o.shipped_at is null and o.cancelled_at is not null)
      or (o.pickup_confirmed_at is not null and o.shipped_at <= now() - interval '90 days')
    )
    and not exists (
      select 1
      from public.order_privacy_claims c
      where c.order_id = o.id
        and c.resolved_at is null
    );
  get diagnostics v_dni_cleared = row_count;

  -- A los 12 meses se desvincula la identidad del cliente y se invalida la clave
  -- privada del pedido. Se conservan los importes y las líneas para el registro
  -- comercial/tributario; no se conservan datos de contacto del cliente.
  update public.orders o
  set customer_id = null,
      customer_name = 'Cliente anonimizado',
      customer_phone = '',
      dni = null,
      destination = null,
      agency = null,
      address = null,
      notes = null,
      request_key = gen_random_uuid(),
      request_fingerprint = null,
      privacy_anonymized_at = now()
  where o.privacy_anonymized_at is null
    and not o.return_pending
    and (o.shipped_at is null or o.pickup_confirmed_at is not null)
    and (
      case
        when o.status = 'cancelled' then o.cancelled_at
        else o.shipped_at
      end
    ) <= now() - interval '12 months'
    and (o.shipped_at is not null or o.cancelled_at is not null)
    and not exists (
      select 1
      from public.order_privacy_claims c
      where c.order_id = o.id
        and c.resolved_at is null
    );
  get diagnostics v_orders_anonymized = row_count;

  -- El expediente cerrado conserva únicamente fechas y evidencia mínima del flujo.
  update public.order_privacy_claims c
  set reason = 'Contenido depurado tras vencer el plazo de conservación.',
      category = null,
      admin_response = null,
      resolution = null
  where c.resolved_at is not null
    and exists (
      select 1
      from public.orders o
      where o.id = c.order_id
        and o.privacy_anonymized_at is not null
    )
    and (
      c.reason <> 'Contenido depurado tras vencer el plazo de conservación.'
      or c.category is not null
      or c.admin_response is not null
      or c.resolution is not null
    );
  get diagnostics v_claims_redacted = row_count;

  delete from public.privacy_retention_runs
  where executed_at < now() - interval '24 months';
  get diagnostics v_log_rows_pruned = row_count;

  insert into public.privacy_retention_runs (
    dni_cleared,
    orders_anonymized,
    claims_redacted
  ) values (
    v_dni_cleared,
    v_orders_anonymized,
    v_claims_redacted
  );

  return jsonb_build_object(
    'success', true,
    'dni_cleared', v_dni_cleared,
    'orders_anonymized', v_orders_anonymized,
    'claims_redacted', v_claims_redacted,
    'old_run_logs_pruned', v_log_rows_pruned
  );
end;
$function$;

revoke all on function public.anttonela_aplicar_retencion_privacidad()
  from public, anon, authenticated;

-- Corre cada día a las 03:15, hora de Perú (08:15 UTC).
select cron.schedule(
  'anttonela-retencion-privacidad-diaria',
  '15 8 * * *',
  'select public.anttonela_aplicar_retencion_privacidad();'
);
