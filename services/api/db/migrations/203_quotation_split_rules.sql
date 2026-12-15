-- patch-quote-split-rules: Orders > Quotations > Rules "How a split quotation works" (confirmed with the person via mockup).
-- One row of settings; per quotation: when each reminder / the expiry notice went out (so each goes out once); a history of what was done.
-- Safe to run twice.
CREATE TABLE IF NOT EXISTS quotation_rules (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  tell_buyer_each_share boolean NOT NULL DEFAULT true,
  remind_on boolean NOT NULL DEFAULT true,
  remind_after_days integer NOT NULL DEFAULT 2,
  remind_before_days integer NOT NULL DEFAULT 1,
  expired_tell_buyer boolean NOT NULL DEFAULT true,
  expired_tell_payer boolean NOT NULL DEFAULT true,
  expired_tell_admin boolean NOT NULL DEFAULT true,
  expired_none_tell_buyer boolean NOT NULL DEFAULT true,
  carry_mode text NOT NULL DEFAULT 'same',
  carry_percent integer NOT NULL DEFAULT 5,
  report_mode text NOT NULL DEFAULT 'daily',
  report_hour integer NOT NULL DEFAULT 9,
  last_report_on date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
INSERT INTO quotation_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_rules_remind_after') THEN
    ALTER TABLE quotation_rules ADD CONSTRAINT quotation_rules_remind_after CHECK (remind_after_days BETWEEN 1 AND 6); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_rules_remind_before') THEN
    ALTER TABLE quotation_rules ADD CONSTRAINT quotation_rules_remind_before CHECK (remind_before_days BETWEEN 0 AND 3); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_rules_carry_mode') THEN
    ALTER TABLE quotation_rules ADD CONSTRAINT quotation_rules_carry_mode CHECK (carry_mode IN ('same', 'pct', 'never')); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_rules_carry_percent') THEN
    ALTER TABLE quotation_rules ADD CONSTRAINT quotation_rules_carry_percent CHECK (carry_percent BETWEEN 1 AND 20); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_rules_report_mode') THEN
    ALTER TABLE quotation_rules ADD CONSTRAINT quotation_rules_report_mode CHECK (report_mode IN ('every', 'daily', 'fail')); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_rules_report_hour') THEN
    ALTER TABLE quotation_rules ADD CONSTRAINT quotation_rules_report_hour CHECK (report_hour BETWEEN 0 AND 23); END IF;
END $$;

ALTER TABLE quotations ADD COLUMN IF NOT EXISTS reminded_first_at timestamptz;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS reminded_last_at timestamptz;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS expiry_handled_at timestamptz;
ALTER TABLE quotation_shares ADD COLUMN IF NOT EXISTS carried_from_share_id integer;      -- kept from the quotation this one renews

CREATE TABLE IF NOT EXISTS quotation_events (
  id bigserial PRIMARY KEY,
  quotation_id text NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  kind text NOT NULL,
  detail text,
  failed boolean NOT NULL DEFAULT false,
  reported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quotation_events_quote ON quotation_events (quotation_id, created_at);
CREATE INDEX IF NOT EXISTS quotation_events_unreported ON quotation_events (created_at) WHERE reported_at IS NULL;

-- Quotations that had already expired before these rules: nothing is sent about them now.
UPDATE quotations SET expiry_handled_at = now() WHERE expiry_handled_at IS NULL AND expires_at <= now();
