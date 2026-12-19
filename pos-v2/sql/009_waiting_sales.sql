CREATE TABLE pos_v2.waiting_sales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_id text NOT NULL UNIQUE,
    seller text NOT NULL,
    label text NOT NULL DEFAULT '',
    payload jsonb NOT NULL,
    version integer NOT NULL DEFAULT 1,
    status text NOT NULL DEFAULT 'WAITING'
        CHECK (status IN ('WAITING','CLOSED','CANCELLED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX waiting_sales_status_idx
ON pos_v2.waiting_sales(status,updated_at DESC);

CREATE OR REPLACE FUNCTION pos_v2.save_waiting_sale(
    p_operation_id text,
    p_seller text,
    p_label text,
    p_payload jsonb,
    p_version integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_row pos_v2.waiting_sales%ROWTYPE;
BEGIN
    IF p_operation_id IS NULL
       OR p_operation_id !~ '^[a-zA-Z0-9_-]{16,80}$' THEN
        RAISE EXCEPTION 'Operacion invalida';
    END IF;

    IF p_seller IS NULL OR length(trim(p_seller)) < 2 THEN
        RAISE EXCEPTION 'Vendedor invalido';
    END IF;

    IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Carrito invalido';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(p_operation_id,0)
    );

    IF EXISTS (
        SELECT 1 FROM pos_v2.sales
        WHERE operation_id = p_operation_id
    ) THEN
        RAISE EXCEPTION 'Venta ya confirmada';
    END IF;

    SELECT * INTO v_row
    FROM pos_v2.waiting_sales
    WHERE operation_id = p_operation_id
    FOR UPDATE;

    IF FOUND THEN
        IF v_row.seller <> p_seller THEN
            RAISE EXCEPTION 'Carrito de otro vendedor';
        END IF;

        IF v_row.status <> 'WAITING' THEN
            RAISE EXCEPTION 'Carrito cerrado';
        END IF;

        IF v_row.version IS DISTINCT FROM p_version THEN
            RAISE EXCEPTION 'Version desactualizada';
        END IF;

        UPDATE pos_v2.waiting_sales
        SET payload = p_payload,
            label = coalesce(p_label,''),
            version = version + 1,
            updated_at = now()
        WHERE id = v_row.id
        RETURNING * INTO v_row;
    ELSE
        IF p_version IS DISTINCT FROM 0 THEN
            RAISE EXCEPTION 'Version invalida';
        END IF;

        INSERT INTO pos_v2.waiting_sales(
            operation_id,seller,label,payload
        )
        VALUES (
            p_operation_id,p_seller,
            coalesce(p_label,''),p_payload
        )
        RETURNING * INTO v_row;
    END IF;

    RETURN jsonb_build_object(
        'ok',true,
        'idBorrador',v_row.id,
        'idOperacion',v_row.operation_id,
        'version',v_row.version,
        'etiqueta',v_row.label
    );
END;
$$;

CREATE OR REPLACE FUNCTION pos_v2.list_waiting_sales(
    p_seller text
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    SELECT jsonb_build_object(
        'ok',true,
        'carritos',coalesce(jsonb_agg(
            jsonb_build_object(
                'idBorrador',w.id,
                'idOperacion',w.operation_id,
                'etiqueta',w.label,
                'version',w.version,
                'fecha',w.updated_at
            ) ORDER BY w.updated_at DESC
        ),'[]'::jsonb)
    )
    FROM pos_v2.waiting_sales w
    WHERE w.status = 'WAITING'
    AND w.seller = p_seller
    AND NOT EXISTS (
        SELECT 1 FROM pos_v2.sales s
        WHERE s.operation_id = w.operation_id
    );
$$;

CREATE OR REPLACE FUNCTION pos_v2.get_waiting_sale(
    p_id uuid,
    p_seller text
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    SELECT jsonb_build_object(
        'ok',true,
        'idBorrador',w.id,
        'idOperacion',w.operation_id,
        'etiqueta',w.label,
        'version',w.version,
        'datos',w.payload
    )
    FROM pos_v2.waiting_sales w
    WHERE w.id = p_id
    AND w.seller = p_seller
    AND w.status = 'WAITING'
    AND NOT EXISTS (
        SELECT 1 FROM pos_v2.sales s
        WHERE s.operation_id = w.operation_id
    );
$$;

CREATE OR REPLACE FUNCTION pos_v2.cancel_waiting_sale(
    p_id uuid,
    p_seller text,
    p_version integer
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_operation text;
BEGIN
    SELECT operation_id INTO v_operation
    FROM pos_v2.waiting_sales
    WHERE id = p_id AND seller = p_seller;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Carrito no disponible';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(v_operation,0)
    );

    UPDATE pos_v2.waiting_sales
    SET status = 'CANCELLED',
        version = version + 1,
        updated_at = now()
    WHERE id = p_id
    AND seller = p_seller
    AND version = p_version
    AND status = 'WAITING'
    AND NOT EXISTS (
        SELECT 1 FROM pos_v2.sales
        WHERE operation_id = v_operation
    );

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Carrito no disponible o desactualizado';
    END IF;

    RETURN jsonb_build_object('ok',true);
END;
$$;

CREATE OR REPLACE FUNCTION pos_v2.close_waiting_after_sale()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pos_v2.waiting_sales
        WHERE operation_id = NEW.operation_id
        AND (status = 'CANCELLED' OR seller <> NEW.seller)
    ) THEN
        RAISE EXCEPTION 'Carrito cancelado o no autorizado';
    END IF;

    UPDATE pos_v2.waiting_sales
    SET status = 'CLOSED',
        version = version + 1,
        updated_at = now()
    WHERE operation_id = NEW.operation_id
    AND status = 'WAITING';

    RETURN NEW;
END;
$$;

CREATE TRIGGER close_waiting_after_sale
AFTER INSERT ON pos_v2.sales
FOR EACH ROW
EXECUTE FUNCTION pos_v2.close_waiting_after_sale();

REVOKE ALL ON TABLE pos_v2.waiting_sales FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.save_waiting_sale(text,text,text,jsonb,integer),
pos_v2.list_waiting_sales(text),
pos_v2.get_waiting_sale(uuid,text),
pos_v2.cancel_waiting_sale(uuid,text,integer),
pos_v2.close_waiting_after_sale()
FROM PUBLIC;
