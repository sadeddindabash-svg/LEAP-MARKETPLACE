-- patch-supplier-freeze: Leap can FREEZE a supplier (its products leave the store, it gets no new orders; it can still sign in to finish
-- what it already accepted) and unfreeze it again. Products hidden by the freeze are remembered, so unfreezing puts back exactly those.
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS frozen_at TIMESTAMPTZ;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS frozen_reason TEXT;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS frozen_by TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS hidden_by_freeze BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_products_hidden_by_freeze ON products (supplier_id) WHERE hidden_by_freeze;
