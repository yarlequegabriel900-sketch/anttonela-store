CREATE TABLE pos_v2.erp_inventory_events (
    event_id text PRIMARY KEY,
    code text NOT NULL REFERENCES pos_v2.products(code),
    movement_type text NOT NULL,
    quantity integer NOT NULL CHECK(quantity <> 0),
    stock_before integer NOT NULL CHECK(stock_before >= 0),
    stock_after integer NOT NULL CHECK(stock_after >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pos_v2.erp_inventory_events
ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION pos_v2.apply_inventory_event(
    p_event_id text,
    p_code text,
    p_type text,
    p_quantity integer
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_existing pos_v2.erp_inventory_events%ROWTYPE;
    v_before integer;
    v_after integer;
BEGIN
    p_code := upper(trim(p_code));

    IF p_event_id IS NULL
       OR p_event_id !~ '^[A-Za-z0-9_-]{16,100}$'
       OR coalesce(p_code,'') = ''
       OR p_quantity IS NULL
       OR p_quantity = 0
       OR p_type IS NULL
       OR p_type NOT IN (
           'TRANSFER_IN',
           'TRANSFER_OUT',
           'RETURN',
           'ADJUSTMENT'
       )
    THEN
        RAISE EXCEPTION 'Movimiento invalido';
    END IF;

    IF p_type IN ('TRANSFER_IN','RETURN')
       AND p_quantity < 0
    THEN
        RAISE EXCEPTION 'Cantidad positiva requerida';
    END IF;

    IF p_type = 'TRANSFER_OUT'
       AND p_quantity > 0
    THEN
        RAISE EXCEPTION 'Cantidad negativa requerida';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended('ERP:' || p_event_id,0)
    );

    SELECT *
    INTO v_existing
    FROM pos_v2.erp_inventory_events
    WHERE event_id = p_event_id;

    IF FOUND THEN
        IF v_existing.code IS DISTINCT FROM p_code
           OR v_existing.quantity IS DISTINCT FROM p_quantity
           OR v_existing.movement_type IS DISTINCT FROM p_type
        THEN
            RAISE EXCEPTION 'Identificador reutilizado';
        END IF;

        RETURN jsonb_build_object(
            'ok',true,
            'duplicado',true,
            'stockResultante',v_existing.stock_after
        );
    END IF;

    SELECT stock INTO v_before
    FROM pos_v2.inventory
    WHERE code = p_code
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Codigo no registrado: %',p_code;
    END IF;

    v_after := v_before + p_quantity;

    IF v_after < 0 THEN
        RAISE EXCEPTION 'Stock insuficiente';
    END IF;

    UPDATE pos_v2.inventory
    SET stock = v_after,
        updated_at = now()
    WHERE code = p_code;

    INSERT INTO pos_v2.erp_inventory_events(
        event_id,code,movement_type,
        quantity,stock_before,stock_after
    )
    VALUES(
        p_event_id,p_code,p_type,
        p_quantity,v_before,v_after
    );

    INSERT INTO pos_v2.stock_movements(
        code,movement_type,quantity,
        stock_before,stock_after
    )
    VALUES(
        p_code,p_type,p_quantity,
        v_before,v_after
    );

    RETURN jsonb_build_object(
        'ok',true,
        'duplicado',false,
        'stockResultante',v_after
    );
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.apply_inventory_event(text,text,text,integer)
FROM PUBLIC;