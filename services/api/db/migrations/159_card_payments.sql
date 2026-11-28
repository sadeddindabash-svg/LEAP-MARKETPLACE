-- Migration 159 (patch-card-payments): paying by card on Amazon Payment Services' secure page.
-- An order paid by card waits as status 'to_pay' / payment_status 'awaiting' until Amazon confirms the payment; its lines wait in
-- pending_lines and become supplier parts only then (no supplier sees an unpaid order). Not paid in time: 'expired', order cancelled.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status TEXT;              -- NULL = no online payment | awaiting | paid | expired
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_due_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pending_lines JSONB;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method_id TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_status_check') THEN
    ALTER TABLE orders ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IS NULL OR payment_status IN ('awaiting', 'paid', 'expired'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_orders_awaiting_payment ON orders (payment_due_at) WHERE payment_status = 'awaiting';

-- One row per attempt to pay (the buyer can try again with another card): merchant_reference = <order id>-<attempt>, unique at Amazon.
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS merchant_reference TEXT;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS gateway_amount BIGINT;      -- what Amazon was asked for, in the smallest unit
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS fort_id TEXT;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS response_code TEXT;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS response_message TEXT;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS card_mask TEXT;           -- masked by Amazon, e.g. 400555******0001
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS payment_option TEXT;      -- VISA, MASTERCARD, MADA...
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_tx_merchant_reference ON payment_transactions (merchant_reference) WHERE merchant_reference IS NOT NULL;
