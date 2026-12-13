-- patch-gulf-route: Financial > Pricing > Saudi → Gulf. A Saudi supplier's products can also be sold to buyers in Kuwait, the UAE, Bahrain, Qatar
-- and Oman. The supplier ships from Saudi Arabia by courier after LEAP's photo check ("Direct to buyer (photo check)", as for Local sales), and
-- the buyer pays one price with everything in it, worked out in SAR and shown in the buyer's money:
--   supplier's price (Saudi VAT taken off for export, or kept) + LEAP commission % + Gulf shipping (first kg + each extra kg, by the parcel's
--   weight) + customs duty % + the VAT of the buyer's country % + the courier's clearing fee + card payment fee %, rounded UP in the buyer's money.
-- It needs Local sales in Saudi Arabia ON (the Local sales tab). Every country is OFF as installed: nothing changes until one is turned on.
CREATE TABLE IF NOT EXISTS export_route_settings (
  from_iso        text PRIMARY KEY REFERENCES local_sale_rules (iso_code),
  export_vat_off  boolean NOT NULL DEFAULT true,      -- take the supplier country's VAT off the supplier's price (export at 0%)
  commission_pct  numeric(5, 2) NOT NULL DEFAULT 10,
  pay_fee_pct     numeric(5, 2) NOT NULL DEFAULT 2.5,
  round_step      numeric(6, 2) NOT NULL DEFAULT 0.5, -- 0 (none), 0.5 or 1, in the buyer's money, always up
  tell            text NOT NULL DEFAULT 'daily',      -- what the admin is told about new export orders: every | daily | fail
  last_told_id    integer NOT NULL DEFAULT 0,         -- the newest order part already told about (localSales/notify.js)
  last_summary_on date,
  updated_at      timestamptz,
  updated_by      text
);
CREATE TABLE IF NOT EXISTS export_route_countries (
  from_iso      text NOT NULL REFERENCES export_route_settings (from_iso),
  to_iso        text NOT NULL,                        -- KW, AE, BH, QA, OM
  country_name  text NOT NULL,                        -- as written in order addresses ("Kuwait")
  currency_code text NOT NULL,                        -- the buyer's money: the price is rounded in it (fx_rates USD_<code> must be set)
  enabled       boolean NOT NULL DEFAULT false,
  first_kg      numeric(10, 2) NOT NULL DEFAULT 0,    -- every amount here is in the supplier country's money (SAR)
  extra_kg      numeric(10, 2) NOT NULL DEFAULT 0,
  free_from     numeric(12, 2) NOT NULL DEFAULT 0,    -- the supplier's price (without VAT) from which shipping is free; 0 = never
  days_min      integer NOT NULL DEFAULT 3,
  days_max      integer NOT NULL DEFAULT 6,
  vat_pct       numeric(5, 2) NOT NULL DEFAULT 0,     -- the VAT of the buyer's country
  duty_pct      numeric(5, 2) NOT NULL DEFAULT 0,     -- customs duty, % of the supplier's price
  clear_fee     numeric(10, 2) NOT NULL DEFAULT 0,    -- the courier's customs clearing fee, per parcel
  sort          integer NOT NULL DEFAULT 0,
  PRIMARY KEY (from_iso, to_iso)
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'export_route_settings_numbers_check') THEN
    ALTER TABLE export_route_settings ADD CONSTRAINT export_route_settings_numbers_check CHECK (
      commission_pct BETWEEN 0 AND 50 AND pay_fee_pct BETWEEN 0 AND 10 AND round_step IN (0, 0.5, 1) AND tell IN ('every', 'daily', 'fail'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'export_route_countries_numbers_check') THEN
    ALTER TABLE export_route_countries ADD CONSTRAINT export_route_countries_numbers_check CHECK (
      first_kg >= 0 AND extra_kg >= 0 AND free_from >= 0 AND days_min BETWEEN 1 AND 30 AND days_max BETWEEN 1 AND 30 AND days_min <= days_max
      AND vat_pct BETWEEN 0 AND 30 AND duty_pct BETWEEN 0 AND 30 AND clear_fee >= 0);
  END IF;
END $$;
INSERT INTO export_route_settings (from_iso) SELECT 'SA' WHERE EXISTS (SELECT 1 FROM local_sale_rules WHERE iso_code = 'SA') ON CONFLICT (from_iso) DO NOTHING;
-- sample numbers, all OFF: check the courier's rates, each country's VAT and customs with your adviser before turning one on
INSERT INTO export_route_countries (from_iso, to_iso, country_name, currency_code, first_kg, extra_kg, days_min, days_max, vat_pct, duty_pct, clear_fee, sort)
SELECT 'SA', v.iso, v.name, v.cur, v.first, v.extra, v.dmin, v.dmax, v.vat, 0, 10, v.sort
FROM (VALUES ('KW', 'Kuwait', 'KWD', 35, 12, 3, 5, 0, 1), ('AE', 'United Arab Emirates', 'AED', 40, 14, 3, 6, 5, 2), ('BH', 'Bahrain', 'BHD', 35, 12, 2, 4, 10, 3),
             ('QA', 'Qatar', 'QAR', 40, 14, 3, 6, 0, 4), ('OM', 'Oman', 'OMR', 45, 15, 4, 7, 5, 5))
  AS v (iso, name, cur, first, extra, dmin, dmax, vat, sort)
WHERE EXISTS (SELECT 1 FROM export_route_settings WHERE from_iso = 'SA')
ON CONFLICT (from_iso, to_iso) DO NOTHING;
UPDATE export_route_settings SET last_told_id = (SELECT coalesce(max(id), 0) FROM supplier_sub_orders) WHERE last_told_id = 0;      -- only parts placed from now on are told about
