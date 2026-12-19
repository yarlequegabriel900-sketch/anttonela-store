CREATE TABLE pos_v2.inventory_shadow (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
    captured_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    snapshot jsonb NOT NULL,
    product_count integer NOT NULL,
    total_units bigint NOT NULL
);

ALTER TABLE pos_v2.inventory_shadow ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON pos_v2.inventory_shadow FROM PUBLIC;

CREATE FUNCTION pos_v2.refresh_inventory_shadow(
    p_captured_at timestamptz,
    p_inventory jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pos_v2
AS $$
DECLARE
    v_count integer;
    v_total bigint;
    v_previous timestamptz;
    v_snapshot jsonb;
BEGIN
    PERFORM pg_advisory_xact_lock(
        hashtextextended('POS_V2_SHADOW',0)
    );

    IF EXISTS(
        SELECT 1 FROM pos_v2.inventory_initialization
    ) THEN
        RAISE EXCEPTION 'Inventario definitivo ya inicializado';
    END IF;

    IF p_captured_at IS NULL
       OR p_captured_at > clock_timestamp() + interval '30 seconds'
       OR p_captured_at < clock_timestamp() - interval '10 minutes'
    THEN
        RAISE EXCEPTION 'Captura fuera del intervalo permitido';
    END IF;

    IF jsonb_typeof(p_inventory) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Inventario invalido';
    END IF;

    v_count := jsonb_array_length(p_inventory);

    IF v_count < 1 OR v_count > 10000 THEN
        RAISE EXCEPTION 'Cantidad de productos invalida';
    END IF;

    IF EXISTS(
        SELECT 1
        FROM jsonb_array_elements(p_inventory) x
        WHERE jsonb_typeof(x) IS DISTINCT FROM 'object'
           OR jsonb_typeof(x->'code') IS DISTINCT FROM 'string'
           OR coalesce(x->>'code','') !~ '^[A-Z0-9_-]{1,80}$'
           OR jsonb_typeof(x->'stock') IS DISTINCT FROM 'number'
           OR coalesce(x->>'stock','') !~ '^[0-9]{1,10}$'
    ) THEN
        RAISE EXCEPTION 'Producto o stock invalido';
    END IF;

    IF EXISTS(
        SELECT 1
        FROM jsonb_array_elements(p_inventory) x
        WHERE (x->>'stock')::numeric > 2147483647
    ) THEN
        RAISE EXCEPTION 'Stock fuera de rango';
    END IF;

    IF EXISTS(
        SELECT x->>'code'
        FROM jsonb_array_elements(p_inventory) x
        GROUP BY x->>'code'
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Codigos duplicados';
    END IF;

    SELECT captured_at,snapshot
    INTO v_previous,v_snapshot
    FROM pos_v2.inventory_shadow
    WHERE singleton=true;

    IF v_previous IS NOT NULL THEN
        IF p_captured_at < v_previous THEN
            RETURN jsonb_build_object(
                'ok',true,
                'aplicado',false,
                'motivo','CAPTURA_ANTIGUA'
            );
        END IF;

        IF p_captured_at = v_previous THEN
            IF p_inventory IS DISTINCT FROM v_snapshot THEN
                RAISE EXCEPTION 'Captura repetida con datos diferentes';
            END IF;

            RETURN jsonb_build_object(
                'ok',true,
                'aplicado',false,
                'motivo','DUPLICADA'
            );
        END IF;
    END IF;

    SELECT coalesce(sum((x->>'stock')::bigint),0)
    INTO v_total
    FROM jsonb_array_elements(p_inventory) x;

    INSERT INTO pos_v2.inventory_shadow(
        singleton,captured_at,received_at,
        snapshot,product_count,total_units
    )
    VALUES(
        true,p_captured_at,clock_timestamp(),
        p_inventory,v_count,v_total
    )
    ON CONFLICT(singleton) DO UPDATE SET
        captured_at=excluded.captured_at,
        received_at=excluded.received_at,
        snapshot=excluded.snapshot,
        product_count=excluded.product_count,
        total_units=excluded.total_units;

    RETURN jsonb_build_object(
        'ok',true,
        'aplicado',true,
        'productos',v_count,
        'unidades',v_total,
        'capturado',p_captured_at
    );
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.refresh_inventory_shadow(timestamptz,jsonb)
FROM PUBLIC;