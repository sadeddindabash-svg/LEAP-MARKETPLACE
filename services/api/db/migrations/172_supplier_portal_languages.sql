-- 172: the languages suppliers can choose in the supplier portal (patch-supplier-languages), set in the admin
-- (Settings > Supplier portal > Languages). English is always on. Start: Chinese, English and Arabic on; Turkish off until Turkey opens.
INSERT INTO platform_settings (key, value, updated_at) VALUES ('supplier_portal_languages', '["zh","en","ar"]', now()) ON CONFLICT (key) DO NOTHING;
