-- patch-local-sales: Financial > Pricing > Local sales. When the supplier and the buyer are in the SAME country (a Saudi supplier and a Saudi buyer,
-- a Jordan supplier and a Jordan buyer), the price is worked out in that country's money with these numbers instead of the China fees:
--   supplier's price (typed WITH VAT) + LEAP commission % + local delivery by weight band + card payment fee % (+ VAT on LEAP's part), rounded up.
-- A country with local sales ON: its suppliers' products are shown only to buyers in that country, and every new order part of those suppliers goes
-- "Direct to buyer (photo check)" by itself (no hub). OFF (as installed): nothing changes, they are sold as today.
CREATE TABLE IF NOT EXISTS local_sale_rules (
  iso_code        text PRIMARY KEY,                   -- SA, JO
  country_name    text NOT NULL,                      -- as written in suppliers.country ("Saudi Arabia")
  currency_code   text NOT NULL,                      -- SAR, JOD: every amount below is in it
  enabled         boolean NOT NULL DEFAULT false,
  vat_pct         numeric(5, 2) NOT NULL DEFAULT 0,
  commission_pct  numeric(5, 2) NOT NULL DEFAULT 10,
  pay_fee_pct     numeric(5, 2) NOT NULL DEFAULT 2.5,
  vat_on_leap     boolean NOT NULL DEFAULT true,
  round_step      numeric(6, 2) NOT NULL DEFAULT 1,   -- 0 (none), 0.5 or 1: always up
  bands           jsonb NOT NULL DEFAULT '[]'::jsonb, -- [{ "maxKg": 2, "price": 20 }, ...] in weight order
  per_kg          numeric(10, 2) NOT NULL DEFAULT 0,  -- over the last band: the last price plus this for each extra kg
  free_from       numeric(12, 2) NOT NULL DEFAULT 0,  -- the supplier's price from which delivery is free; 0 = never
  days_min        integer NOT NULL DEFAULT 1,
  days_max        integer NOT NULL DEFAULT 3,
  tell            text NOT NULL DEFAULT 'daily',      -- what the admin is told about new local orders: every | daily | fail
  last_told_id    integer NOT NULL DEFAULT 0,         -- the newest order part already told about (localSales/notify.js)
  last_summary_on date,                               -- the Riyadh day of the last daily summary
  updated_at      timestamptz,
  updated_by      text
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'local_sale_rules_numbers_check') THEN
    ALTER TABLE local_sale_rules ADD CONSTRAINT local_sale_rules_numbers_check CHECK (
      vat_pct BETWEEN 0 AND 30 AND commission_pct BETWEEN 0 AND 50 AND pay_fee_pct BETWEEN 0 AND 10 AND round_step IN (0, 0.5, 1)
      AND per_kg >= 0 AND free_from >= 0 AND days_min BETWEEN 0 AND 30 AND days_max BETWEEN 1 AND 30 AND days_min <= days_max AND tell IN ('every', 'daily', 'fail'));
  END IF;
END $$;
INSERT INTO local_sale_rules (iso_code, country_name, currency_code, vat_pct, commission_pct, pay_fee_pct, round_step, bands, per_kg, free_from, days_min, days_max)
VALUES ('SA', 'Saudi Arabia', 'SAR', 15, 10, 2.5, 1, '[{"maxKg":2,"price":20},{"maxKg":10,"price":35},{"maxKg":30,"price":60}]', 2, 500, 1, 3),
       ('JO', 'Jordan', 'JOD', 16, 10, 2.5, 0.5, '[{"maxKg":2,"price":2.5},{"maxKg":10,"price":4},{"maxKg":30,"price":7}]', 0.25, 50, 1, 2)
ON CONFLICT (iso_code) DO NOTHING;
UPDATE local_sale_rules SET last_told_id = (SELECT coalesce(max(id), 0) FROM supplier_sub_orders) WHERE last_told_id = 0;      -- only parts placed from now on are told about

-- every new order part of a supplier in a country with local sales ON goes "Direct to buyer (photo check)" at once (no hub to choose). Runs before
-- trg_sub_order_respond_by (triggers run in name order), which then starts the supplier's answer time as for any direct part.
CREATE OR REPLACE FUNCTION set_sub_order_local_direct() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'pending' AND NEW.hub_id IS NULL AND NOT coalesce(NEW.direct_ship, false) THEN
    IF EXISTS (SELECT 1 FROM suppliers s JOIN local_sale_rules r ON r.enabled AND lower(trim(r.country_name)) = lower(trim(s.country)) WHERE s.id = NEW.supplier_id) THEN
      NEW.direct_ship := true;
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_sub_order_local_direct ON supplier_sub_orders;
CREATE TRIGGER trg_sub_order_local_direct BEFORE INSERT ON supplier_sub_orders FOR EACH ROW EXECUTE FUNCTION set_sub_order_local_direct();
