CREATE OR REPLACE FUNCTION pos_v2.sync_catalog(p_products jsonb)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_item jsonb;
    v_code text;
    v_name text;
    v_normal numeric;
    v_wholesale numeric;
    v_count integer := 0;
BEGIN
    IF p_products IS NULL
       OR jsonb_typeof(p_products) <> 'array'
    THEN
        RAISE EXCEPTION 'Catalogo invalido';
    END IF;

    IF jsonb_array_length(p_products) > 5000 THEN
        RAISE EXCEPTION 'Lote demasiado grande';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_products) AS x(item)
        GROUP BY upper(trim(item->>'code'))
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Codigos duplicados';
    END IF;

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_products)
        ORDER BY upper(trim(value->>'code'))
    LOOP
        v_code := upper(trim(v_item->>'code'));
        v_name := trim(v_item->>'name');
        v_normal := (v_item->>'normal_price')::numeric;
        v_wholesale := (v_item->>'wholesale_price')::numeric;

        IF coalesce(v_code,'') = ''
           OR length(v_code) > 80
           OR coalesce(v_name,'') = ''
           OR length(v_name) > 300
           OR v_normal < 0
           OR v_wholesale < 0
        THEN
            RAISE EXCEPTION 'Producto invalido: %', v_code;
        END IF;

        INSERT INTO pos_v2.products (
            code,
            name,
            normal_price,
            wholesale_price
        )
        VALUES (
            v_code,
            v_name,
            v_normal,
            v_wholesale
        )
        ON CONFLICT (code) DO UPDATE SET
            name = EXCLUDED.name,
            normal_price = EXCLUDED.normal_price,
            wholesale_price = EXCLUDED.wholesale_price
        WHERE
            products.name IS DISTINCT FROM EXCLUDED.name
            OR products.normal_price IS DISTINCT FROM EXCLUDED.normal_price
            OR products.wholesale_price IS DISTINCT FROM EXCLUDED.wholesale_price;

        INSERT INTO pos_v2.inventory(code,stock)
        VALUES(v_code,0)
        ON CONFLICT(code) DO NOTHING;

        v_count := v_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'ok',true,
        'procesados',v_count
    );
END;
$$;

REVOKE ALL ON FUNCTION pos_v2.sync_catalog(jsonb) FROM PUBLIC;