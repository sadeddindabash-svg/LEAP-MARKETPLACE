-- patch-refusal-requests: when a supplier refuses with "price changed", "can't ship in time" or "other", the part is not cancelled: it waits
-- for Leap's decision (confirm, refuse the request, another supplier, Leap staff, or cancel and refund). And one Refunds list for every refund,
-- sent to the payment provider once a day (refund_marks records what was sent and what failed).
ALTER TABLE supplier_sub_orders
  ADD COLUMN IF NOT EXISTS refusal_request_status text,          -- 'waiting' (Leap decides), 'staff' (with a staff member), 'confirmed', 'declined', 'moved', 'cancelled'
  ADD COLUMN IF NOT EXISTS refusal_request_prices jsonb,         -- [{ productId, was, asked }] in the supplier's own currency (price changed)
  ADD COLUMN IF NOT EXISTS refusal_request_days integer,         -- days the supplier needs to ship (1 to 10)
  ADD COLUMN IF NOT EXISTS refusal_decided_at timestamptz,
  ADD COLUMN IF NOT EXISTS refusal_decided_by text,
  ADD COLUMN IF NOT EXISTS refusal_admin_note text,
  ADD COLUMN IF NOT EXISTS refusal_staff_id text,
  ADD COLUMN IF NOT EXISTS refusal_staff_note text,
  ADD COLUMN IF NOT EXISTS refusal_no_request boolean NOT NULL DEFAULT false;      -- after "refuse the request": a second refusal cannot ask again
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_sub_orders_refusal_request_status_check') THEN
    ALTER TABLE supplier_sub_orders ADD CONSTRAINT supplier_sub_orders_refusal_request_status_check
      CHECK (refusal_request_status IS NULL OR refusal_request_status IN ('waiting', 'staff', 'confirmed', 'declined', 'moved', 'cancelled'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_sub_orders_refusal_request_days_check') THEN
    ALTER TABLE supplier_sub_orders ADD CONSTRAINT supplier_sub_orders_refusal_request_days_check CHECK (refusal_request_days IS NULL OR refusal_request_days BETWEEN 1 AND 10);
  END IF;
END $$;

-- the card payment's codes the bank's refund file asks for (Amazon Payment Services sends them with the payment)
ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS authorization_code text,
  ADD COLUMN IF NOT EXISTS reconciliation_reference text;

-- what was sent to the payment provider, and what came back failed (the refund itself stays on its order part, return or fault case)
CREATE TABLE IF NOT EXISTS refund_marks (
  source text NOT NULL CHECK (source IN ('part', 'return', 'fault')),
  source_id text NOT NULL,
  sent_at timestamptz,
  sent_by text,
  failed_at timestamptz,
  failed_reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, source_id)
);
CREATE TABLE IF NOT EXISTS refund_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  merchant_id text,
  last_reminder_at timestamptz,      -- the 10:00 reminder while refunds wait to be sent
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
INSERT INTO refund_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- every refund now goes through the daily list: no refund is sent to the gateway by itself
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'order_no_answer_rules') THEN
    UPDATE order_no_answer_rules SET refund_mode = 'manual' WHERE id = 1;
  END IF;
END $$;
