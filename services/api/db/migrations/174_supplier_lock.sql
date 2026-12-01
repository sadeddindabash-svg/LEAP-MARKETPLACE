-- 174: the supplier lock (patch-supplier-lock). Once Leap has approved a supplier, a change to its identity documents (license, code, legal
-- representative, premises type, address, location, photos, license dates) or to its payout account is a REQUEST that waits for an admin.
-- Nothing is replaced until it is approved, and every request is kept (requested and previous values): the history of the documents and accounts.
CREATE TABLE IF NOT EXISTS supplier_change_requests (
  id bigserial PRIMARY KEY,
  supplier_id text NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  kind text NOT NULL,                       -- verification | bank
  status text NOT NULL DEFAULT 'pending',   -- pending | approved | rejected | cancelled
  requested jsonb NOT NULL,
  previous jsonb,
  changed text[] NOT NULL DEFAULT '{}',
  requested_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by text,
  decided_by_email text,
  reason text
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_change_requests_kind_check') THEN
    ALTER TABLE supplier_change_requests ADD CONSTRAINT supplier_change_requests_kind_check CHECK (kind IN ('verification', 'bank'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_change_requests_status_check') THEN
    ALTER TABLE supplier_change_requests ADD CONSTRAINT supplier_change_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'));
  END IF;
END $$;
-- one waiting request of each kind per supplier (a new save updates it)
CREATE UNIQUE INDEX IF NOT EXISTS supplier_change_requests_one_pending ON supplier_change_requests (supplier_id, kind) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS supplier_change_requests_supplier ON supplier_change_requests (supplier_id, created_at DESC);
