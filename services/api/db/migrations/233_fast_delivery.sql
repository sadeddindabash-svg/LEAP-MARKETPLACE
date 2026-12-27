-- patch-fast-delivery: faster delivery for heavy parts (design C, confirmed with the person via mockup) and the shipping method the hub uses.
-- A Delivery Rule gets a shipping method name (English and Chinese) the inspection hub sees on every part and package.
ALTER TABLE delivery_rules ADD COLUMN IF NOT EXISTS method_name TEXT;
ALTER TABLE delivery_rules ADD COLUMN IF NOT EXISTS method_name_zh TEXT;

-- Delivery Rules > How it works > Faster delivery for heavy parts: parts whose shipping weight is from_kg to to_kg can choose the rule that
-- fits as_kg (the 10-20 kg rule: its price per kg x the part's weight, and its days). The buyer pays only the shipping difference.
CREATE TABLE IF NOT EXISTS delivery_fast_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  enabled BOOLEAN NOT NULL DEFAULT false,
  from_kg NUMERIC(8,2) NOT NULL DEFAULT 20,
  to_kg NUMERIC(8,2) NOT NULL DEFAULT 30,
  as_kg NUMERIC(8,2) NOT NULL DEFAULT 15,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'delivery_fast_settings_one_row') THEN
    ALTER TABLE delivery_fast_settings ADD CONSTRAINT delivery_fast_settings_one_row CHECK (id = 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'delivery_fast_settings_range') THEN
    ALTER TABLE delivery_fast_settings ADD CONSTRAINT delivery_fast_settings_range CHECK (from_kg > 0 AND to_kg > from_kg AND to_kg <= 1000 AND as_kg > 0 AND as_kg < from_kg);
  END IF;
END $$;
INSERT INTO delivery_fast_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- the buyer's choice in the basket
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS fast_delivery BOOLEAN NOT NULL DEFAULT false;

-- each ordered part remembers how it is shipped: the rule and its method at the time of the order (later rule changes never change it),
-- and whether the buyer paid for faster delivery (fast_extra_usd is inside unit_price)
ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS fast_delivery BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS fast_extra_usd NUMERIC(12,2);
ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS delivery_rule_id TEXT;
ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS ship_method TEXT;
ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS ship_method_zh TEXT;
