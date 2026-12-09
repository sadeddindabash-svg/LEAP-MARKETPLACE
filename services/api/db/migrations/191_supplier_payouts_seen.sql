-- patch-supplier-nav-counts: suppliers.payouts_seen_at: when the supplier last opened Finance. The number beside Finance in the supplier portal is the
-- payouts recorded after it. Existing suppliers start at now(), so payouts made before this change do not light up. Safe to run twice.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'suppliers' AND column_name = 'payouts_seen_at') THEN
    ALTER TABLE suppliers ADD COLUMN payouts_seen_at timestamptz;
    UPDATE suppliers SET payouts_seen_at = now();
  END IF;
END $$;
