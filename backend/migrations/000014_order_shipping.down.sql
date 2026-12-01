-- 000014_order_shipping.down.sql
-- Orders already marked SHIPPED are moved back to PROCESSING so the old status set stays valid.
-- Their stock was already deducted when they shipped: complete them by hand, not through the app,
-- or the old COMPLETED transition would deduct it a second time.

UPDATE orders SET status = 'PROCESSING' WHERE status = 'SHIPPED';

DROP INDEX IF EXISTS idx_orders_tracking_number;

ALTER TABLE orders DROP COLUMN IF EXISTS delivered_at;
ALTER TABLE orders DROP COLUMN IF EXISTS shipped_at;
ALTER TABLE orders DROP COLUMN IF EXISTS shipping_notes;
ALTER TABLE orders DROP COLUMN IF EXISTS tracking_url;
ALTER TABLE orders DROP COLUMN IF EXISTS tracking_number;
ALTER TABLE orders DROP COLUMN IF EXISTS courier_name;
