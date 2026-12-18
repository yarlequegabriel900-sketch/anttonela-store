CREATE OR REPLACE FUNCTION pos_v2.sale_response(
    p_sale_id uuid,
    p_duplicate boolean
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
    SELECT jsonb_build_object(
        'ok', true,
        'duplicada', p_duplicate,
        'sale_id', s.id,
        'numero', s.sale_number,
        'vendedor', s.seller,
        'nombreCliente', coalesce(s.customer_name,''),
        'dniCliente', CASE
            WHEN s.customer_document_type = 'DNI'
            THEN s.customer_document ELSE '' END,
        'ceCliente', CASE
            WHEN s.customer_document_type = 'CE'
            THEN s.customer_document ELSE '' END,
        'fecha', to_char(
            s.created_at AT TIME ZONE 'America/Lima',
            'DD/MM/YYYY HH24:MI:SS'
        ),
        'total', s.total,
        'recibido', s.total + s.change_amount,
        'vuelto', s.change_amount,
        'ahorro', s.savings,
        'estadoAhorro', s.savings_status,
        'pagos', (
            SELECT jsonb_build_object(
                'efectivo', coalesce(sum(amount) FILTER (
                    WHERE method = 'EFECTIVO'),0),
                'yape', coalesce(sum(amount) FILTER (
                    WHERE method = 'YAPE'),0),
                'plin', coalesce(sum(amount) FILTER (
                    WHERE method = 'PLIN'),0),
                'otros', coalesce(sum(amount) FILTER (
                    WHERE method = 'OTROS'),0)
            )
            FROM pos_v2.payments
            WHERE sale_id = s.id
        ),
        'productos', (
            SELECT coalesce(jsonb_agg(
                jsonb_build_object(
                    'codigo', i.code,
                    'descripcion', i.description,
                    'cantidad', i.quantity,
                    'precioOriginal', i.normal_price,
                    'precioAplicado', i.applied_price,
                    'subtotal', i.subtotal
                ) ORDER BY i.id
            ), '[]'::jsonb)
            FROM pos_v2.sale_items i
            WHERE i.sale_id = s.id
        ),
        'impresion', 'PENDIENTE'
    )
    FROM pos_v2.sales s
    WHERE s.id = p_sale_id;
$$;

REVOKE ALL ON FUNCTION
pos_v2.sale_response(uuid,boolean)
FROM PUBLIC;
