-- Migration 160 (patch-supplier-signup): suppliers sign up by themselves; Leap approves them.
-- Every account that exists today counts as email-confirmed; from now on a self-made supplier account confirms its email with a code.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL;      -- runs once (migrations are applied a single time)

CREATE TABLE IF NOT EXISTS email_codes (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,                       -- sha-256 of the 6-digit code, never the code
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  lang       TEXT NOT NULL DEFAULT 'en'
);

-- the application: who to call, how they joined, the agreement they accepted, and Leap's answer
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS contact_name TEXT;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS signup_source TEXT;            -- 'self' (signed up) | NULL (made before)
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS agreement_accepted_at TIMESTAMPTZ;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS agreement_version TEXT;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS review_message TEXT;           -- Leap's last message (more information needed / why not approved)
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- 'more_info': Leap asked the supplier for more before deciding
ALTER TABLE suppliers DROP CONSTRAINT IF EXISTS suppliers_verification_status_check;
ALTER TABLE suppliers ADD CONSTRAINT suppliers_verification_status_check CHECK (verification_status IN ('pending', 'more_info', 'verified', 'rejected'));

-- Leap's own supplier account is approved (its products stay on sale)
UPDATE suppliers SET verification_status = 'verified' WHERE id = 'supplier_leap' AND verification_status <> 'verified';

-- The supplier's notices: 'supplier_verification' (migration 048) and 'product_rejected' were dropped from the allowed list by a later
-- migration (054), so those notices were refused without a sound. Both are allowed again.
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type = ANY (ARRAY['order_status', 'return_status', 'ticket_reply', 'supplier_message', 'referral_reward', 'low_stock', 'price_drop', 'saved_search_match', 'back_in_stock', 'account_anniversary', 'supplier_verification', 'product_rejected']));
