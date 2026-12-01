-- 176: Leap is hiring, part 2 (patch-supplier-gaps-2). The alerts, the weekly email and the first supplier bonus.
-- search_log: how many results a search found, and the car model it named (when one is recognised)
ALTER TABLE search_log ADD COLUMN IF NOT EXISTS result_count integer;
ALTER TABLE search_log ADD COLUMN IF NOT EXISTS model_id text;
CREATE INDEX IF NOT EXISTS search_log_model ON search_log (model_id, created_at) WHERE model_id IS NOT NULL;
-- "a buyer searched for a model of your brands and found nothing": at most one alert per supplier, model and day
CREATE TABLE IF NOT EXISTS supplier_gap_alerts (
  supplier_id text NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  model_id text NOT NULL REFERENCES vehicle_models(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT CURRENT_DATE,
  query text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (supplier_id, model_id, day)
);
-- the weekly email: one per supplier and week, with the models it named (the next one only tells what is new)
CREATE TABLE IF NOT EXISTS supplier_gap_digests (
  supplier_id text NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  week text NOT NULL,
  model_ids text[] NOT NULL DEFAULT '{}',
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (supplier_id, week)
);
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS gap_emails_off boolean NOT NULL DEFAULT false;
-- the first supplier bonus: one winner per model (the first supplier to put a live part on a model Leap gave a bonus to)
CREATE TABLE IF NOT EXISTS supplier_first_bonus (
  model_id text PRIMARY KEY REFERENCES vehicle_models(id) ON DELETE CASCADE,
  supplier_id text NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  product_id text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS supplier_first_bonus_supplier ON supplier_first_bonus (supplier_id, ends_at);
