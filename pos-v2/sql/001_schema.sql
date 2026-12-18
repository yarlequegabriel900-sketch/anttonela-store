BEGIN;

CREATE SCHEMA pos_v2;

CREATE TABLE pos_v2.products (
    code text PRIMARY KEY,
    name text NOT NULL,
    normal_price numeric(12,2) NOT NULL CHECK (normal_price >= 0),
    active boolean NOT NULL DEFAULT true
);

CREATE TABLE pos_v2.inventory (
    code text PRIMARY KEY REFERENCES pos_v2.products(code),
    stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pos_v2.sales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_id text NOT NULL UNIQUE,
    sale_number text NOT NULL UNIQUE,
    seller text NOT NULL,
    customer_name text,
    customer_document text,
    total numeric(12,2) NOT NULL CHECK (total >= 0),
    savings numeric(12,2) NOT NULL DEFAULT 0,
    change_amount numeric(12,2) NOT NULL DEFAULT 0,
    request_data jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pos_v2.sale_items (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id uuid NOT NULL REFERENCES pos_v2.sales(id),
    code text NOT NULL REFERENCES pos_v2.products(code),
    description text NOT NULL,
    quantity integer NOT NULL CHECK (quantity > 0),
    normal_price numeric(12,2) NOT NULL CHECK (normal_price >= 0),
    applied_price numeric(12,2) NOT NULL CHECK (applied_price >= 0),
    subtotal numeric(12,2) GENERATED ALWAYS AS
        (quantity * applied_price) STORED
);

CREATE TABLE pos_v2.payments (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id uuid NOT NULL REFERENCES pos_v2.sales(id),
    method text NOT NULL CHECK (
        method IN ('EFECTIVO','YAPE','PLIN','OTROS')
    ),
    amount numeric(12,2) NOT NULL CHECK (amount > 0)
);

CREATE TABLE pos_v2.pending_stock (
    sale_id uuid NOT NULL REFERENCES pos_v2.sales(id),
    code text NOT NULL REFERENCES pos_v2.products(code),
    quantity integer NOT NULL CHECK (quantity > 0),
    resolved boolean NOT NULL DEFAULT false,
    PRIMARY KEY (sale_id, code)
);

CREATE TABLE pos_v2.stock_movements (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL REFERENCES pos_v2.products(code),
    sale_id uuid REFERENCES pos_v2.sales(id),
    movement_type text NOT NULL,
    quantity integer NOT NULL CHECK (quantity <> 0),
    stock_before integer NOT NULL CHECK (stock_before >= 0),
    stock_after integer NOT NULL CHECK (stock_after >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pos_v2.sync_queue (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id uuid NOT NULL UNIQUE REFERENCES pos_v2.sales(id),
    payload jsonb NOT NULL,
    status text NOT NULL DEFAULT 'PENDING',
    attempts integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pos_sales_date_idx
ON pos_v2.sales(created_at DESC);

CREATE INDEX pos_items_sale_idx
ON pos_v2.sale_items(sale_id);

CREATE INDEX pos_payments_sale_idx
ON pos_v2.payments(sale_id);

CREATE INDEX pos_sync_status_idx
ON pos_v2.sync_queue(status, id);

COMMIT;
