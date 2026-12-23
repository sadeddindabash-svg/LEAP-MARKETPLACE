-- patch-simple-shipping: shipping rules by the FEE weight only (the greater of the real weight and L x W x H / divisor), to a group and/or
-- chosen countries; and shipping added after the fees: a % fee counts the shipping only when its "also on shipping" is on (the payment
-- gateway fee: on; the others: off, the admin can switch them on in Financial > Pricing).

-- 1. a % fee: also on the shipping?
ALTER TABLE pricing_fee_components ADD COLUMN IF NOT EXISTS on_shipping BOOLEAN NOT NULL DEFAULT false;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pricing_fee_components WHERE on_shipping) THEN
    UPDATE pricing_fee_components SET on_shipping = true WHERE type = 'percentage' AND name ILIKE '%gateway%';
  END IF;
END $$;

-- 2. a rule goes to a country group and/or chosen countries
ALTER TABLE delivery_rules ADD COLUMN IF NOT EXISTS destination_isos TEXT[] NOT NULL DEFAULT '{}';

-- 3. no size (cm) limits any more: the fee weight decides
UPDATE delivery_rules SET min_volume_cm3 = NULL, max_volume_cm3 = NULL WHERE min_volume_cm3 IS NOT NULL OR max_volume_cm3 IS NOT NULL;

-- 4. a rule with no limits and no price catches every product before the rules under it (they were never used). It is "when no rule fits":
--    its days become the general days, and it is removed (only while "no rule fits" shows days, so nothing else changes).
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT dr.id, dr.delivery_days FROM delivery_rules dr
           WHERE dr.min_weight_kg IS NULL AND dr.max_weight_kg IS NULL AND dr.warehouse_country IS NULL AND dr.destination_group_id IS NULL
             AND cardinality(dr.destination_isos) = 0 AND dr.price_cny_per_kg IS NULL
             AND NOT EXISTS (SELECT 1 FROM delivery_rule_country_prices cp WHERE cp.rule_id = dr.id)
           ORDER BY dr.sort_order LIMIT 1
  LOOP
    IF EXISTS (SELECT 1 FROM delivery_settings WHERE id = 1 AND no_rule_action = 'days') THEN
      UPDATE delivery_settings SET fallback_days = r.delivery_days WHERE id = 1;
      DELETE FROM delivery_rules WHERE id = r.id;
    END IF;
  END LOOP;
END $$;
