-- Inventario físico de mayorista. Aislado por completo de stock, pedidos y reservas.
begin;
create table if not exists public.inventory_audits (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(btrim(label)) between 1 and 100),
  created_at timestamptz not null default now(),
  created_by uuid not null,
  closed_at timestamptz,
  closed_by uuid
);
create unique index if not exists inventory_one_open on public.inventory_audits ((true)) where closed_at is null;
create table if not exists public.inventory_expected (
  audit_id uuid not null references public.inventory_audits(id),
  code text not null check (code ~ '^A[0-9]{4}$'),
  description text not null check (length(btrim(description)) between 1 and 300),
  category text not null check (category in ('DAMA','VARÓN','NIÑO','NIÑA','ACCESORIOS','UNISEX','SIN CLASIFICAR')),
  erp_units integer not null check (erp_units >= 0),
  primary key(audit_id,code)
);
create table if not exists public.inventory_count_events (
  id uuid primary key,
  audit_id uuid not null references public.inventory_audits(id),
  code text not null check (code ~ '^A[0-9]{4}$'),
  description text not null check (length(btrim(description)) between 1 and 300),
  zone text not null check (zone in ('DAMA','VARÓN','NIÑO','NIÑA','ACCESORIOS','NOVEDADES','UNISEX','SIN CLASIFICAR')),
  location text not null check (length(btrim(location)) between 1 and 60),
  units integer not null check (units between 1 and 1000000),
  created_at timestamptz not null default now(),
  created_by uuid not null,
  voided_at timestamptz,
  voided_by uuid,
  void_reason text
);
create unique index if not exists inventory_unique_active_location on public.inventory_count_events(audit_id,code,zone,location) where voided_at is null;
create index if not exists inventory_count_audit on public.inventory_count_events(audit_id,created_at,id);
-- Permiso independiente: no se convierte al contador en administrador del ERP.
create table if not exists public.inventory_operators (
  user_id uuid primary key references auth.users(id),
  assigned_by uuid not null,
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.inventory_operators enable row level security;
revoke all on public.inventory_operators from anon,authenticated;
create or replace function public.inventory_can_access() returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
  select auth.uid() is not null and (public.is_admin() is true or exists(select 1 from public.inventory_operators o where o.user_id=auth.uid() and o.revoked_at is null));
$$;
revoke all on function public.inventory_can_access() from public,anon;
grant execute on function public.inventory_can_access() to authenticated;
create or replace function public.inventory_set_operator(p_email text,p_enabled boolean) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_id uuid;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then raise exception 'NO_AUTORIZADO'; end if;
  if p_enabled is null then raise exception 'NO_AUTORIZADO'; end if;
  select id into strict v_id from auth.users where lower(email)=lower(btrim(p_email));
  if p_enabled then
    insert into public.inventory_operators(user_id,assigned_by,revoked_at) values(v_id,auth.uid(),null)
    on conflict(user_id) do update set assigned_by=excluded.assigned_by,assigned_at=now(),revoked_at=null;
  else
    update public.inventory_operators set revoked_at=now() where user_id=v_id;
  end if;
exception when no_data_found then raise exception 'CUENTA_NO_EXISTE'; when too_many_rows then raise exception 'CUENTA_AMBIGUA';
end $$;
revoke all on function public.inventory_set_operator(text,boolean) from public,anon;
grant execute on function public.inventory_set_operator(text,boolean) to authenticated;
alter table public.inventory_audits enable row level security;
alter table public.inventory_expected enable row level security;
alter table public.inventory_count_events enable row level security;
-- Los auxiliares de auditoría no permiten escrituras directas desde un cliente.
revoke all on public.inventory_audits, public.inventory_expected, public.inventory_count_events from anon,authenticated;
grant select on public.inventory_audits,public.inventory_expected,public.inventory_count_events to authenticated;
drop policy if exists inventory_admin_read on public.inventory_audits;
create policy inventory_admin_read on public.inventory_audits for select to authenticated using (public.inventory_can_access() is true);
drop policy if exists inventory_admin_read on public.inventory_expected;
create policy inventory_admin_read on public.inventory_expected for select to authenticated using (public.inventory_can_access() is true);
drop policy if exists inventory_admin_read on public.inventory_count_events;
create policy inventory_admin_read on public.inventory_count_events for select to authenticated using (public.inventory_can_access() is true);

create or replace function public.inventory_start(p_label text,p_rows jsonb) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_id uuid;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then raise exception 'NO_AUTORIZADO'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'LISTA_INVALIDA'; end if;
  if jsonb_array_length(p_rows) not between 1 and 2000 then raise exception 'LISTA_INVALIDA'; end if;
  insert into public.inventory_audits(label,created_by) values(btrim(p_label),auth.uid()) returning id into v_id;
  insert into public.inventory_expected(audit_id,code,description,category,erp_units)
  select v_id,upper(btrim(x.code)),btrim(x.description),x.category,x.erp_units
  from jsonb_to_recordset(p_rows) as x(code text,description text,category text,erp_units integer);
  return v_id;
end $$;

create or replace function public.inventory_record(p_audit uuid,p_event uuid,p_code text,p_zone text,p_location text,p_units integer,p_unknown_description text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_audit public.inventory_audits%rowtype; v_existing public.inventory_count_events%rowtype; v_description text; v_location text;
begin
  if public.inventory_can_access() is distinct from true then raise exception 'NO_AUTORIZADO'; end if;
  if p_event is null or p_units is null or p_units not between 1 and 1000000 or p_code is null or p_code !~ '^A[0-9]{4}$' then raise exception 'CONTEO_INVALIDO'; end if;
  v_location:=upper(btrim(p_location));
  select * into v_audit from public.inventory_audits where id=p_audit for update;
  if not found then raise exception 'AUDITORIA_INEXISTENTE'; end if;
  select * into v_existing from public.inventory_count_events where id=p_event;
  if found then
    if v_existing.audit_id=p_audit and v_existing.code=p_code and v_existing.zone=p_zone and v_existing.location=v_location and v_existing.units=p_units and v_existing.created_by=auth.uid() then return v_existing.id; end if;
    raise exception 'IDENTIFICADOR_REUTILIZADO';
  end if;
  if v_audit.closed_at is not null then raise exception 'AUDITORIA_CERRADA'; end if;
  select description into v_description from public.inventory_expected where audit_id=p_audit and code=p_code;
  if not found then v_description:=btrim(p_unknown_description); end if;
  if v_description is null or length(v_description) not between 1 and 300 then raise exception 'DESCRIPCION_REQUERIDA'; end if;
  if exists(select 1 from public.inventory_count_events where audit_id=p_audit and code=p_code and zone=p_zone and location=v_location and voided_at is null) then raise exception 'UBICACION_YA_CONTADA'; end if;
  insert into public.inventory_count_events(id,audit_id,code,description,zone,location,units,created_by)
  values(p_event,p_audit,p_code,v_description,p_zone,v_location,p_units,auth.uid());
  return p_event;
end $$;

create or replace function public.inventory_void(p_audit uuid,p_event uuid,p_reason text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_closed timestamptz;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then raise exception 'NO_AUTORIZADO'; end if;
  if p_reason is null or length(btrim(p_reason)) not between 3 and 300 then raise exception 'MOTIVO_REQUERIDO'; end if;
  select closed_at into v_closed from public.inventory_audits where id=p_audit for update;
  if not found or v_closed is not null then raise exception 'AUDITORIA_NO_ABIERTA'; end if;
  update public.inventory_count_events set voided_at=now(),voided_by=auth.uid(),void_reason=btrim(p_reason) where id=p_event and audit_id=p_audit and voided_at is null;
  if not found then raise exception 'CONTEO_NO_ACTIVO'; end if;
end $$;
create or replace function public.inventory_close(p_audit uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then raise exception 'NO_AUTORIZADO'; end if;
  update public.inventory_audits set closed_at=now(),closed_by=auth.uid() where id=p_audit and closed_at is null;
  if not found then raise exception 'AUDITORIA_NO_ABIERTA'; end if;
end $$;
-- Una sola lectura consistente; evita omitir o duplicar filas durante conteos simultáneos.
create or replace function public.inventory_read(p_audit uuid) returns jsonb
language plpgsql stable security invoker set search_path=pg_catalog,public as $$
declare v_result jsonb;
begin
  if public.inventory_can_access() is distinct from true then raise exception 'NO_AUTORIZADO'; end if;
  select jsonb_build_object(
    'audit',jsonb_build_object('id',a.id,'label',a.label,'created_at',a.created_at,'closed_at',a.closed_at),
    'expected',coalesce((select jsonb_agg(to_jsonb(e) order by e.code) from public.inventory_expected e where e.audit_id=a.id),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at,c.id) from public.inventory_count_events c where c.audit_id=a.id),'[]'::jsonb)
  ) into v_result from public.inventory_audits a where a.id=p_audit;
  if v_result is null then raise exception 'AUDITORIA_INEXISTENTE'; end if;
  return v_result;
end $$;
revoke all on function public.inventory_read(uuid) from public,anon;
grant execute on function public.inventory_read(uuid) to authenticated;
revoke all on function public.inventory_start(text,jsonb),public.inventory_record(uuid,uuid,text,text,text,integer,text),public.inventory_void(uuid,uuid,text),public.inventory_close(uuid) from public,anon;
grant execute on function public.inventory_start(text,jsonb),public.inventory_record(uuid,uuid,text,text,text,integer,text),public.inventory_void(uuid,uuid,text),public.inventory_close(uuid) to authenticated;
commit;
