-- 170: Turkish names for the categories and parts (patch-turkish-part-names). A Turkish supplier sees them in the portal (English until one is set).
-- name_tr_auto: filled by Google Translate and not yet checked by a person (the admin page marks it "auto · check").
ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS name_tr TEXT;
ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS name_tr_auto BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE category_parts ADD COLUMN IF NOT EXISTS name_tr TEXT;
ALTER TABLE category_parts ADD COLUMN IF NOT EXISTS name_tr_auto BOOLEAN NOT NULL DEFAULT false;
