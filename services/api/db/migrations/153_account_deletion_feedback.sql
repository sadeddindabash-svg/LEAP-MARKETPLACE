-- patch-account-delete-steps: why buyers leave (the optional question on step 1 of deleting an account).
-- Kept without the person: only the reason, a short note and the date (user_id is kept so admin can count one per account; the account itself is anonymised).
CREATE TABLE IF NOT EXISTS account_deletion_feedback (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT,
  reason      TEXT NOT NULL,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'account_deletion_feedback_reason_check') THEN
    ALTER TABLE account_deletion_feedback ADD CONSTRAINT account_deletion_feedback_reason_check
      CHECK (reason IN ('cheaper_elsewhere', 'slow_delivery', 'no_longer_needed', 'too_many_messages', 'other'));
  END IF;
END $$;
