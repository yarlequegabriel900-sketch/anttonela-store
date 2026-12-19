CREATE TABLE pos_v2.inventory_initialization (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
    snapshot_id text NOT NULL UNIQUE,
    product_count integer NOT NULL,
    total_units bigint NOT NULL,
    snapshot jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pos_v2.inventory_initialization
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON pos_v2.inventory_initialization FROM PUBLIC;

CREATE FUNCTION pos_v2.initialize_inventory(
    p_snapshot_id text,
    p_inventory jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_existing pos_v2.inventory_initialization%ROWTYPE;
    v_count integer;
    v_total bigint;
    v_expected integer;
BEGIN

    IF p_snapshot_id IS NULL OR
       p_snapshot_id !~ '^[A-Za-z0-9_-]{16,100}$' THEN
        RAISE EXCEPTION 'Identificador invalido';
    END IF;

    IF jsonb_typeof(p_inventory) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Inventario invalido';
    END IF;

    IF jsonb_array_length(p_inventory) NOT BETWEEN 1 AND 10000 THEN
        RAISE EXCEPTION 'Cantidad de productos invalida';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended('POS_V2_INITIAL_INVENTORY',0)
    );

    LOCK TABLE pos_v2.sales,
               pos_v2.products,
               pos_v2.inventory,
               pos_v2.erp_inventory_events,
               pos_v2.stock_movements
    IN SHARE ROW EXCLUSIVE MODE;

    SELECT * INTO v_existing
    FROM pos_v2.inventory_initialization
    WHERE singleton=true;

    IF FOUND THEN

        IF v_existing.snapshot_id=p_snapshot_id
           AND v_existing.snapshot=p_inventory THEN

            RETURN jsonb_build_object(
                'ok',true,
                'duplicado',true,
                'productos',v_existing.product_count,
                'unidades',v_existing.total_units
            );

        END IF;

        RAISE EXCEPTION 'Inventario inicial ya registrado';

    END IF;

    IF EXISTS(SELECT 1 FROM pos_v2.sales)
       OR EXISTS(SELECT 1 FROM pos_v2.erp_inventory_events)
       OR EXISTS(SELECT 1 FROM pos_v2.stock_movements)
       OR EXISTS(SELECT 1 FROM pos_v2.inventory WHERE stock<>0) THEN

        RAISE EXCEPTION 'Existen operaciones o stock previo';

    END IF;

    IF EXISTS(
        SELECT 1
        FROM jsonb_array_elements(p_inventory) x
        WHERE jsonb_typeof(x) IS DISTINCT FROM 'object'
           OR jsonb_typeof(x->'code') IS DISTINCT FROM 'string'
           OR jsonb_typeof(x->'stock') IS DISTINCT FROM 'number'
           OR trim(x->>'code')=''
    ) THEN
        RAISE EXCEPTION 'Registro de inventario invalido';
    END IF;

    IF EXISTS(
        SELECT 1
        FROM jsonb_array_elements(p_inventory) x
        WHERE (x->>'stock')::numeric<0
           OR (x->>'stock')::numeric>2147483647
           OR trunc((x->>'stock')::numeric)
              <> (x->>'stock')::numeric
    ) THEN
        RAISE EXCEPTION 'Stock invalido';
    END IF;

    IF EXISTS(
        SELECT upper(trim(x->>'code'))
        FROM jsonb_array_elements(p_inventory) x
        GROUP BY upper(trim(x->>'code'))
        HAVING count(*)>1
    ) THEN
        RAISE EXCEPTION 'Codigos duplicados';
    END IF;

    IF EXISTS(
        SELECT 1
        FROM jsonb_array_elements(p_inventory) x
        LEFT JOIN pos_v2.products p
          ON p.code=upper(trim(x->>'code'))
        LEFT JOIN pos_v2.inventory i
          ON i.code=p.code
        WHERE p.code IS NULL
           OR i.code IS NULL
           OR NOT p.active
    ) THEN
        RAISE EXCEPTION 'Producto no registrado o inactivo';
    END IF;

    SELECT count(*) INTO v_expected
    FROM pos_v2.products
    WHERE active=true;

    IF jsonb_array_length(p_inventory)<>v_expected THEN
        RAISE EXCEPTION 'Inventario incompleto';
    END IF;

    UPDATE pos_v2.inventory i
    SET stock=(x->>'stock')::integer,
        updated_at=now()
    FROM jsonb_array_elements(p_inventory) x
    WHERE i.code=upper(trim(x->>'code'));

    GET DIAGNOSTICS v_count=ROW_COUNT;

    SELECT coalesce(sum((x->>'stock')::bigint),0)
    INTO v_total
    FROM jsonb_array_elements(p_inventory) x;

    INSERT INTO pos_v2.inventory_initialization(
        singleton,
        snapshot_id,
        product_count,
        total_units,
        snapshot
    )
    VALUES(
        true,
        p_snapshot_id,
        v_count,
        v_total,
        p_inventory
    );

    RETURN jsonb_build_object(
        'ok',true,
        'duplicado',false,
        'productos',v_count,
        'unidades',v_total
    );

END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.initialize_inventory(text,jsonb)
FROM PUBLIC;