-- 000014_order_shipping.up.sql
-- Shipping records on orders: courier, tracking and dispatch/delivery dates.
-- Adds the SHIPPED status between PROCESSING and COMPLETED (status is a free-text column; no constraint to change).

ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_name    VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_url    TEXT         NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_notes  TEXT         NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipped_at      TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at    TIMESTAMPTZ;

-- Look up an order by courier tracking number (support queries)
CREATE INDEX IF NOT EXISTS idx_orders_tracking_number ON orders (tracking_number) WHERE tracking_number <> '';
