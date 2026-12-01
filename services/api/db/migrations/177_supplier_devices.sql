-- patch-supplier-devices: which device suppliers use the portal on (phone, tablet or computer), the "Send me the link" emails and Leap's
-- "use your PC" tips. Safe to run twice.
CREATE TABLE IF NOT EXISTS supplier_device_days (
  supplier_id TEXT NOT NULL,
  user_id     TEXT NOT NULL,
  day         DATE NOT NULL DEFAULT CURRENT_DATE,
  kind        TEXT NOT NULL,
  sessions    INTEGER NOT NULL DEFAULT 1,
  last_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (supplier_id, user_id, day, kind)
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_device_days_kind_check') THEN
    ALTER TABLE supplier_device_days ADD CONSTRAINT supplier_device_days_kind_check CHECK (kind IN ('phone', 'tablet', 'computer'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS supplier_device_days_day_idx ON supplier_device_days (day);

CREATE TABLE IF NOT EXISTS supplier_link_sends (
  id          BIGSERIAL PRIMARY KEY,
  supplier_id TEXT NOT NULL,
  user_id     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_link_sends_user_idx ON supplier_link_sends (user_id, created_at);

CREATE TABLE IF NOT EXISTS supplier_device_tips (
  id          BIGSERIAL PRIMARY KEY,
  supplier_id TEXT NOT NULL,
  sent_by     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_device_tips_supplier_idx ON supplier_device_tips (supplier_id, created_at);
