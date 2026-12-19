CREATE INDEX IF NOT EXISTS pos_sales_seller_date_idx
ON pos_v2.sales(seller,created_at DESC);

CREATE OR REPLACE FUNCTION pos_v2.find_operation(
    p_operation_id text
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    SELECT pos_v2.sale_response(s.id,true)
    FROM pos_v2.sales s
    WHERE s.operation_id = p_operation_id;
$$;

CREATE OR REPLACE FUNCTION pos_v2.reprint_sale(
    p_operation_id text
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    SELECT pos_v2.sale_response(s.id,false)
    FROM pos_v2.sales s
    WHERE s.operation_id = p_operation_id;
$$;

CREATE OR REPLACE FUNCTION pos_v2.sale_history(
    p_from date,
    p_to date,
    p_seller text DEFAULT NULL,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    WITH filtered AS (
        SELECT s.*
        FROM pos_v2.sales s
        WHERE s.created_at >=
            (p_from::timestamp AT TIME ZONE 'America/Lima')
        AND s.created_at <
            ((p_to + 1)::timestamp AT TIME ZONE 'America/Lima')
        AND (p_seller IS NULL OR s.seller = p_seller)
    ),
    page AS (
        SELECT *
        FROM filtered
        ORDER BY created_at DESC,id DESC
        LIMIT greatest(1,least(coalesce(p_limit,50),200))
        OFFSET greatest(0,coalesce(p_offset,0))
    )
    SELECT jsonb_build_object(
        'ok',true,
        'cantidad',(SELECT count(*) FROM filtered),
        'total',(SELECT coalesce(sum(total),0) FROM filtered),
        'ventas',coalesce((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'idOperacion',operation_id,
                    'numero',sale_number,
                    'vendedor',seller,
                    'nombreCliente',customer_name,
                    'total',total,
                    'fecha',to_char(
                        created_at AT TIME ZONE 'America/Lima',
                        'DD/MM/YYYY HH24:MI:SS'
                    )
                ) ORDER BY created_at DESC,id DESC
            )
            FROM page
        ),'[]'::jsonb)
    );
$$;

REVOKE ALL ON FUNCTION
pos_v2.find_operation(text) FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.reprint_sale(text) FROM PUBLIC;

REVOKE ALL ON FUNCTION
pos_v2.sale_history(date,date,text,integer,integer)
FROM PUBLIC;
