-- 175: Leap is hiring (patch-supplier-gaps). Models (Vehicle data) Leap marks as "hiring" suppliers for, and suppliers' "I can supply this" leads.
-- The gaps themselves (no supplier / few parts / missing categories) and the demand (garages, searches, quote requests) are worked out live.
CREATE TABLE IF NOT EXISTS supplier_hiring (
  model_id text PRIMARY KEY REFERENCES vehicle_models(id) ON DELETE CASCADE,
  priority text NOT NULL DEFAULT 'normal',            -- urgent | high | normal
  categories text[] NOT NULL DEFAULT '{}',            -- product_categories ids; empty = every category
  note text,
  bonus_enabled boolean NOT NULL DEFAULT false,       -- the first supplier bonus (used by a later patch)
  bonus_days integer NOT NULL DEFAULT 90,
  bonus_commission_off numeric(5,2) NOT NULL DEFAULT 5,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_hiring_priority_check') THEN
    ALTER TABLE supplier_hiring ADD CONSTRAINT supplier_hiring_priority_check CHECK (priority IN ('urgent', 'high', 'normal'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_hiring_bonus_check') THEN
    ALTER TABLE supplier_hiring ADD CONSTRAINT supplier_hiring_bonus_check CHECK (bonus_days BETWEEN 1 AND 365 AND bonus_commission_off BETWEEN 0 AND 50);
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS supplier_supply_leads (
  id bigserial PRIMARY KEY,
  supplier_id text NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  model_id text NOT NULL REFERENCES vehicle_models(id) ON DELETE CASCADE,
  message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz,
  handled_by text,
  handled_note text
);
-- one open lead per supplier and model (sending again updates it)
CREATE UNIQUE INDEX IF NOT EXISTS supplier_supply_leads_open ON supplier_supply_leads (supplier_id, model_id) WHERE handled_at IS NULL;
CREATE INDEX IF NOT EXISTS supplier_supply_leads_recent ON supplier_supply_leads (created_at DESC);
CREATE INDEX IF NOT EXISTS search_log_recent ON search_log (created_at);
