-- patch-supplier-no-two-step: suppliers sign in with their email and password only (two-step sign-in with an authenticator app gave
-- Chinese suppliers trouble). Their email is still proven with a 6-digit code: at sign-up, and now when they change it in the portal.
-- 1) two-step sign-in is turned off for every supplier account (admins and hub staff keep it), with its backup codes and help requests
UPDATE users SET two_factor_enabled = false, two_factor_secret = NULL, two_factor_pending_secret = NULL
  WHERE role = 'supplier' AND (two_factor_enabled OR two_factor_secret IS NOT NULL OR two_factor_pending_secret IS NOT NULL);
DELETE FROM two_factor_backup_codes WHERE user_id IN (SELECT id FROM users WHERE role = 'supplier');

-- 2) Settings > Account & sign-in > Change email: a 6-digit code sent to the NEW address (only its hash is kept), one waiting change per account
CREATE TABLE IF NOT EXISTS email_change_codes (
  user_id     text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_email   text NOT NULL,
  code_hash   text NOT NULL,
  expires_at  timestamptz NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  sent_at     timestamptz NOT NULL DEFAULT now(),
  lang        text
);
