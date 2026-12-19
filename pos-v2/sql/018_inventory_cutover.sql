CREATE OR REPLACE FUNCTION pos_v2.validate_inventory_cutover()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
DECLARE
    s pos_v2.inventory_shadow%ROWTYPE;
    v_missing integer;
    v_extra integer;
    v_sales integer;
    v_initialized integer;
    v_age numeric;
    v_nonzero integer;
    v_movements integer;
BEGIN
    SELECT * INTO s
    FROM pos_v2.inventory_shadow
    WHERE singleton = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok',false,
            'motivo','SIN_CAPTURA'
        );
    END IF;

    v_age := extract(
        epoch FROM clock_timestamp()-s.captured_at
    );

    SELECT count(*) INTO v_missing
    FROM jsonb_to_recordset(s.snapshot)
        AS x(code text,stock integer)
    LEFT JOIN pos_v2.products p
        ON p.code=x.code AND p.active
    WHERE p.code IS NULL;

    SELECT count(*) INTO v_extra
    FROM pos_v2.products p
    WHERE p.active
      AND NOT EXISTS (
        SELECT 1
        FROM jsonb_to_recordset(s.snapshot)
            AS x(code text,stock integer)
        WHERE x.code=p.code
      );

    SELECT count(*) INTO v_sales
    FROM pos_v2.sales;

    SELECT count(*) INTO v_initialized
    FROM pos_v2.inventory_initialization;

    SELECT count(*) INTO v_nonzero
    FROM pos_v2.inventory
    WHERE stock<>0;

    SELECT count(*) INTO v_movements
    FROM pos_v2.stock_movements;

    RETURN jsonb_build_object(
        'ok',
            v_missing=0
            AND v_extra=0
            AND v_sales=0
            AND v_initialized=0
            AND v_nonzero=0
            AND v_movements=0
            AND v_age BETWEEN 0 AND 90,
        'productos',s.product_count,
        'unidades',s.total_units,
        'capturado',s.captured_at,
        'antiguedad_segundos',round(v_age),
        'sin_catalogo',v_missing,
        'sin_inventario',v_extra,
        'ventas',v_sales,
        'inicializado',v_initialized,
        'inventario_preexistente',v_nonzero,
        'movimientos_preexistentes',v_movements
    );
END;
$$;

CREATE OR REPLACE FUNCTION pos_v2.initialize_from_shadow(
    p_snapshot_id text,
    p_expected_capture timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
DECLARE
    s pos_v2.inventory_shadow%ROWTYPE;
    v_check jsonb;
    v_result jsonb;
BEGIN
    PERFORM pg_advisory_xact_lock(
        hashtextextended('POS_V2_SHADOW',0)
    );

    LOCK TABLE pos_v2.products,
               pos_v2.inventory,
               pos_v2.sales,
               pos_v2.stock_movements,
               pos_v2.inventory_initialization
    IN ACCESS EXCLUSIVE MODE;

    v_check := pos_v2.validate_inventory_cutover();

    IF NOT coalesce((v_check->>'ok')::boolean,false) THEN
        RAISE EXCEPTION 'Inventario no preparado: %',v_check;
    END IF;

    SELECT * INTO s
    FROM pos_v2.inventory_shadow
    WHERE singleton=true;

    IF s.captured_at IS DISTINCT FROM p_expected_capture THEN
        RAISE EXCEPTION 'La captura cambio';
    END IF;

    SELECT pos_v2.initialize_inventory(
        p_snapshot_id,s.snapshot
    ) INTO v_result;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.validate_inventory_cutover()
FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.initialize_from_shadow(text,timestamptz)
FROM PUBLIC;