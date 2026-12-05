-- patch-hub-checkout-fixes: buyers are no longer told that Leap holds their prices (hold started, hold ended, "your hold saved $x").
-- The holds themselves work as before; an admin can still switch these messages back on in Pricing > Discount rules > Rules.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'discount_hold_rules') THEN
    UPDATE discount_hold_rules SET tell_hold_start = false, tell_hold_end = false, tell_order_saving = false WHERE id = 1;
  END IF;
END $$;
