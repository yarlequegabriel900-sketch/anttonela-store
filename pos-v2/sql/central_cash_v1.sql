BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- New objects only. Sales, inventory, payments and ERP tables are not altered.
CREATE TABLE IF NOT EXISTS pos_v2.central_cash_days_v1 (
    fecha date PRIMARY KEY,
    apertura_id uuid NOT NULL UNIQUE,
    fondo numeric(16,2) NOT NULL CHECK (fondo>=0),
    abierto_por text NOT NULL,
    abierto_en timestamptz NOT NULL DEFAULT clock_timestamp(),
    cierre_id uuid UNIQUE,
    cerrado_por text,
    cerrado_en timestamptz,
    cierre jsonb,
    CHECK ((cierre_id IS NULL AND cerrado_por IS NULL AND cerrado_en IS NULL AND cierre IS NULL)
        OR (cierre_id IS NOT NULL AND cerrado_por IS NOT NULL AND cerrado_en IS NOT NULL AND cierre IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS pos_v2.central_cash_moves_v1 (
    id uuid PRIMARY KEY,
    fecha date NOT NULL REFERENCES pos_v2.central_cash_days_v1(fecha),
    tipo text NOT NULL CHECK(tipo IN ('INGRESO','GASTO','RETIRO')),
    concepto text NOT NULL CHECK(length(trim(concepto)) BETWEEN 1 AND 160),
    importe numeric(16,2) NOT NULL CHECK(importe>0),
    responsable text NOT NULL,
    registrado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS central_cash_moves_v1_fecha_idx ON pos_v2.central_cash_moves_v1(fecha,registrado_en,id);
ALTER TABLE pos_v2.central_cash_days_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_v2.central_cash_moves_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pos_v2.central_cash_days_v1,pos_v2.central_cash_moves_v1 FROM PUBLIC,anon,authenticated;

-- This is a single consistent read of the same existing sales and payment records.
CREATE OR REPLACE FUNCTION pos_v2.central_cash_report_v1(p_fecha date)
RETURNS jsonb LANGUAGE sql STABLE
SET search_path=pg_catalog,pos_v2
AS $$
    WITH ventas AS (
        SELECT id,operation_id,sale_number,seller,created_at,customer_name,total,change_amount
          FROM pos_v2.sales
         WHERE created_at >= (p_fecha::timestamp AT TIME ZONE 'America/Lima')
           AND created_at < ((p_fecha+1)::timestamp AT TIME ZONE 'America/Lima')
           AND seller IN ('CAJA-1','CAJA-2','CAJA-3')
         ORDER BY created_at DESC,id DESC
         LIMIT 5001
    ), detalle AS (
        SELECT v.id,v.created_at,
           jsonb_build_object(
             'idOperacion',v.operation_id,'numero',v.sale_number,'caja',v.seller,
             'cliente',coalesce(nullif(v.customer_name,''),'GENERAL'),
             'hora',to_char(v.created_at AT TIME ZONE 'America/Lima','HH24:MI:SS'),
             'total',v.total::text,'vuelto',v.change_amount::text,
             'efectivo',p.efectivo,'yape',p.yape,'plin',p.plin,'otros',p.otros,
             'cantidad',p.cantidad,'invalidos',p.invalidos
           ) AS venta
          FROM ventas v
          CROSS JOIN LATERAL (
            SELECT coalesce(sum(amount) FILTER(WHERE method='EFECTIVO'),0)::text AS efectivo,
                   coalesce(sum(amount) FILTER(WHERE method='YAPE'),0)::text AS yape,
                   coalesce(sum(amount) FILTER(WHERE method='PLIN'),0)::text AS plin,
                   coalesce(sum(amount) FILTER(WHERE method='OTROS'),0)::text AS otros,
                   count(*)::integer AS cantidad,
                   count(*) FILTER(WHERE method IS NULL OR method NOT IN ('EFECTIVO','YAPE','PLIN','OTROS')
                         OR amount IS NULL OR amount<=0)::integer AS invalidos
              FROM pos_v2.payments WHERE sale_id=v.id
          ) p
    )
    SELECT CASE WHEN count(*)>5000
      THEN jsonb_build_object('ok',false,'mensaje','Hay mas de 5000 ventas. No se puede cerrar con un reporte parcial.')
      ELSE jsonb_build_object('ok',true,'fecha',p_fecha::text,'caja','TODAS','generado',statement_timestamp(),
          'ventas',coalesce(jsonb_agg(venta ORDER BY created_at DESC,id DESC),'[]'::jsonb))
      END
    FROM detalle;
$$;
REVOKE ALL ON FUNCTION pos_v2.central_cash_report_v1(date) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION pos_v2.central_cash_action_v1(
    p_fecha date,p_admin text,p_accion text,p_datos jsonb
) RETURNS jsonb LANGUAGE plpgsql
SET search_path=pg_catalog,pos_v2
AS $$
DECLARE
    d pos_v2.central_cash_days_v1%ROWTYPE;
    existente pos_v2.central_cash_moves_v1%ROWTYPE;
    v_id uuid;
    v_monto numeric;
    v_tipo text;
    v_concepto text;
    v_reporte jsonb;
    v_movimientos jsonb;
    v_venta jsonb;
    v_efectivo numeric:=0;
    v_yape numeric:=0;
    v_plin numeric:=0;
    v_otros numeric:=0;
    v_total numeric:=0;
    v_ingresos numeric:=0;
    v_gastos numeric:=0;
    v_retiros numeric:=0;
    v_esperado numeric;
    v_hora timestamptz;
    v_snapshot jsonb;
    v_nuevas integer:=0;
BEGIN
    IF p_fecha IS NULL OR p_fecha > (clock_timestamp() AT TIME ZONE 'America/Lima')::date
       OR p_admin IS NULL OR length(trim(p_admin)) NOT BETWEEN 1 AND 100
       OR p_accion IS NULL OR p_accion NOT IN ('leer','abrir','movimiento','cerrar') THEN
        RAISE EXCEPTION 'Datos de caja central invalidos';
    END IF;

    IF p_accion<>'leer' THEN
        -- Every modification is tied to an immutable UUID and a validated decimal amount.
        IF p_datos->>'id' IS NULL OR
           p_datos->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           OR p_datos->>'monto' IS NULL OR p_datos->>'monto' !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' THEN
            RAISE EXCEPTION 'Importe o identificador invalido';
        END IF;
        v_id:=(p_datos->>'id')::uuid;
        v_monto:=(p_datos->>'monto')::numeric;
    END IF;

    IF p_accion='abrir' THEN
        INSERT INTO pos_v2.central_cash_days_v1(fecha,apertura_id,fondo,abierto_por)
        VALUES(p_fecha,v_id,v_monto,p_admin)
        ON CONFLICT(fecha) DO NOTHING;
    END IF;

    -- Serialize mutations for this date so moves cannot slip into a frozen closure.
    IF p_accion='leer' THEN
        SELECT * INTO d FROM pos_v2.central_cash_days_v1 WHERE fecha=p_fecha;
    ELSE
        SELECT * INTO d FROM pos_v2.central_cash_days_v1 WHERE fecha=p_fecha FOR UPDATE;
    END IF;
    IF NOT FOUND THEN
        IF p_accion<>'leer' THEN RAISE EXCEPTION 'Registre primero el fondo inicial'; END IF;
        RETURN jsonb_build_object('ok',true,'fecha',p_fecha::text,'estado','SIN_APERTURA',
             'reporte',pos_v2.central_cash_report_v1(p_fecha),'movimientos','[]'::jsonb);
    END IF;

    IF p_accion='abrir' AND (d.apertura_id<>v_id OR d.fondo<>v_monto OR d.abierto_por<>p_admin) THEN
        RAISE EXCEPTION 'Ya existe una apertura para esta fecha';
    END IF;

    IF p_accion='movimiento' THEN
        v_tipo:=p_datos->>'tipo';
        v_concepto:=trim(coalesce(p_datos->>'concepto',''));
        IF v_tipo IS NULL OR v_tipo NOT IN ('INGRESO','GASTO','RETIRO') OR v_monto<=0
           OR length(v_concepto) NOT BETWEEN 1 AND 160 THEN
            RAISE EXCEPTION 'Movimiento invalido';
        END IF;
        SELECT * INTO existente FROM pos_v2.central_cash_moves_v1 WHERE id=v_id;
        IF FOUND THEN
            IF existente.fecha<>p_fecha OR existente.tipo<>v_tipo OR existente.importe<>v_monto
               OR existente.concepto<>v_concepto OR existente.responsable<>p_admin THEN
                RAISE EXCEPTION 'Identificador de movimiento reutilizado';
            END IF;
        ELSE
            IF d.cierre_id IS NOT NULL THEN RAISE EXCEPTION 'La caja de esta fecha ya esta cerrada'; END IF;
            INSERT INTO pos_v2.central_cash_moves_v1(id,fecha,tipo,concepto,importe,responsable)
            VALUES(v_id,p_fecha,v_tipo,v_concepto,v_monto,p_admin);
        END IF;
    END IF;

    IF d.cierre_id IS NOT NULL THEN
        IF p_accion='cerrar' AND (d.cierre_id<>v_id OR (d.cierre->>'contado')::numeric<>v_monto OR d.cerrado_por<>p_admin) THEN
            RAISE EXCEPTION 'La caja de esta fecha ya esta cerrada';
        END IF;
        -- Sales remain enabled. Detect any sale absent from the immutable closure.
        SELECT count(*)::integer INTO v_nuevas FROM pos_v2.sales s
        WHERE s.seller IN ('CAJA-1','CAJA-2','CAJA-3')
            AND s.created_at >= (p_fecha::timestamp AT TIME ZONE 'America/Lima')
            AND s.created_at < ((p_fecha+1)::timestamp AT TIME ZONE 'America/Lima')
            AND NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements(d.cierre->'reporte'->'ventas') j
                WHERE j->>'idOperacion'=s.operation_id::text
            );
        RETURN jsonb_build_object('ok',true,'fecha',p_fecha::text,'estado','CERRADA',
            'cierre',d.cierre,'ventasPosteriores',v_nuevas,'apertura',jsonb_build_object(
            'fondo',d.fondo::text,'por',d.abierto_por,'en',d.abierto_en));
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'tipo',tipo,'concepto',concepto,'importe',importe::text,
          'responsable',responsable,'registradoEn',registrado_en) ORDER BY registrado_en,id),'[]'::jsonb),
          coalesce(sum(importe) FILTER(WHERE tipo='INGRESO'),0),
          coalesce(sum(importe) FILTER(WHERE tipo='GASTO'),0),
          coalesce(sum(importe) FILTER(WHERE tipo='RETIRO'),0)
    INTO v_movimientos,v_ingresos,v_gastos,v_retiros
    FROM pos_v2.central_cash_moves_v1 WHERE fecha=p_fecha;

    v_reporte:=pos_v2.central_cash_report_v1(p_fecha);
    IF p_accion='cerrar' THEN
        IF v_reporte->>'ok'<>'true' THEN RAISE EXCEPTION 'Reporte incompleto; no se puede cerrar'; END IF;
        FOR v_venta IN SELECT value FROM jsonb_array_elements(v_reporte->'ventas') LOOP
            IF v_venta->>'idOperacion' IS NULL OR v_venta->>'numero' IS NULL
              OR v_venta->>'total' IS NULL OR v_venta->>'vuelto' IS NULL
              OR v_venta->>'efectivo' IS NULL OR v_venta->>'yape' IS NULL
              OR v_venta->>'plin' IS NULL OR v_venta->>'otros' IS NULL
              OR (v_venta->>'cantidad')::int<1 OR (v_venta->>'invalidos')::int<>0
              OR (v_venta->>'total')::numeric<=0 OR (v_venta->>'vuelto')::numeric<0
              OR (v_venta->>'efectivo')::numeric < (v_venta->>'vuelto')::numeric
              OR (v_venta->>'efectivo')::numeric-(v_venta->>'vuelto')::numeric+
                 (v_venta->>'yape')::numeric+(v_venta->>'plin')::numeric+
                 (v_venta->>'otros')::numeric <> (v_venta->>'total')::numeric THEN
                RAISE EXCEPTION 'Existen pagos no conciliados; no se puede cerrar';
            END IF;
            v_efectivo:=v_efectivo+(v_venta->>'efectivo')::numeric-(v_venta->>'vuelto')::numeric;
            v_yape:=v_yape+(v_venta->>'yape')::numeric;
            v_plin:=v_plin+(v_venta->>'plin')::numeric;
            v_otros:=v_otros+(v_venta->>'otros')::numeric;
            v_total:=v_total+(v_venta->>'total')::numeric;
        END LOOP;
        v_esperado:=d.fondo+v_efectivo+v_ingresos-v_gastos-v_retiros;
        IF coalesce(p_datos->>'esperado','') !~ '^-?[0-9]{1,15}(\.[0-9]{1,2})?$'
          OR coalesce(p_datos->>'ventas','') !~ '^[0-9]{1,5}$'
          OR coalesce(p_datos->>'movimientos','') !~ '^[0-9]{1,8}$' THEN
            RAISE EXCEPTION 'Datos de cierre invalidos';
        END IF;
        IF (p_datos->>'esperado')::numeric<>v_esperado
           OR (p_datos->>'ventas')::int<>jsonb_array_length(v_reporte->'ventas')
           OR (p_datos->>'movimientos')::int<>jsonb_array_length(v_movimientos) THEN
            RAISE EXCEPTION 'Las ventas o movimientos cambiaron; actualice antes de cerrar';
        END IF;
        v_hora:=clock_timestamp();
        v_snapshot:=jsonb_build_object('fecha',p_fecha::text,'fondo',d.fondo::text,
            'abiertoPor',d.abierto_por,'abiertoEn',d.abierto_en,'cerradoPor',p_admin,'cerradoEn',v_hora,
            'efectivoNeto',v_efectivo::text,'ingresos',v_ingresos::text,'gastos',v_gastos::text,
            'retiros',v_retiros::text,'esperado',v_esperado::text,'contado',v_monto::text,
            'diferencia',(v_monto-v_esperado)::text,'movimientos',v_movimientos,'reporte',v_reporte);
        UPDATE pos_v2.central_cash_days_v1 SET cierre_id=v_id,cerrado_por=p_admin,cerrado_en=v_hora,cierre=v_snapshot
        WHERE fecha=p_fecha;
        RETURN jsonb_build_object('ok',true,'fecha',p_fecha::text,'estado','CERRADA',
            'cierre',v_snapshot,'ventasPosteriores',0,
            'apertura',jsonb_build_object('fondo',d.fondo::text,'por',d.abierto_por,'en',d.abierto_en));
    END IF;

    RETURN jsonb_build_object('ok',true,'fecha',p_fecha::text,'estado','ABIERTA',
        'apertura',jsonb_build_object('fondo',d.fondo::text,'por',d.abierto_por,'en',d.abierto_en),
        'movimientos',v_movimientos,'reporte',v_reporte);
END;
$$;
REVOKE ALL ON FUNCTION pos_v2.central_cash_action_v1(date,text,text,jsonb) FROM PUBLIC,anon,authenticated;
-- Exercise only the new central-cash objects, then rollback every test row.
SAVEPOINT prueba_central_v1;
DO $test$
DECLARE
    f date:='1900-01-01';
    r jsonb;
    a text:='PRUEBA_INSTALACION';
BEGIN
    IF EXISTS(SELECT 1 FROM pos_v2.central_cash_days_v1 WHERE fecha=f)
       OR EXISTS(SELECT 1 FROM pos_v2.sales WHERE created_at >= (f::timestamp AT TIME ZONE 'America/Lima')
          AND created_at < ((f+1)::timestamp AT TIME ZONE 'America/Lima')) THEN
        RAISE EXCEPTION 'Fecha reservada para prueba no disponible';
    END IF;
    r:=pos_v2.central_cash_action_v1(f,a,'abrir','{"id":"11111111-1111-4111-8111-111111111111","monto":"100.00"}');
    IF r->>'estado'<>'ABIERTA' THEN RAISE EXCEPTION 'Prueba apertura incorrecta'; END IF;
    PERFORM pos_v2.central_cash_action_v1(f,a,'movimiento','{"id":"22222222-2222-4222-8222-222222222222","monto":"10.00","tipo":"GASTO","concepto":"PRUEBA"}');
    r:=pos_v2.central_cash_action_v1(f,a,'movimiento','{"id":"22222222-2222-4222-8222-222222222222","monto":"10.00","tipo":"GASTO","concepto":"PRUEBA"}');
    IF jsonb_array_length(r->'movimientos')<>1 THEN RAISE EXCEPTION 'Prueba duplicados incorrecta'; END IF;
    PERFORM pos_v2.central_cash_action_v1(f,a,'movimiento','{"id":"33333333-3333-4333-8333-333333333333","monto":"5.00","tipo":"INGRESO","concepto":"PRUEBA"}');
    BEGIN
        PERFORM pos_v2.central_cash_action_v1(f,a,'cerrar','{"id":"44444444-4444-4444-8444-444444444444","monto":"95.00","esperado":"100.00","ventas":"0","movimientos":"2"}');
        RAISE EXCEPTION 'Prueba de cierre desactualizado no rechazo';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM<>'Las ventas o movimientos cambiaron; actualice antes de cerrar' THEN RAISE; END IF;
    END;
    r:=pos_v2.central_cash_action_v1(f,a,'cerrar','{"id":"44444444-4444-4444-8444-444444444444","monto":"95.00","esperado":"95.00","ventas":"0","movimientos":"2"}');
    IF r->>'estado'<>'CERRADA' OR (r->'cierre'->>'esperado')::numeric<>95
       OR (r->'cierre'->>'diferencia')::numeric<>0 THEN RAISE EXCEPTION 'Prueba cierre incorrecta'; END IF;
    r:=pos_v2.central_cash_action_v1(f,a,'leer','{}');
    IF r->>'estado'<>'CERRADA' OR (r->'cierre'->>'contado')::numeric<>95 THEN RAISE EXCEPTION 'Prueba reimpresion incorrecta'; END IF;
    BEGIN
        PERFORM pos_v2.central_cash_action_v1(f,a,'movimiento','{"id":"55555555-5555-4555-8555-555555555555","monto":"1.00","tipo":"GASTO","concepto":"PRUEBA"}');
        RAISE EXCEPTION 'Prueba de cierre inmutable no rechazo';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM<>'La caja de esta fecha ya esta cerrada' THEN RAISE; END IF;
    END;
END;
$test$;
ROLLBACK TO SAVEPOINT prueba_central_v1;
RELEASE SAVEPOINT prueba_central_v1;
COMMIT;
