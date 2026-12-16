-- patch-supplier-delete-products: the admin decides, per supplier, whether it may delete its own products (Bulk edit > Delete).
-- Off for every supplier until an admin turns it on. Each delete a supplier makes is kept (the admin's Activity tab shows it).
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS can_delete_products BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS supplier_product_deletions (
  id            BIGSERIAL PRIMARY KEY,
  supplier_id   TEXT NOT NULL,
  user_id       TEXT,
  deleted_count INT NOT NULL DEFAULT 0,
  kept_count    INT NOT NULL DEFAULT 0,
  names         JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_product_deletions_supplier_idx ON supplier_product_deletions (supplier_id, created_at DESC);
