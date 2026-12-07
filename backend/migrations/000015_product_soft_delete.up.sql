-- 000015_product_soft_delete.up.sql
-- Lets admins delete products that already appear in orders, stock movements or purchase orders.
-- Those rows keep pointing at the product, so it is marked deleted (hidden everywhere) instead of removed.
-- Order lines keep their own copy of the product name, SKU and price, so past orders are unaffected.
-- Safe to run again: migrations are re-applied on every start.

ALTER TABLE products ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_products_deleted_at ON products (deleted_at);
