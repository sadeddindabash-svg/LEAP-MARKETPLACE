-- 157 (patch-race-fixes): every automatic refund is claimed here first, so the same part or return is never refunded twice
-- (two admin clicks, or the admin and the automatic step at the same moment). key: 'sub:<sub-order id>' or 'return:<return case id>'.
CREATE TABLE IF NOT EXISTS refund_claims (
  key         TEXT PRIMARY KEY,
  claimed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  done        BOOLEAN NOT NULL DEFAULT false,
  reference   TEXT
);
-- refunds already sent before this patch count as sent
INSERT INTO refund_claims (key, done, reference)
  SELECT 'sub:' || id, true, refund_reference FROM supplier_sub_orders WHERE refund_issued_at IS NOT NULL
ON CONFLICT (key) DO NOTHING;
INSERT INTO refund_claims (key, done, reference)
  SELECT 'return:' || id, true, refund_reference FROM return_cases WHERE refund_issued_at IS NOT NULL
ON CONFLICT (key) DO NOTHING;
