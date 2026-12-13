-- patch-investor-manage: the supplier manages each investor: edit the name (and the email before they sign in), ask LEAP to change shares,
-- pause access (shares kept), stop access (shares freed), remove (a test or a mistake; the record is kept). Safe to run twice.
ALTER TABLE investors DROP CONSTRAINT IF EXISTS investors_status_check;
ALTER TABLE investors ADD CONSTRAINT investors_status_check CHECK (status IN ('invited', 'active', 'paused', 'stopped', 'cancelled', 'removed'));
ALTER TABLE investors ADD COLUMN IF NOT EXISTS paused_at timestamptz;
ALTER TABLE investors ADD COLUMN IF NOT EXISTS removed_at timestamptz;
ALTER TABLE investors ADD COLUMN IF NOT EXISTS shares_request integer;
ALTER TABLE investors ADD COLUMN IF NOT EXISTS shares_request_reason text;
ALTER TABLE investors ADD COLUMN IF NOT EXISTS shares_request_at timestamptz;
ALTER TABLE investors ADD COLUMN IF NOT EXISTS shares_request_by text REFERENCES users (id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'investors_shares_request_check') THEN
    ALTER TABLE investors ADD CONSTRAINT investors_shares_request_check CHECK (shares_request IS NULL OR shares_request > 0);
  END IF;
END $$;
-- a paused investor still holds their place: the same email can't be invited twice
DROP INDEX IF EXISTS investors_one_open_per_email;
CREATE UNIQUE INDEX investors_one_open_per_email ON investors (supplier_id, lower(email)) WHERE status IN ('invited', 'active', 'paused');
CREATE INDEX IF NOT EXISTS investor_events_investor ON investor_events (investor_id, id);
