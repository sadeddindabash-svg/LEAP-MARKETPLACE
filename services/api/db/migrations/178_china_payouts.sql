-- patch-china-payouts (migration 178): paying suppliers in China from Leap's Chinese account, by bank transfer or Alipay. Safe to run twice.
-- The payout account gets the Chinese bank details (account type, branch, bank code) and the supplier's Alipay (account, real name, payment code).
ALTER TABLE supplier_payout_methods ADD COLUMN IF NOT EXISTS account_type   TEXT;
ALTER TABLE supplier_payout_methods ADD COLUMN IF NOT EXISTS branch_name    TEXT;
ALTER TABLE supplier_payout_methods ADD COLUMN IF NOT EXISTS bank_code      TEXT;
ALTER TABLE supplier_payout_methods ADD COLUMN IF NOT EXISTS alipay_account TEXT;
ALTER TABLE supplier_payout_methods ADD COLUMN IF NOT EXISTS alipay_name    TEXT;
ALTER TABLE supplier_payout_methods ADD COLUMN IF NOT EXISTS alipay_qr_url  TEXT;

-- A batch: one admin prepares it, ANOTHER admin approves it, then each line is paid (bank file or Alipay) and marked paid with its reference.
CREATE TABLE IF NOT EXISTS payout_batches (
  id                 SERIAL PRIMARY KEY,
  status             TEXT NOT NULL DEFAULT 'prepared',
  currency_code      TEXT NOT NULL DEFAULT 'CNY',
  note               TEXT,
  prepared_by        TEXT,
  prepared_by_email  TEXT,
  approved_by        TEXT,
  approved_by_email  TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at        TIMESTAMPTZ,
  closed_at          TIMESTAMPTZ
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payout_batches_status_check') THEN
    ALTER TABLE payout_batches ADD CONSTRAINT payout_batches_status_check CHECK (status IN ('prepared', 'approved', 'done', 'cancelled'));
  END IF;
END $$;

-- One line per supplier: what was owed when the batch was prepared (these exact orders are recorded when it is marked paid), how it is paid,
-- and where to (a copy of the account at that moment), then the bank or Alipay reference and the receipt.
CREATE TABLE IF NOT EXISTS payout_batch_items (
  id              SERIAL PRIMARY KEY,
  batch_id        INTEGER NOT NULL REFERENCES payout_batches(id) ON DELETE CASCADE,
  supplier_id     TEXT NOT NULL REFERENCES suppliers(id),
  method          TEXT NOT NULL,
  amount          NUMERIC NOT NULL CHECK (amount > 0),
  sub_order_ids   INTEGER[] NOT NULL DEFAULT '{}',
  adjustment_ids  INTEGER[] NOT NULL DEFAULT '{}',
  recover         JSONB NOT NULL DEFAULT '[]',
  account         JSONB NOT NULL,
  status          TEXT NOT NULL DEFAULT 'waiting',
  reference       TEXT,
  receipt_url     TEXT,
  payout_id       INTEGER REFERENCES payouts(id),
  paid_at         TIMESTAMPTZ,
  paid_by         TEXT,
  paid_by_email   TEXT,
  skipped_reason  TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payout_batch_items_method_check') THEN
    ALTER TABLE payout_batch_items ADD CONSTRAINT payout_batch_items_method_check CHECK (method IN ('bank', 'alipay'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payout_batch_items_status_check') THEN
    ALTER TABLE payout_batch_items ADD CONSTRAINT payout_batch_items_status_check CHECK (status IN ('waiting', 'paid', 'skipped'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS payout_batch_items_batch_idx ON payout_batch_items (batch_id);
CREATE INDEX IF NOT EXISTS payout_batch_items_supplier_idx ON payout_batch_items (supplier_id, status);
CREATE INDEX IF NOT EXISTS payout_batch_items_payout_idx ON payout_batch_items (payout_id);
