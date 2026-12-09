-- patch-supplier-holidays: a supplier's holiday periods (Settings > Holidays; Suppliers > Holidays in the admin).
-- Days are China days (Asia/Shanghai): a holiday runs from first_day 00:00 to the end of last_day.
-- While a supplier is on holiday, buyers can still order: the delivery time they see includes the holiday days (catalog), and an order that reaches
-- the supplier during the holiday waits for them: its time to answer (respond_by) starts when the holiday ends (the trigger below).
-- Orders that reached the supplier before the holiday started keep their times (Supplier Agreement 2027-01, section 4).
CREATE TABLE IF NOT EXISTS supplier_holidays (
  id bigserial PRIMARY KEY,
  supplier_id text NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  first_day date NOT NULL,
  last_day date NOT NULL,
  note text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by text,
  updated_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by text,
  reminded_at timestamptz
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_holidays_days_order') THEN
    ALTER TABLE supplier_holidays ADD CONSTRAINT supplier_holidays_days_order CHECK (last_day >= first_day);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS supplier_holidays_live_idx ON supplier_holidays (supplier_id, last_day) WHERE cancelled_at IS NULL;

ALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS holiday_paused_until timestamptz;

-- The end of the holiday the supplier is on right now (NULL when open).
CREATE OR REPLACE FUNCTION supplier_holiday_end_now(p_supplier text) RETURNS timestamptz AS $$
  SELECT MAX((h.last_day + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')
  FROM supplier_holidays h
  WHERE h.supplier_id = p_supplier AND h.cancelled_at IS NULL
    AND h.first_day::timestamp AT TIME ZONE 'Asia/Shanghai' <= now()
    AND (h.last_day + 1)::timestamp AT TIME ZONE 'Asia/Shanghai' > now()
$$ LANGUAGE sql STABLE;

-- An order that reaches a supplier on holiday: its answer time is moved past the holiday, once per holiday (raising the wait in Orders > Rules
-- later moves it again by that amount only). A sub-order moved to another supplier is looked at afresh.
CREATE OR REPLACE FUNCTION supplier_holiday_shift_respond_by() RETURNS trigger AS $$
DECLARE h_end timestamptz;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.supplier_id IS DISTINCT FROM OLD.supplier_id THEN NEW.holiday_paused_until := NULL; END IF;
  IF NEW.respond_by IS NULL OR NEW.status IS DISTINCT FROM 'pending' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.respond_by IS NOT DISTINCT FROM OLD.respond_by AND NEW.supplier_id IS NOT DISTINCT FROM OLD.supplier_id THEN RETURN NEW; END IF;
  h_end := supplier_holiday_end_now(NEW.supplier_id);
  IF h_end IS NULL OR NEW.respond_by <= now() THEN RETURN NEW; END IF;
  IF NEW.holiday_paused_until IS NOT NULL AND NEW.holiday_paused_until >= h_end THEN RETURN NEW; END IF;
  NEW.respond_by := NEW.respond_by + (h_end - now());
  NEW.holiday_paused_until := h_end;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- named to run AFTER trg_sub_order_respond_by (triggers run in name order), which sets respond_by on a new sub-order
DROP TRIGGER IF EXISTS supplier_holiday_shift ON supplier_sub_orders;
DROP TRIGGER IF EXISTS trg_supplier_holiday_shift ON supplier_sub_orders;
CREATE TRIGGER trg_supplier_holiday_shift BEFORE INSERT OR UPDATE OF respond_by, supplier_id ON supplier_sub_orders
  FOR EACH ROW EXECUTE FUNCTION supplier_holiday_shift_respond_by();
