-- patch-supplier-search-logo: the supplier's own logo / photo (the portal's top bar, and the supplier's card in the admin portal). Buyers never see it.
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS logo_url TEXT;
