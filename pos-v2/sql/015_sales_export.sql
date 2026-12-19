CREATE FUNCTION pos_v2.pending_sales_export(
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
