CREATE TABLE pos_v2.inventory_authority (
    singleton boolean PRIMARY KEY DEFAULT true
        CHECK(singleton),
    mode text NOT NULL
        CHECK(mode IN ('ERP','TRANSITION','POS_V2')),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO pos_v2.inventory_authority(singleton,mode)
VALUES(true,'ERP');

ALTER TABLE pos_v2.inventory_authority
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON pos_v2.inventory_authority FROM PUBLIC;

CREATE OR REPLACE FUNCTION pos_v2.get_inventory_authority()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
    SELECT jsonb_build_object(
        'ok',true,
        'modo',mode,
        'actualizado',updated_at
    )
    FROM pos_v2.inventory_authority
    WHERE singleton=true;
$$;

CREATE OR REPLACE FUNCTION pos_v2.require_pos_authority()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
DECLARE
    v_mode text;
BEGIN
    SELECT mode INTO v_mode
    FROM pos_v2.inventory_authority
    WHERE singleton=true
    FOR SHARE;

    IF v_mode IS DISTINCT FROM 'POS_V2' THEN
        RAISE EXCEPTION
            'POS V2 no autorizado para modificar inventario';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER pos_v2_authority_sales
BEFORE INSERT ON pos_v2.sales
FOR EACH ROW
EXECUTE FUNCTION pos_v2.require_pos_authority();

CREATE TRIGGER pos_v2_authority_movements
BEFORE INSERT ON pos_v2.erp_inventory_events
FOR EACH ROW
EXECUTE FUNCTION pos_v2.require_pos_authority();

CREATE OR REPLACE FUNCTION pos_v2.inventory_operational_status()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog,pos_v2
AS $$
    SELECT jsonb_build_object(
        'autoridad',
            (SELECT mode
             FROM pos_v2.inventory_authority
             WHERE singleton=true),

        'productos',
            (SELECT count(*) FROM pos_v2.products
             WHERE active),

        'productos_sin_precio',
            (SELECT count(*) FROM pos_v2.products
             WHERE active AND normal_price IS NULL),

        'unidades_definitivas',
            (SELECT coalesce(sum(stock),0)
             FROM pos_v2.inventory),

        'unidades_provisionales',
            (SELECT total_units
             FROM pos_v2.inventory_shadow
             WHERE singleton=true),

        'ventas',
            (SELECT count(*) FROM pos_v2.sales),

        'movimientos',
            (SELECT count(*)
             FROM pos_v2.erp_inventory_events),

        'exportaciones_pendientes',
            (SELECT count(*)
             FROM pos_v2.sync_queue
             WHERE status='PENDING'),

        'inicializado',
            EXISTS(
                SELECT 1
                FROM pos_v2.inventory_initialization
            )
    );
$$;

REVOKE ALL ON FUNCTION
pos_v2.get_inventory_authority()
FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.require_pos_authority()
FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.inventory_operational_status()
FROM PUBLIC;