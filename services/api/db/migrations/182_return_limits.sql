-- 182 (patch-return-limits): limits so returns can't be abused, and the buyer can cancel a return while Leap has not decided.
--   return_cases: a new status 'cancelled' (by the buyer), when, and "Leap checks first" for a buyer over the limit
--   return_limit_rules: Admin > Returns > Rules (one row)
--   buyer_return_flags: an admin blocked a buyer's returns by hand, or lifted the limit for them
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS needs_check BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS buyer_return_number INT;

ALTER TABLE return_cases DROP CONSTRAINT IF EXISTS return_cases_status_check;
ALTER TABLE return_cases ADD CONSTRAINT return_cases_status_check CHECK (status IN ('awaiting', 'in_progress', 'approved', 'rejected', 'completed', 'cancelled'));

CREATE TABLE IF NOT EXISTS return_limit_rules (
  id              INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ask_again       INT NOT NULL DEFAULT 1,
  cancel_limit    INT NOT NULL DEFAULT 1,
  cancel_days     INT NOT NULL DEFAULT 7,
  count_mode      TEXT NOT NULL DEFAULT 'choice',
  period          TEXT NOT NULL DEFAULT '12m',
  warn_at         INT NOT NULL DEFAULT 5,
  after_mode      TEXT NOT NULL DEFAULT 'check',
  notify_mode     TEXT NOT NULL DEFAULT 'each',
  summary_hour    INT NOT NULL DEFAULT 9,
  last_summary_at TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ,
  updated_by      TEXT
);
INSERT INTO return_limit_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'return_limit_rules_ranges') THEN
    ALTER TABLE return_limit_rules ADD CONSTRAINT return_limit_rules_ranges CHECK (
      ask_again BETWEEN 0 AND 2 AND cancel_limit BETWEEN 0 AND 5 AND cancel_days BETWEEN 1 AND 60 AND warn_at BETWEEN 1 AND 50 AND summary_hour BETWEEN 0 AND 23);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'return_limit_rules_choices') THEN
    ALTER TABLE return_limit_rules ADD CONSTRAINT return_limit_rules_choices CHECK (
      count_mode IN ('choice', 'all') AND period IN ('12m', 'life') AND after_mode IN ('check', 'block') AND notify_mode IN ('each', 'daily', 'failures'));
  END IF;
END $$;

-- buyer_key: 'u:<user id>' for an account, 'g:<email, lower case>' for a guest
CREATE TABLE IF NOT EXISTS buyer_return_flags (
  buyer_key  TEXT PRIMARY KEY,
  mode       TEXT NOT NULL CHECK (mode IN ('blocked', 'lifted')),
  set_by     TEXT,
  set_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
