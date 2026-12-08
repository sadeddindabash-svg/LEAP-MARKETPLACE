-- patch-system-load-safe: indexes on the columns that order, buyer, return and payout pages look up by. Without them each look-up reads the whole
-- table, which gets slower every day as orders grow. Safe to run more than once.
CREATE INDEX IF NOT EXISTS idx_order_line_items_sub_order ON order_line_items (sub_order_id);
CREATE INDEX IF NOT EXISTS idx_order_line_items_product ON order_line_items (product_id);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders (buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_return_cases_order ON return_cases (order_id);
CREATE INDEX IF NOT EXISTS idx_payouts_supplier ON payouts (supplier_id);
