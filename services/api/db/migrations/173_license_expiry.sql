-- 173: the business license's expiry date (patch-license-expiry). The supplier gives it with the license (or ticks "no expiry date").
-- Reminders: 7 days before, on the day, 3 days before the freeze; 10 days after expiry the store is frozen automatically, once per expiry date
-- (an admin who unfreezes is not overruled). The *_for columns hold the expiry date each step was done for, so a new date starts afresh.
ALTER TABLE supplier_verification ADD COLUMN IF NOT EXISTS license_expires_on date;
ALTER TABLE supplier_verification ADD COLUMN IF NOT EXISTS license_no_expiry boolean NOT NULL DEFAULT false;
ALTER TABLE supplier_verification ADD COLUMN IF NOT EXISTS license_reminded_soon_for date;
ALTER TABLE supplier_verification ADD COLUMN IF NOT EXISTS license_reminded_expired_for date;
ALTER TABLE supplier_verification ADD COLUMN IF NOT EXISTS license_reminded_last_for date;
ALTER TABLE supplier_verification ADD COLUMN IF NOT EXISTS license_frozen_for date;
