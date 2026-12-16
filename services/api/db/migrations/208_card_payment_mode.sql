-- patch-card-payment-test: who sees card payment (Amazon Payment Services) at checkout. off: nobody; test: only the listed buyer accounts
-- (while testing with Amazon's test cards); live: everyone, and only while the server's PAYMENTS_ONLINE=on as well. Safe to run twice.
CREATE TABLE IF NOT EXISTS card_payment_settings (
  id INT PRIMARY KEY DEFAULT 1,
  mode TEXT NOT NULL DEFAULT 'off',
  test_emails TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'card_payment_settings_one_row') THEN
    ALTER TABLE card_payment_settings ADD CONSTRAINT card_payment_settings_one_row CHECK (id = 1);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'card_payment_settings_mode_check') THEN
    ALTER TABLE card_payment_settings ADD CONSTRAINT card_payment_settings_mode_check CHECK (mode IN ('off', 'test', 'live'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'card_payment_settings_test_emails_check') THEN
    ALTER TABLE card_payment_settings ADD CONSTRAINT card_payment_settings_test_emails_check CHECK (cardinality(test_emails) <= 50);
  END IF;
END $$;
INSERT INTO card_payment_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
