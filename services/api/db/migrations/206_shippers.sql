-- patch-shippers (confirmed with the person via mockup): Admin > Payouts > 🚚 Shippers.
-- A shipper is registered for ONE country: an inspection hub (it pays the carriers; Leap pays it back what it entered for each parcel) or a
-- local delivery company (its drivers deliver with the courier page; Leap pays per delivered parcel by a weight price list).
-- Statements are made by themselves at the end of each period (daily / weekly Sat-Fri / monthly, Riyadh time); a parcel is never paid twice.
-- Safe to run twice.
CREATE TABLE IF NOT EXISTS shippers (
  id serial PRIMARY KEY,
  kind text NOT NULL,
  name text NOT NULL,
  country text NOT NULL,
  currency text NOT NULL,
  schedule text NOT NULL DEFAULT 'weekly',
  hub_id text REFERENCES hubs(id),
  driver_company text,
  contact_name text,
  email text,
  bank_name text,
  account text,
  weight_bands jsonb NOT NULL DEFAULT '[]'::jsonb,
  extra_per_kg numeric(12,2) NOT NULL DEFAULT 0,
  failed_try_fee numeric(12,2) NOT NULL DEFAULT 0,
  pay_from date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Riyadh')::date,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shippers_kind') THEN ALTER TABLE shippers ADD CONSTRAINT shippers_kind CHECK (kind IN ('hub', 'local')); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shippers_schedule') THEN ALTER TABLE shippers ADD CONSTRAINT shippers_schedule CHECK (schedule IN ('daily', 'weekly', 'monthly')); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shippers_money') THEN ALTER TABLE shippers ADD CONSTRAINT shippers_money CHECK (extra_per_kg >= 0 AND failed_try_fee >= 0); END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS shippers_one_per_hub ON shippers (hub_id) WHERE kind = 'hub';
CREATE UNIQUE INDEX IF NOT EXISTS shippers_one_company_per_country ON shippers (lower(driver_company), country) WHERE kind = 'local';

CREATE TABLE IF NOT EXISTS shipper_statements (
  id serial PRIMARY KEY,
  shipper_id integer NOT NULL REFERENCES shippers(id),
  period_start date NOT NULL,
  period_end date NOT NULL,
  label text,
  currency text NOT NULL,
  total numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open',
  prepared_by text, prepared_by_email text, prepared_at timestamptz,
  approved_by text, approved_by_email text, approved_at timestamptz,
  paid_by text, paid_at timestamptz, reference text, receipt_url text,
  emailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shipper_statements_status') THEN
    ALTER TABLE shipper_statements ADD CONSTRAINT shipper_statements_status CHECK (status IN ('open', 'prepared', 'approved', 'paid')); END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS shipper_statements_one_per_period ON shipper_statements (shipper_id, period_start);

CREATE TABLE IF NOT EXISTS shipper_statement_lines (
  id serial PRIMARY KEY,
  statement_id integer NOT NULL REFERENCES shipper_statements(id) ON DELETE CASCADE,
  kind text NOT NULL,                 -- parcel_cost (hub) | delivery | failed_try (local)
  ref_id integer NOT NULL,            -- hub_parcel_costs.id | hub_shipments.id | delivery_attempts.id
  order_id text,
  happened_at timestamptz,
  detail text,
  weight_kg numeric(10,2),
  weight_corrected boolean NOT NULL DEFAULT false,
  amount numeric(14,2) NOT NULL,
  removed boolean NOT NULL DEFAULT false,
  remove_reason text,
  removed_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- a parcel (or a failed try) is on ONE live line only: never paid twice; a removed line frees it for the next statement
CREATE UNIQUE INDEX IF NOT EXISTS shipper_lines_once ON shipper_statement_lines (kind, ref_id) WHERE NOT removed;
CREATE INDEX IF NOT EXISTS shipper_lines_statement ON shipper_statement_lines (statement_id);
