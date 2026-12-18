CREATE OR REPLACE FUNCTION pos_v2.catalog_price(p_code text)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    SELECT jsonb_build_object(
        'codigo', p.code,
        'descripcion', p.name,
        'precioNormal', p.normal_price,
        'precioMayorista', p.wholesale_price,
        'eventoActivo', e.active,
        'precioSugerido', CASE
            WHEN e.active THEN nullif(p.wholesale_price,0)
            ELSE p.normal_price
        END,
        'stock', i.stock
    )
    FROM pos_v2.products p
    JOIN pos_v2.inventory i ON i.code = p.code
    CROSS JOIN (
        SELECT coalesce((
            SELECT value = 'true'::jsonb
            FROM pos_v2.settings
            WHERE key = 'christmas_event'
        ),false) AS active
    ) e
    WHERE p.code = p_code AND p.active;
$$;

CREATE OR REPLACE FUNCTION pos_v2.validate_sale_input(
    p_items jsonb,
    p_payments jsonb
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    x jsonb;
    q numeric;
BEGIN
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
       OR jsonb_typeof(p_payments) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Formato invalido';
    END IF;

    FOR x IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        IF jsonb_typeof(x->'code') IS DISTINCT FROM 'string'
           OR jsonb_typeof(x->'quantity') IS DISTINCT FROM 'number'
           OR jsonb_typeof(x->'price') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION 'Datos de producto invalidos';
        END IF;

        q := (x->>'quantity')::numeric;

        IF q <= 0 OR q <> trunc(q)
           OR q > 2147483647 THEN
            RAISE EXCEPTION 'Cantidad invalida';
        END IF;
    END LOOP;

    FOR x IN SELECT value FROM jsonb_array_elements(p_payments)
    LOOP
        IF jsonb_typeof(x->'method') IS DISTINCT FROM 'string'
           OR jsonb_typeof(x->'amount') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION 'Formato de pago invalido';
        END IF;
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION pos_v2.catalog_price(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION pos_v2.validate_sale_input(jsonb,jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION pos_v2.confirm_and_print(
    p_operation_id text,
    p_seller text,
    p_items jsonb,
    p_payments jsonb,
    p_customer_name text DEFAULT '',
    p_dni text DEFAULT '',
    p_ce text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_result jsonb;
    v_id uuid;
    v_duplicate boolean;
    v_sale pos_v2.sales%ROWTYPE;
    v_name text;
    v_dni text;
    v_ce text;
    v_document text;
    v_type text;
BEGIN
    v_name := trim(coalesce(p_customer_name,''));
    v_dni := trim(coalesce(p_dni,''));
    v_ce := upper(trim(coalesce(p_ce,'')));

    IF length(v_name) > 100 THEN
        RAISE EXCEPTION 'Nombre del cliente demasiado largo';
    END IF;

    IF v_dni <> '' AND v_ce <> '' THEN
        RAISE EXCEPTION 'Registra un solo documento por cliente';
    END IF;

    IF v_dni <> '' AND v_dni !~ '^[0-9]{8}$' THEN
        RAISE EXCEPTION 'DNI invalido';
    END IF;

    IF v_ce <> '' AND v_ce !~ '^[A-Z0-9]{1,20}$' THEN
        RAISE EXCEPTION 'Carne de extranjeria invalido';
    END IF;

    v_document := nullif(coalesce(
        nullif(v_dni,''),v_ce
    ),'');

    v_type := CASE
        WHEN v_dni <> '' THEN 'DNI'
        WHEN v_ce <> '' THEN 'CE'
        ELSE NULL
    END;

    PERFORM pos_v2.validate_sale_input(p_items,p_payments);

    v_result := pos_v2.confirm_sale(
        p_operation_id,
        p_seller,
        p_items,
        p_payments
    );

    v_id := (v_result->>'sale_id')::uuid;
    v_duplicate := (v_result->>'duplicate')::boolean;

    IF v_duplicate THEN
        SELECT * INTO v_sale
        FROM pos_v2.sales
        WHERE id = v_id;

        IF coalesce(v_sale.customer_name,'') <> v_name
           OR v_sale.customer_document IS DISTINCT FROM v_document
           OR v_sale.customer_document_type IS DISTINCT FROM v_type THEN
            RAISE EXCEPTION 'ID reutilizado con otro cliente';
        END IF;

        RETURN pos_v2.sale_response(v_id,true);
    END IF;

    UPDATE pos_v2.sales
    SET customer_name = v_name,
        customer_document = v_document,
        customer_document_type = v_type,
        savings_status = CASE
            WHEN NOT EXISTS (
                SELECT 1 FROM pos_v2.sale_items
                WHERE sale_id = v_id
                AND normal_price > 0
            ) THEN 'UNAVAILABLE'
            WHEN EXISTS (
                SELECT 1 FROM pos_v2.sale_items
                WHERE sale_id = v_id
                AND (normal_price IS NULL OR normal_price <= 0)
            ) THEN 'PARTIAL'
            ELSE 'COMPLETE'
        END
    WHERE id = v_id;

    UPDATE pos_v2.sync_queue
    SET payload = payload || jsonb_build_object(
        'nombreCliente',v_name,
        'dniCliente',v_dni,
        'ceCliente',v_ce
    )
    WHERE sale_id = v_id;

    RETURN pos_v2.sale_response(v_id,false);
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.confirm_and_print(
    text,text,jsonb,jsonb,text,text,text
)
FROM PUBLIC;

