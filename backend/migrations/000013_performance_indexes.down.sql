-- 000013_performance_indexes.down.sql
-- Drops only the indexes introduced by 000013.
-- idx_products_active_created and idx_orders_status_created are also created by
-- 000011_performance_indexes_v2 and are left in place for that migration to own.

DROP INDEX IF EXISTS idx_products_cat_active_created;
DROP INDEX IF EXISTS idx_orders_customer_created;
DROP INDEX IF EXISTS idx_stock_movements_prod_created;
DROP INDEX IF EXISTS idx_customers_active_spent;
DROP INDEX IF EXISTS idx_cart_items_product_id;
