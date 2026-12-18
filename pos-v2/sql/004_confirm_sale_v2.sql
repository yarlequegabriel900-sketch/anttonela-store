CREATE OR REPLACE FUNCTION pos_v2.confirm_sale(
    p_operation_id text,
    p_seller text,
    p_items jsonb,
    p_payments jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_sale_id uuid;
    v_number text;
    v_existing pos_v2.sales%ROWTYPE;
    v_request jsonb;
    v_item record;
    v_payment record;
    v_product record;
    v_total numeric := 0;
    v_paid numeric := 0;
    v_cash numeric := 0;
    v_savings numeric := 0;
    v_stock integer;
    v_remaining integer;
    v_missing integer;
    v_discounted integer;
BEGIN
    IF p_operation_id IS NULL
       OR p_operation_id !~ '^[a-zA-Z0-9_-]{16,80}$'
       OR p_seller IS NULL
       OR length(trim(p_seller)) NOT BETWEEN 2 AND 80 THEN
        RAISE EXCEPTION 'Operacion o vendedor invalido';
    END IF;

    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
       OR jsonb_typeof(p_payments) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Formato invalido';
    END IF;

    IF jsonb_array_length(p_items) = 0
       OR jsonb_array_length(p_payments) = 0 THEN
        RAISE EXCEPTION 'Venta incompleta';
    END IF;

    v_request := jsonb_build_object(
        'seller', p_seller,
        'items', p_items,
        'payments', p_payments
    );

    PERFORM pg_advisory_xact_lock(
        hashtextextended(p_operation_id, 0)
    );

    SELECT * INTO v_existing
    FROM pos_v2.sales
    WHERE operation_id = p_operation_id;

    IF FOUND THEN
        IF v_existing.request_data IS DISTINCT FROM v_request THEN
            RAISE EXCEPTION 'ID reutilizado con otra venta';
        END IF;

        RETURN jsonb_build_object(
            'ok', true,
            'duplicate', true,
            'sale_id', v_existing.id,
            'number', v_existing.sale_number,
            'total', v_existing.total,
            'savings', v_existing.savings,
            'change', v_existing.change_amount
        );
    END IF;

    FOR v_item IN
        SELECT *
        FROM jsonb_to_recordset(p_items)
        AS x(code text, quantity integer, price numeric)
        ORDER BY code
    LOOP
        IF v_item.code IS NULL
           OR v_item.quantity IS NULL
           OR v_item.quantity <= 0
           OR v_item.price IS NULL
           OR v_item.price < 0
           OR v_item.price > 999999
           OR v_item.price <> round(v_item.price, 2) THEN
            RAISE EXCEPTION 'Producto o precio invalido';
        END IF;

        SELECT * INTO v_product
        FROM pos_v2.products
        WHERE code = v_item.code AND active = true
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Producto inexistente: %', v_item.code;
        END IF;

        v_total := v_total +
            v_item.quantity * v_item.price;

        v_savings := v_savings +
            v_item.quantity *
            (CASE WHEN v_product.normal_price > 0 THEN v_product.normal_price - v_item.price ELSE 0 END);
    END LOOP;

    v_savings := greatest(0, v_savings);

    FOR v_payment IN
        SELECT *
        FROM jsonb_to_recordset(p_payments)
        AS x(method text, amount numeric)
    LOOP
        IF v_payment.method IS NULL
           OR v_payment.method NOT IN
           ('EFECTIVO','YAPE','PLIN','OTROS')
           OR v_payment.amount IS NULL
           OR v_payment.amount <= 0
           OR v_payment.amount > 9999999999
           OR v_payment.amount <> round(v_payment.amount, 2) THEN
            RAISE EXCEPTION 'Pago invalido';
        END IF;

        v_paid := v_paid + v_payment.amount;

        IF v_payment.method = 'EFECTIVO' THEN
            v_cash := v_cash + v_payment.amount;
        END IF;
    END LOOP;

    IF v_total <= 0 THEN
        RAISE EXCEPTION 'El total debe ser mayor a cero';
    END IF;

    IF v_paid - v_cash > v_total THEN
        RAISE EXCEPTION 'Los pagos digitales superan el total';
    END IF;

    IF v_paid < v_total THEN
        RAISE EXCEPTION 'Pago insuficiente';
    END IF;

    IF v_paid - v_total > v_cash THEN
        RAISE EXCEPTION 'Vuelto superior al efectivo recibido';
    END IF;

    v_sale_id := gen_random_uuid();

    v_number := 'TF-' ||
        to_char(
            clock_timestamp() AT TIME ZONE 'America/Lima',
            'YYYYMMDD-HH24MISS'
        ) || '-' || upper(right(p_operation_id, 6));

    INSERT INTO pos_v2.sales (
        id, operation_id, sale_number, seller,
        total, savings, change_amount, request_data
    )
    VALUES (
        v_sale_id, p_operation_id, v_number,
        p_seller, v_total, v_savings,
        v_paid - v_total, v_request
    );

    FOR v_item IN
        SELECT *
        FROM jsonb_to_recordset(p_items)
        AS x(code text, quantity integer, price numeric)
        ORDER BY code
    LOOP
        SELECT * INTO v_product
        FROM pos_v2.products
        WHERE code = v_item.code;

        SELECT stock INTO v_stock
        FROM pos_v2.inventory
        WHERE code = v_item.code
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Inventario inexistente: %', v_item.code;
        END IF;

        v_remaining := greatest(0, v_stock - v_item.quantity);
        v_missing := greatest(0, v_item.quantity - v_stock);
        v_discounted := v_stock - v_remaining;

        UPDATE pos_v2.inventory
        SET stock = v_remaining,
            updated_at = now()
        WHERE code = v_item.code;

        INSERT INTO pos_v2.sale_items (
            sale_id, code, description,
            quantity, normal_price, applied_price
        )
        VALUES (
            v_sale_id, v_item.code, v_product.name,
            v_item.quantity, v_product.normal_price,
            v_item.price
        );

        IF v_discounted > 0 THEN
            INSERT INTO pos_v2.stock_movements (
                code, sale_id, movement_type,
                quantity, stock_before, stock_after
            )
            VALUES (
                v_item.code, v_sale_id, 'SALE',
                -v_discounted, v_stock, v_remaining
            );
        END IF;

        IF v_missing > 0 THEN
            INSERT INTO pos_v2.pending_stock AS ps (
                sale_id, code, quantity
            )
            VALUES (
                v_sale_id, v_item.code, v_missing
            )
            ON CONFLICT (sale_id, code)
            DO UPDATE SET quantity =
                ps.quantity + EXCLUDED.quantity;
        END IF;
    END LOOP;

    INSERT INTO pos_v2.payments (
        sale_id, method, amount
    )
    SELECT v_sale_id, method, amount
    FROM jsonb_to_recordset(p_payments)
    AS x(method text, amount numeric);

    INSERT INTO pos_v2.sync_queue (
        sale_id, payload
    )
    VALUES (
        v_sale_id,
        jsonb_build_object(
            'sale_id', v_sale_id,
            'number', v_number,
            'operation_id', p_operation_id,
            'total', v_total,
            'request', v_request
        )
    );

    RETURN jsonb_build_object(
        'ok', true,
        'duplicate', false,
        'sale_id', v_sale_id,
        'number', v_number,
        'total', v_total,
        'savings', v_savings,
        'change', v_paid - v_total
    );
END;
$$;

REVOKE ALL ON FUNCTION
pos_v2.confirm_sale(text,text,jsonb,jsonb)
FROM PUBLIC;

