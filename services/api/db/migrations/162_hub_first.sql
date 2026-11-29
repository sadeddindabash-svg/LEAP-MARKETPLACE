-- patch-hub-first: an order from a supplier whose warehouse is in China waits for Leap to choose its inspection hub.
-- Until then the supplier does not see it, and the supplier's answer time (Orders > Rules) starts only when the hub is assigned.
-- Suppliers in other countries are not changed. Orders already placed are not changed.
ALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS awaiting_hub BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS hub_assigned_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_sub_orders_awaiting_hub ON supplier_sub_orders (supplier_id) WHERE awaiting_hub;

CREATE OR REPLACE FUNCTION set_sub_order_respond_by() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    IF NEW.hub_id IS NULL AND EXISTS (
      SELECT 1 FROM suppliers s WHERE s.id = NEW.supplier_id
        AND (lower(btrim(coalesce(s.country, ''))) IN ('china', 'cn', 'chn', 'prc', 'mainland china', 'people''s republic of china', '中国', '中国大陆')
             OR btrim(coalesce(s.country_ar, '')) = 'الصين')) THEN
      NEW.awaiting_hub := true;
      NEW.respond_by := NULL;
    ELSE
      NEW.respond_by := now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24));
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
