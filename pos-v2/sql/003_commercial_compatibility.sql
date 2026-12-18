ALTER TABLE pos_v2.products
    ALTER COLUMN normal_price DROP NOT NULL,
    ADD COLUMN wholesale_price numeric(12,2)
        CHECK (wholesale_price >= 0);

ALTER TABLE pos_v2.sale_items
    ALTER COLUMN normal_price DROP NOT NULL;

ALTER TABLE pos_v2.sales
    ADD COLUMN customer_document_type text
        CHECK (customer_document_type IN ('DNI','CE')),
    ADD COLUMN savings_status text NOT NULL DEFAULT 'COMPLETE'
        CHECK (savings_status IN (
            'COMPLETE','PARTIAL','UNAVAILABLE'
        ));

CREATE TABLE pos_v2.settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO pos_v2.settings (key,value)
VALUES ('christmas_event','false'::jsonb);
