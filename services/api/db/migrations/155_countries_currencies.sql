-- 155 (patch-countries-currencies): LEAP sells to every country of the world. Which are open, and which currencies buyers may see,
-- is decided in Admin > Countries & currencies. Safe to run twice.

-- A country with no row here is OPEN. These start blocked (sanctions / compliance hold), as agreed with the person:
-- Iran, North Korea, Syria, Cuba, Russia, Belarus, Venezuela. Any can be opened (or another blocked) in the admin.
CREATE TABLE IF NOT EXISTS market_country_settings (
  iso_code   TEXT PRIMARY KEY CHECK (iso_code ~ '^[A-Z]{2}$'),
  is_open    BOOLEAN NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);
INSERT INTO market_country_settings (iso_code, is_open)
VALUES ('IR', false), ('KP', false), ('SY', false), ('CU', false), ('RU', false), ('BY', false), ('VE', false)
ON CONFLICT (iso_code) DO NOTHING;

-- The currencies buyers may see (at most 10, US dollars included -- the admin page keeps to that). A buyer whose country's
-- currency is not shown sees US dollars. These 10 start shown.
CREATE TABLE IF NOT EXISTS display_currencies (
  code       TEXT PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  is_shown   BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO display_currencies (code, is_shown)
VALUES ('USD', true), ('EUR', true), ('GBP', true), ('JOD', true), ('SAR', true), ('AED', true), ('KWD', true), ('QAR', true), ('OMR', true), ('BHD', true)
ON CONFLICT (code) DO NOTHING;
