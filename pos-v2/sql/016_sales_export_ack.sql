CREATE OR REPLACE FUNCTION pos_v2.pending_sales_export(
    p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT coalesce(jsonb_agg(x.datos ORDER BY x.id),'[]'::jsonb)
    FROM (
        SELECT
            q.id,
            jsonb_build_object(
                'queue_id',q.id,
                'sale_id',q.sale_id,
                'idOperacion',(SELECT s.operation_id FROM pos_v2.sales s WHERE s.id=q.sale_id),
                'venta',pos_v2.sale_response(q.sale_id,false),
                'faltantes',(
                    SELECT coalesce(jsonb_agg(
                        jsonb_build_object(
                            'codigo',p.code,
                            'cantidad',p.quantity
                        )
                    ),'[]'::jsonb)
                    FROM pos_v2.pending_stock p
                    WHERE p.sale_id=q.sale_id
                )
            ) AS datos
        FROM pos_v2.sync_queue q
        WHERE q.status='PENDING'
        ORDER BY q.id
        LIMIT greatest(1,least(coalesce(p_limit,50),100))
    ) x;
$$;

REVOKE ALL ON FUNCTION
pos_v2.pending_sales_export(integer)
FROM PUBLIC;

CREATE FUNCTION pos_v2.ack_sales_export(
    p_queue_id bigint,
    p_sale_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_status text;
BEGIN
    SELECT status INTO v_status
    FROM pos_v2.sync_queue
    WHERE id=p_queue_id
      AND sale_id=p_sale_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Exportacion no encontrada';
    END IF;

    IF v_status='SYNCED' THEN
        RETURN jsonb_build_object(
            'ok',true,'duplicado',true
        );
    END IF;

    IF v_status<>'PENDING' THEN
        RAISE EXCEPTION 'Estado de exportacion invalido';
    END IF;

    UPDATE pos_v2.sync_queue
    SET status='SYNCED'
    WHERE id=p_queue_id
      AND sale_id=p_sale_id;

    RETURN jsonb_build_object(
        'ok',true,'duplicado',false
    );
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.ack_sales_export(bigint,uuid)
FROM PUBLIC;