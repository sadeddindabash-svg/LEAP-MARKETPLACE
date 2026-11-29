-- patch-direct-inspection: a supplier whose warehouse is OUTSIDE China ships straight to the buyer, after Leap has checked 6 photos.
--  - supplier_sub_orders.direct_ship: set for a new order part when the supplier's country is known and is not China (China: patch-hub-first).
--  - direct_inspections: the supplier's photos and Leap's decision (submitted -> approved / redo / rejected).
--  - On approval the part gets a shipment WITHOUT a hub (hub_shipments.hub_id empty) at "inspected": the buyer's tracking, the delivery code
--    and the delivery label then work as they do for a hub parcel. Orders already placed are not changed.
ALTER TABLE supplier_sub_orders ADD COLUMN IF NOT EXISTS direct_ship BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE hub_shipments ALTER COLUMN hub_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS direct_inspections (
  sub_order_id   INTEGER PRIMARY KEY REFERENCES supplier_sub_orders(id) ON DELETE CASCADE,
  status         TEXT NOT NULL DEFAULT 'draft',
  photos         JSONB NOT NULL DEFAULT '{}'::jsonb,      -- { front: url, back: url, part_number: url, side: url, in_box: url, sealed: url }
  supplier_note  TEXT,
  admin_note     TEXT,
  redo_slots     TEXT[] NOT NULL DEFAULT '{}',
  rounds         INTEGER NOT NULL DEFAULT 0,                -- how many times the photos were sent for checking
  submitted_at   TIMESTAMPTZ,
  decided_at     TIMESTAMPTZ,
  decided_by     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'direct_inspections_status_check') THEN
    ALTER TABLE direct_inspections ADD CONSTRAINT direct_inspections_status_check CHECK (status IN ('draft', 'submitted', 'approved', 'redo', 'rejected'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_direct_inspections_submitted ON direct_inspections (submitted_at) WHERE status = 'submitted';

-- the same function as migration 162, plus: any other known country ships straight to the buyer
CREATE OR REPLACE FUNCTION set_sub_order_respond_by() RETURNS trigger AS $$
DECLARE
  c TEXT; car TEXT;
BEGIN
  IF NEW.status = 'pending' THEN
    SELECT lower(btrim(coalesce(s.country, ''))), btrim(coalesce(s.country_ar, '')) INTO c, car FROM suppliers s WHERE s.id = NEW.supplier_id;
    c := coalesce(c, ''); car := coalesce(car, '');
    IF NEW.hub_id IS NULL AND (c IN ('china', 'cn', 'chn', 'prc', 'mainland china', 'people''s republic of china', '中国', '中国大陆') OR car = 'الصين') THEN
      NEW.awaiting_hub := true;
      NEW.respond_by := NULL;
    ELSE
      NEW.respond_by := now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24));
      IF NEW.hub_id IS NULL AND (c <> '' OR car <> '') THEN
        NEW.direct_ship := true;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
