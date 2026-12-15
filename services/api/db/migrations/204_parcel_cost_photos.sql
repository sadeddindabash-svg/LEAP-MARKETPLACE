-- patch-parcel-cost-order: a parcel dearer than planned goes straight to the admin; the admin may ask the hub for photos of the parcel
-- (size and weight written on it), up to 4. Safe to run twice.
ALTER TABLE hub_parcel_costs ADD COLUMN IF NOT EXISTS parcel_photos jsonb;
ALTER TABLE hub_parcel_costs ADD COLUMN IF NOT EXISTS photos_asked_at timestamptz;
-- parcels that were waiting for the hub's photo under the old order now wait for the admin (who can ask for photos)
UPDATE hub_parcel_costs SET state = 'waiting' WHERE state = 'needs_photo' AND photos_asked_at IS NULL;
