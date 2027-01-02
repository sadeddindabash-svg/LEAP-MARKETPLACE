-- patch-top-selling: Top selling parts, brands and models on the website and the app, per country (Admin > Settings > Top selling).
-- One row of settings. The lists themselves are worked out from paid orders and visits (modules/topSelling/scores.js), not stored.
CREATE TABLE IF NOT EXISTS top_selling_settings (
  id                 integer PRIMARY KEY DEFAULT 1,
  show_home          boolean NOT NULL DEFAULT true,
  show_brand         boolean NOT NULL DEFAULT true,
  show_car           boolean NOT NULL DEFAULT true,
  show_product       boolean NOT NULL DEFAULT true,
  counts             text NOT NULL DEFAULT 'blend',
  period             text NOT NULL DEFAULT '30',
  min_sales          integer NOT NULL DEFAULT 20,
  show_number_above  integer NOT NULL DEFAULT 50,
  pinned             jsonb NOT NULL DEFAULT '[]'::jsonb,
  hidden             jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at         timestamptz NOT NULL DEFAULT now(),
  updated_by         text
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'top_selling_settings_one_row') THEN
    ALTER TABLE top_selling_settings ADD CONSTRAINT top_selling_settings_one_row CHECK (id = 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'top_selling_settings_counts_check') THEN
    ALTER TABLE top_selling_settings ADD CONSTRAINT top_selling_settings_counts_check CHECK (counts IN ('blend', 'orders'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'top_selling_settings_period_check') THEN
    ALTER TABLE top_selling_settings ADD CONSTRAINT top_selling_settings_period_check CHECK (period IN ('7', '30', 'all'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'top_selling_settings_min_check') THEN
    ALTER TABLE top_selling_settings ADD CONSTRAINT top_selling_settings_min_check CHECK (min_sales BETWEEN 0 AND 100000 AND show_number_above BETWEEN 0 AND 1000000);
  END IF;
END $$;
INSERT INTO top_selling_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
-- the visits of one country and time are read often
CREATE INDEX IF NOT EXISTS visitor_events_top_selling_idx ON visitor_events (created_at, kind) WHERE product_id IS NOT NULL;
