-- patch-part-offers: offer a refused or unanswered part to a supplier who doesn't list it (Orders > Refused > Move > "Offer to a supplier
-- who doesn't list it"; confirmed with the person via mockup). The supplier accepts with their price, stock and days to ship, or declines.
-- Within the price limit the order moves to them and the part is added to their products (live); above it, Leap decides.
CREATE TABLE IF NOT EXISTS supplier_part_offers (
  id SERIAL PRIMARY KEY,
  sub_order_id INTEGER NOT NULL REFERENCES supplier_sub_orders(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  from_supplier_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'open',
  respond_by TIMESTAMPTZ NOT NULL,
  prices JSONB,
  stock INTEGER,
  ship_days INTEGER,
  increase_pct NUMERIC(8,2),
  new_sub_order_id INTEGER,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at TIMESTAMPTZ,
  decided_by TEXT,
  decided_at TIMESTAMPTZ
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_part_offers_status_chk') THEN
    ALTER TABLE supplier_part_offers ADD CONSTRAINT supplier_part_offers_status_chk CHECK (status IN ('open', 'price_check', 'accepted', 'declined', 'expired', 'withdrawn'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS supplier_part_offers_sub_order ON supplier_part_offers (sub_order_id);
CREATE INDEX IF NOT EXISTS supplier_part_offers_open ON supplier_part_offers (supplier_id) WHERE status IN ('open', 'price_check');

-- Orders > Rules > step 4 "If nobody has the part": 'cancel' (as before) or 'ask' (Leap picks a supplier to offer it to, within pick_wait_hours)
ALTER TABLE order_no_answer_rules ADD COLUMN IF NOT EXISTS if_nobody TEXT NOT NULL DEFAULT 'cancel';
ALTER TABLE order_no_answer_rules ADD COLUMN IF NOT EXISTS pick_wait_hours INTEGER NOT NULL DEFAULT 24;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_no_answer_rules_if_nobody_chk') THEN
    ALTER TABLE order_no_answer_rules ADD CONSTRAINT order_no_answer_rules_if_nobody_chk CHECK (if_nobody IN ('cancel', 'ask'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_no_answer_rules_pick_wait_chk') THEN
    ALTER TABLE order_no_answer_rules ADD CONSTRAINT order_no_answer_rules_pick_wait_chk CHECK (pick_wait_hours BETWEEN 1 AND 72);
  END IF;
END $$;
-- the time by which Leap should pick a supplier for this part ("Ask me"); after it, the part is cancelled and refunded
ALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS pick_by TIMESTAMPTZ;
