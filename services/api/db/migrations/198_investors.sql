-- patch-investors: investors for a supplier's warehouse (the plan "Leap warehouse in Saudi Arabia": shares, half of the net profit to the
-- investors every six months). Admin > Suppliers > a supplier > Investors turns it on (OFF for every supplier, as installed). The supplier then
-- invites investors (email); each gets their own sign-in to the supplier portal and sees the warehouse's published numbers, read only.
-- What investors see is published only after a LEAP admin approves it; every change is written to investor_events. No money moves here.
DO $$ BEGIN
  ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
  ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role = ANY (ARRAY['buyer', 'admin', 'support', 'finance', 'supplier', 'hub_staff', 'investor']));
END $$;

CREATE TABLE IF NOT EXISTS supplier_investor_programs (
  supplier_id         text PRIMARY KEY REFERENCES suppliers (id),
  enabled             boolean NOT NULL DEFAULT false,
  project_name        text NOT NULL DEFAULT '',
  total_shares        integer NOT NULL DEFAULT 200,
  share_value         numeric(12, 2) NOT NULL DEFAULT 1000,
  currency_code       text NOT NULL DEFAULT 'SAR',
  min_shares          integer NOT NULL DEFAULT 5,
  max_shares          integer NOT NULL DEFAULT 30,
  investor_profit_pct numeric(5, 2) NOT NULL DEFAULT 50,
  starts_on           date,
  ends_on             date,
  updated_at          timestamptz,
  updated_by          text REFERENCES users (id),
  CONSTRAINT investor_program_numbers_check CHECK (total_shares BETWEEN 1 AND 100000 AND share_value > 0 AND min_shares >= 1 AND max_shares >= min_shares
    AND max_shares <= total_shares AND investor_profit_pct BETWEEN 0 AND 100 AND (starts_on IS NULL OR ends_on IS NULL OR ends_on > starts_on))
);

CREATE TABLE IF NOT EXISTS investors (
  id                serial PRIMARY KEY,
  supplier_id       text NOT NULL REFERENCES suppliers (id),
  name              text NOT NULL,
  email             text NOT NULL,
  shares            integer NOT NULL CHECK (shares > 0),
  status            text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'stopped', 'cancelled')),
  user_id           text UNIQUE REFERENCES users (id),
  invite_token_hash text,
  invite_expires_at timestamptz,
  invited_at        timestamptz NOT NULL DEFAULT now(),
  invited_by        text REFERENCES users (id),
  accepted_at       timestamptz,
  stopped_at        timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS investors_one_open_per_email ON investors (supplier_id, lower(email)) WHERE status IN ('invited', 'active');
CREATE INDEX IF NOT EXISTS investors_supplier ON investors (supplier_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS investor_id integer REFERENCES investors (id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'investor_role_has_investor_id') THEN
    ALTER TABLE users ADD CONSTRAINT investor_role_has_investor_id CHECK (role <> 'investor' OR investor_id IS NOT NULL);
  END IF;
END $$;

-- what investors see: a monthly report, a stock count, purchases, a half-year close. Drafts are the supplier's; an admin publishes.
CREATE TABLE IF NOT EXISTS investor_publications (
  id           serial PRIMARY KEY,
  supplier_id  text NOT NULL REFERENCES suppliers (id),
  kind         text NOT NULL CHECK (kind IN ('monthly', 'stock', 'purchases', 'half_year')),
  period_label text NOT NULL,
  period_end   date NOT NULL,
  data         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'published', 'rejected')),
  paid_on      date,                                  -- half-year close: the day the distribution was paid
  created_by   text REFERENCES users (id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz,
  submitted_at timestamptz,
  decided_by   text REFERENCES users (id),
  decided_at   timestamptz,
  admin_note   text
);
CREATE INDEX IF NOT EXISTS investor_publications_supplier ON investor_publications (supplier_id, status, kind);

CREATE TABLE IF NOT EXISTS investor_events (
  id             serial PRIMARY KEY,
  supplier_id    text NOT NULL REFERENCES suppliers (id),
  investor_id    integer REFERENCES investors (id),
  publication_id integer REFERENCES investor_publications (id),
  actor_id       text REFERENCES users (id),
  kind           text NOT NULL,
  detail         text NOT NULL DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS investor_events_supplier ON investor_events (supplier_id, created_at DESC);
