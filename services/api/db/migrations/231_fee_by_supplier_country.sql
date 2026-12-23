-- patch-fee-by-country: a fee can have another value for the suppliers of a country (Financial > Pricing > Fee components > "＋ Different for a
-- supplier country"), e.g. Leap Platform Fee 30% for every supplier and 40% for Saudi suppliers. Keys: the supplier country's 2-letter code.
ALTER TABLE pricing_fee_components ADD COLUMN IF NOT EXISTS by_country JSONB NOT NULL DEFAULT '{}'::jsonb;
