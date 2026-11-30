-- 171: the countries that can sign up as a supplier (patch-supplier-countries). Leap opens them in stages from the admin
-- (Suppliers > Sign-up countries). A country not in this table cannot sign up; its people can join the waiting list.
-- Suppliers already registered are not affected. Replaces the per-currency pause of migration 168 (supplier_signup_paused).
CREATE TABLE IF NOT EXISTS supplier_signup_countries (
  country TEXT PRIMARY KEY,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  opened_by TEXT
);
-- The first stage, once: China, Hong Kong, Taiwan and Saudi Arabia (change it in the admin)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM platform_settings WHERE key = 'supplier_signup_countries_seeded') THEN
    INSERT INTO supplier_signup_countries (country, opened_by) VALUES ('China', 'migration 171'), ('Hong Kong', 'migration 171'), ('Taiwan', 'migration 171'), ('Saudi Arabia', 'migration 171')
      ON CONFLICT (country) DO NOTHING;
    INSERT INTO platform_settings (key, value, updated_at) VALUES ('supplier_signup_countries_seeded', 'true', now()) ON CONFLICT (key) DO NOTHING;
  END IF;
END $$;
DELETE FROM platform_settings WHERE key = 'supplier_signup_paused';
-- the waiting list is per country now (one entry per email and country)
DROP INDEX IF EXISTS supplier_signup_waitlist_email_currency;
CREATE UNIQUE INDEX IF NOT EXISTS supplier_signup_waitlist_email_country ON supplier_signup_waitlist (lower(email), country);
