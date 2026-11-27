-- 156 (patch-security-fixes)
-- users.tokens_valid_after: a sign-in token signed BEFORE this moment is refused (set when the password is changed or reset). Empty = every
-- token of the account is fine (as before). Checked on every request by requireAuth (auth/middleware.js).
ALTER TABLE users ADD COLUMN IF NOT EXISTS tokens_valid_after TIMESTAMPTZ;

-- Password reset codes are kept only as a SHA-256 fingerprint from now on. The codes already sent were kept as plain text: they are
-- removed (they lasted minutes anyway); the person asks for a new link if needed.
DELETE FROM password_reset_tokens WHERE used_at IS NULL;
