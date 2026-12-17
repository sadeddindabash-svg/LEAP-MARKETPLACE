-- patch-live-catalog: a number that goes up whenever something a buyer sees about a product changes (product, photos, attributes, cars it fits).
-- The website reads it (GET /catalog-version) and asks for fresh data as soon as it changes, instead of waiting up to a minute.
-- A sequence: no lock, nothing waits for it; it may also go up for a change that was undone, which only means one extra fresh read.
CREATE SEQUENCE IF NOT EXISTS catalog_version_seq;

CREATE OR REPLACE FUNCTION bump_catalog_version() RETURNS trigger AS $$
BEGIN
  PERFORM nextval('catalog_version_seq');
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS catalog_version_products_ins_del ON products;
CREATE TRIGGER catalog_version_products_ins_del AFTER INSERT OR DELETE ON products FOR EACH ROW EXECUTE FUNCTION bump_catalog_version();
-- updates that change nothing a buyer sees (the shop's own check times, the price-drop memory) do not count
DROP TRIGGER IF EXISTS catalog_version_products_upd ON products;
CREATE TRIGGER catalog_version_products_upd AFTER UPDATE ON products FOR EACH ROW
  WHEN ((to_jsonb(OLD) - ARRAY['auto_checked_at', 'last_known_buyer_price_usd', 'spot_check_due', 'updated_at']) IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['auto_checked_at', 'last_known_buyer_price_usd', 'spot_check_due', 'updated_at']))
  EXECUTE FUNCTION bump_catalog_version();

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['product_images', 'product_attributes', 'product_fitment', 'product_fitment_entries'] LOOP
    IF to_regclass(t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS catalog_version_%s ON %I', t, t);
      EXECUTE format('CREATE TRIGGER catalog_version_%s AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION bump_catalog_version()', t, t);
    END IF;
  END LOOP;
END $$;
