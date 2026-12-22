-- patch-moderation-everything: every product a supplier adds goes to admin Moderation (a file row that misses something too, with what it misses),
-- an admin can ask the supplier for what only they have (photos, price…), and a change of price or category/part on a live product waits for an
-- admin. Nothing goes live without an admin.

-- "Ask the supplier": the product goes back to the supplier (status 'draft') with what Leap asked for; when they send it, it comes back marked.
ALTER TABLE products ADD COLUMN IF NOT EXISTS asked_at TIMESTAMPTZ;
ALTER TABLE products ADD COLUMN IF NOT EXISTS asked_for TEXT[];
ALTER TABLE products ADD COLUMN IF NOT EXISTS ask_note TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS supplier_answered_at TIMESTAMPTZ;

-- A supplier's change of price or category/part on a live product: one waiting request per product; buyers keep the current values until an
-- admin approves it.
CREATE TABLE IF NOT EXISTS product_change_requests (
  id BIGSERIAL PRIMARY KEY,
  product_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  old_price NUMERIC, new_price NUMERIC,
  old_category TEXT, new_category TEXT,
  old_part TEXT, new_part TEXT,
  status TEXT NOT NULL DEFAULT 'waiting',
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_change_requests_status_kind') THEN
    ALTER TABLE product_change_requests ADD CONSTRAINT product_change_requests_status_kind CHECK (status IN ('waiting', 'approved', 'rejected'));
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS product_change_requests_one_waiting ON product_change_requests (product_id) WHERE status = 'waiting';
CREATE INDEX IF NOT EXISTS product_change_requests_status ON product_change_requests (status, created_at);

-- The supplier's drafts move into Moderation now (the products Leap rejected stay with the supplier, as before). Leap fills in their texts.
UPDATE products SET status = 'translating', auto_checked_at = NULL
 WHERE status = 'draft' AND deleted_at IS NULL AND asked_at IS NULL;

-- Nothing goes live without an admin: the rule that let a trusted supplier's product go live by itself is switched off (and stays off).
UPDATE product_live_rules SET enabled = false WHERE id = 1;
