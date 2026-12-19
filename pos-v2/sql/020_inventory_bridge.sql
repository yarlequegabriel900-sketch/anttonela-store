CREATE OR REPLACE FUNCTION pos_v2.export_inventory_state()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
DECLARE
    v_mode text;
    v_inventory jsonb;
BEGIN
    SELECT mode INTO STRICT v_mode
    FROM pos_v2.inventory_authority
    WHERE singleton=true;

    IF v_mode <> 'POS_V2' THEN
        RETURN jsonb_build_object(
            'ok',false,
            'motivo','ERP_CONSERVA_AUTORIDAD'
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pos_v2.inventory_initialization
    ) THEN
        RAISE EXCEPTION 'Inventario no inicializado';
    END IF;

    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'codigo',i.code,
                'stock',i.stock,
                'actualizado',i.updated_at
            ) ORDER BY i.code
        ),
        '[]'::jsonb
    )
    INTO v_inventory
    FROM pos_v2.inventory i
    JOIN pos_v2.products p ON p.code=i.code
    WHERE p.active;

    RETURN jsonb_build_object(
        'ok',true,
        'autoridad',v_mode,
        'capturado',clock_timestamp(),
        'productos',jsonb_array_length(v_inventory),
        'inventario',v_inventory
    );
END;
$$;

CREATE OR REPLACE FUNCTION pos_v2.erp_inventory_bridge()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
DECLARE
    v_mode text;
BEGIN
    SELECT mode INTO STRICT v_mode
    FROM pos_v2.inventory_authority
    WHERE singleton=true
    FOR SHARE;

    IF v_mode IN ('ERP','TRANSITION') THEN
        RETURN jsonb_build_object(
            'ok',true,
            'autoridad',v_mode,
            'aplicar',false
        );
    END IF;

    RETURN pos_v2.export_inventory_state()
        || jsonb_build_object('aplicar',true);
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.export_inventory_state()
FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.erp_inventory_bridge()
FROM PUBLIC;