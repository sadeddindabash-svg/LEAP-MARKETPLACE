-- patch-ship-together (migration 217): "Wait and ship together" really happens at the China hub.
--   together_by           the date the buyer was told they get everything (the latest delivery date of the parts at checkout)
--   together_released_at  an admin pressed "Ship what is here now": the parcels at the hub are no longer held
--   together_alerted_at   the admin was told the order has waited 7 days for its last parcel (told once)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS together_by DATE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS together_released_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS together_alerted_at TIMESTAMPTZ;
