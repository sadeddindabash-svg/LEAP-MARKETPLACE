-- patch-two-step-help: two-step sign-in that works in China (mockup "Two-step sign-in for China").
--   two_factor_backup_codes   8 one-time codes given when two-step sign-in is turned on (only a hash is kept), used instead of the app code
--   two_factor_help_requests  "Lost my phone": a request (after the right password) for a Leap admin to reset two-step sign-in
CREATE TABLE IF NOT EXISTS two_factor_backup_codes (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS two_factor_backup_codes_user_idx ON two_factor_backup_codes (user_id) WHERE used_at IS NULL;

CREATE TABLE IF NOT EXISTS two_factor_help_requests (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  contact TEXT,
  ip TEXT,
  user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'waiting',
  handled_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  handled_at TIMESTAMPTZ,
  handled_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'two_factor_help_requests_reason_check') THEN
    ALTER TABLE two_factor_help_requests ADD CONSTRAINT two_factor_help_requests_reason_check CHECK (reason IN ('lost', 'new_phone', 'app_deleted'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'two_factor_help_requests_status_check') THEN
    ALTER TABLE two_factor_help_requests ADD CONSTRAINT two_factor_help_requests_status_check CHECK (status IN ('waiting', 'reset', 'refused'));
  END IF;
END $$;
-- one waiting request per person (asking again updates it)
CREATE UNIQUE INDEX IF NOT EXISTS two_factor_help_one_waiting ON two_factor_help_requests (user_id) WHERE status = 'waiting';
