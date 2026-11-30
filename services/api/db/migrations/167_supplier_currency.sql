-- Migration 167: each supplier has its own currency (CNY, SAR or TRY): they type prices in it, see their amounts in it and are paid in it.
--  * suppliers.currency_code: set from the country when a supplier is created (Saudi Arabia: SAR, Turkey: TRY, else CNY); the admin can change it.
--    Existing suppliers keep CNY (their prices were typed in RMB).
--  * suppliers.portal_language: the language the supplier uses the portal in (Leap's messages are translated into it).
--  * order_line_items.supplier_currency / supplier_fx_usd: the currency of the supplier price on the line (supplier_unit_price_cny keeps the
--    supplier's own amount, in THAT currency) and its US-dollar rate on the day of the order. Filled automatically on every insert.
--  * payouts and payout adjustments are recorded in the supplier's currency (a 'CNY' given by older code becomes the supplier's own).
--  * fx_rates SAR_USD (the riyal's fixed rate, 3.75 per dollar) and platform setting fx_margin_percent (safety margin, 1.5).
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'CNY';
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS portal_language TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'suppliers_currency_code_check') THEN
    ALTER TABLE suppliers ADD CONSTRAINT suppliers_currency_code_check CHECK (currency_code IN ('CNY', 'SAR', 'TRY'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'suppliers_portal_language_check') THEN
    ALTER TABLE suppliers ADD CONSTRAINT suppliers_portal_language_check CHECK (portal_language IS NULL OR portal_language IN ('zh', 'en', 'tr', 'ar'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION supplier_currency_from_country() RETURNS trigger AS $$
BEGIN
  IF NEW.currency_code = 'CNY' THEN
    NEW.currency_code := CASE lower(trim(COALESCE(NEW.country, '')))
      WHEN 'saudi arabia' THEN 'SAR' WHEN 'turkey' THEN 'TRY' WHEN 'türkiye' THEN 'TRY' WHEN 'turkiye' THEN 'TRY' ELSE 'CNY' END;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS suppliers_currency_from_country ON suppliers;
CREATE TRIGGER suppliers_currency_from_country BEFORE INSERT ON suppliers FOR EACH ROW EXECUTE FUNCTION supplier_currency_from_country();

ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS supplier_currency TEXT;
ALTER TABLE order_line_items ADD COLUMN IF NOT EXISTS supplier_fx_usd NUMERIC(18, 8);
CREATE OR REPLACE FUNCTION order_line_supplier_currency() RETURNS trigger AS $$
BEGIN
  IF NEW.supplier_currency IS NULL THEN
    NEW.supplier_currency := (SELECT CASE WHEN p.currency_code IN ('CNY', 'SAR', 'TRY') THEN p.currency_code END FROM products p WHERE p.id = NEW.product_id);
  END IF;
  IF NEW.supplier_fx_usd IS NULL AND NEW.supplier_currency IS NOT NULL THEN
    NEW.supplier_fx_usd := (SELECT rate FROM fx_rates WHERE currency_pair = NEW.supplier_currency || '_USD');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS order_line_supplier_currency ON order_line_items;
CREATE TRIGGER order_line_supplier_currency BEFORE INSERT ON order_line_items FOR EACH ROW EXECUTE FUNCTION order_line_supplier_currency();

CREATE OR REPLACE FUNCTION money_in_supplier_currency() RETURNS trigger AS $$
BEGIN
  IF NEW.currency_code = 'CNY' THEN
    NEW.currency_code := COALESCE((SELECT currency_code FROM suppliers WHERE id = NEW.supplier_id), 'CNY');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS payouts_supplier_currency ON payouts;
CREATE TRIGGER payouts_supplier_currency BEFORE INSERT ON payouts FOR EACH ROW EXECUTE FUNCTION money_in_supplier_currency();
DROP TRIGGER IF EXISTS payout_adjustments_supplier_currency ON payout_adjustments;
CREATE TRIGGER payout_adjustments_supplier_currency BEFORE INSERT ON payout_adjustments FOR EACH ROW EXECUTE FUNCTION money_in_supplier_currency();

INSERT INTO fx_rates (currency_pair, rate, source, updated_at) VALUES ('SAR_USD', 0.26666667, 'manual', now()) ON CONFLICT (currency_pair) DO NOTHING;
INSERT INTO platform_settings (key, value, updated_at) VALUES ('fx_margin_percent', '1.5', now()) ON CONFLICT (key) DO NOTHING;

-- the supplier's messages may now be written in Turkish or Arabic too
ALTER TABLE supplier_messages DROP CONSTRAINT IF EXISTS supplier_messages_original_language_check;
ALTER TABLE supplier_messages ADD CONSTRAINT supplier_messages_original_language_check CHECK (original_language IN ('zh', 'en', 'tr', 'ar'));

-- a product's price is in its supplier's currency (migration 112 allowed RMB only)
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_price_rmb_only;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_price_supplier_currency') THEN
    ALTER TABLE products ADD CONSTRAINT products_price_supplier_currency CHECK (currency_code IN ('CNY', 'SAR', 'TRY'));
  END IF;
END $$;
