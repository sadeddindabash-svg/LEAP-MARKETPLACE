-- 168: new supplier sign-ups can be paused per currency (patch-supplier-emails)
--  * platform_settings 'supplier_signup_paused': a JSON list of the suppliers' currencies closed to NEW sign-ups. TRY starts paused
--    (Leap has no Turkish bank account yet); CNY and SAR are open. Suppliers already registered are not affected.
--  * supplier_signup_waitlist: people from a paused country who left their email; they are emailed (in their language) when it opens.
INSERT INTO platform_settings (key, value, updated_at) VALUES ('supplier_signup_paused', '["TRY"]', now()) ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS supplier_signup_waitlist (
  id BIGSERIAL PRIMARY KEY,
  company_name TEXT NOT NULL,
  email TEXT NOT NULL,
  country TEXT NOT NULL,
  currency_code TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notified_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS supplier_signup_waitlist_email_currency ON supplier_signup_waitlist (lower(email), currency_code);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_signup_waitlist_currency_check') THEN
    ALTER TABLE supplier_signup_waitlist ADD CONSTRAINT supplier_signup_waitlist_currency_check CHECK (currency_code IN ('CNY', 'SAR', 'TRY'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_signup_waitlist_lang_check') THEN
    ALTER TABLE supplier_signup_waitlist ADD CONSTRAINT supplier_signup_waitlist_lang_check CHECK (lang IN ('zh', 'en', 'tr', 'ar'));
  END IF;
END $$;
