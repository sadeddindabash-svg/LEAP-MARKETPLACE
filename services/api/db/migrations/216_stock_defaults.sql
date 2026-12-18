-- patch-stock-defaults: a new product without a stock number gets 100 pieces, and warns at 10 pieces or fewer (was 5).
-- Products already listed keep their own numbers.
ALTER TABLE products ALTER COLUMN stock_quantity SET DEFAULT 100;
ALTER TABLE products ALTER COLUMN low_stock_threshold SET DEFAULT 10;
