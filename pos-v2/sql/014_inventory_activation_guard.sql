CREATE FUNCTION pos_v2.require_initialized_inventory()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pos_v2
AS $$
BEGIN

    IF NOT EXISTS(
        SELECT 1
        FROM pos_v2.inventory_initialization
        WHERE singleton=true
    ) THEN

        RAISE EXCEPTION
            'Inventario inicial pendiente';

    END IF;

    RETURN NEW;

END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.require_initialized_inventory()
FROM PUBLIC;

CREATE TRIGGER guard_inventory_before_sale
BEFORE INSERT ON pos_v2.sales
FOR EACH ROW
EXECUTE FUNCTION pos_v2.require_initialized_inventory();

CREATE TRIGGER guard_inventory_before_erp_event
BEFORE INSERT ON pos_v2.erp_inventory_events
FOR EACH ROW
EXECUTE FUNCTION pos_v2.require_initialized_inventory();