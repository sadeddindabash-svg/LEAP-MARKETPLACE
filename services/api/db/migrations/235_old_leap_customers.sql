-- patch-old-customers: customers brought over from the old LEAP website (Settings > Old LEAP customers). They have no password: the account opens
-- only when its owner proves the email with the emailed link and sets a new password. Their addresses wait to be confirmed ("From old LEAP").
ALTER TABLE users ADD COLUMN IF NOT EXISTS legacy_import_at TIMESTAMPTZ;      -- when it came from the old website
ALTER TABLE users ADD COLUMN IF NOT EXISTS legacy_company TEXT;               -- "Company, Person" on the old site: the company, kept as a note
ALTER TABLE users ADD COLUMN IF NOT EXISTS legacy_check_email BOOLEAN NOT NULL DEFAULT false;      -- the email looks like a typo (…@gmail.con)
ALTER TABLE buyer_addresses ADD COLUMN IF NOT EXISTS from_old_leap BOOLEAN NOT NULL DEFAULT false;  -- shown "From old LEAP · please check" until confirmed or edited
CREATE INDEX IF NOT EXISTS users_legacy_import_idx ON users (legacy_import_at) WHERE legacy_import_at IS NOT NULL;
