-- patch-parcel-cost-change: the hub can change the amount until the parcel is shipped; every change is kept (old, new, reason) for the admin.
-- went_to_admin: once an amount has gone to Leap, a new amount never clears by itself. Safe to run twice.
ALTER TABLE hub_parcel_costs ADD COLUMN IF NOT EXISTS amount_changes jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE hub_parcel_costs ADD COLUMN IF NOT EXISTS went_to_admin boolean NOT NULL DEFAULT false;
UPDATE hub_parcel_costs SET went_to_admin = true WHERE went_to_admin = false AND (result = 'over' OR state IN ('waiting', 'needs_photo', 'approved', 'sent_back'));
