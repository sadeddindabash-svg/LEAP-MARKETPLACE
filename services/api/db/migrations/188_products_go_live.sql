-- patch-products-go-live: thousands of products a day (mockup "Mass product listing").
--   products.texts_auto        the English/Arabic names and descriptions were filled in by machine translation ("auto · check")
--   products.auto_checked_at   the automatic checks ran (cleared by the trigger below when the product goes back to review)
--   products.auto_problems     what the checks found (shown in the review list); empty = passed
--   products.went_live_at/_by  when it went on sale from review, and by whom: 'person' or 'rules'
--   products.spot_check_due    went live by the rules and picked for a person to look at afterwards
--   suppliers.distrusted_at    a spot check was rejected: the rules stop approving this supplier's products by themselves
--   suppliers.last_live_news_at  the supplier's daily "went live" news was sent up to here
--   product_live_rules         the admin's rules (one row), off until turned on
--   product_flow_events        every automatic step, shown in the product's history
ALTER TABLE products ADD COLUMN IF NOT EXISTS texts_auto BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS auto_checked_at TIMESTAMPTZ;
ALTER TABLE products ADD COLUMN IF NOT EXISTS auto_problems TEXT[];
ALTER TABLE products ADD COLUMN IF NOT EXISTS went_live_at TIMESTAMPTZ;
ALTER TABLE products ADD COLUMN IF NOT EXISTS went_live_by TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS spot_check_due BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS distrusted_at TIMESTAMPTZ;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS last_live_news_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS products_waiting_check_idx ON products (created_at) WHERE status = 'translating';
CREATE INDEX IF NOT EXISTS products_spot_check_idx ON products (went_live_at) WHERE spot_check_due;

CREATE TABLE IF NOT EXISTS product_live_rules (
  id INTEGER PRIMARY KEY DEFAULT 1,
  enabled BOOLEAN NOT NULL DEFAULT false,
  price_band_pct NUMERIC NOT NULL DEFAULT 50,
  min_approved INTEGER NOT NULL DEFAULT 20,
  max_rejected_pct NUMERIC NOT NULL DEFAULT 5,
  spot_one_in INTEGER NOT NULL DEFAULT 20,
  on_spot_reject TEXT NOT NULL DEFAULT 'distrust',
  tell TEXT NOT NULL DEFAULT 'daily',
  summary_hour INTEGER NOT NULL DEFAULT 10,
  last_summary_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  updated_by TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_live_rules_one_row') THEN
    ALTER TABLE product_live_rules ADD CONSTRAINT product_live_rules_one_row CHECK (id = 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_live_rules_ranges') THEN
    ALTER TABLE product_live_rules ADD CONSTRAINT product_live_rules_ranges CHECK (
      price_band_pct BETWEEN 10 AND 300 AND min_approved BETWEEN 0 AND 500 AND max_rejected_pct BETWEEN 0 AND 50
      AND spot_one_in BETWEEN 1 AND 200 AND summary_hour BETWEEN 0 AND 23
      AND on_spot_reject IN ('distrust', 'hide') AND tell IN ('every', 'daily', 'fail'));
  END IF;
END $$;
INSERT INTO product_live_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS product_flow_events (
  id BIGSERIAL PRIMARY KEY,
  product_id TEXT NOT NULL,
  supplier_id TEXT,
  kind TEXT NOT NULL,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_flow_events_product_idx ON product_flow_events (product_id, created_at);
CREATE INDEX IF NOT EXISTS product_flow_events_supplier_idx ON product_flow_events (supplier_id, kind, created_at);

-- Going back to review clears the automatic check (it runs again); going on sale from review records when and by whom
-- ('rules' when the automatic step set it, else a person).
CREATE OR REPLACE FUNCTION products_flow_status() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'translating' AND OLD.status IS DISTINCT FROM 'translating' THEN
    NEW.auto_checked_at := NULL;
    NEW.auto_problems := NULL;
    NEW.went_live_by := NULL;
  END IF;
  IF NEW.status = 'active' AND OLD.status = 'translating' THEN
    NEW.went_live_at := now();
    IF NEW.went_live_by IS NULL THEN NEW.went_live_by := 'person'; END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS products_flow_status_trg ON products;
CREATE TRIGGER products_flow_status_trg BEFORE UPDATE OF status ON products FOR EACH ROW EXECUTE FUNCTION products_flow_status();
