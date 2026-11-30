-- 169: Leap's corrections to the supplier portal's Turkish and Arabic texts (patch-supplier-texts)
-- One row per language and English text: Leap's own wording (text; NULL = the original translation kept) and whether a person checked it.
CREATE TABLE IF NOT EXISTS supplier_text_overrides (
  lang TEXT NOT NULL,
  en_key TEXT NOT NULL,
  text TEXT,
  checked BOOLEAN NOT NULL DEFAULT false,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (lang, en_key)
);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'supplier_text_overrides_lang_check') THEN
    ALTER TABLE supplier_text_overrides ADD CONSTRAINT supplier_text_overrides_lang_check CHECK (lang IN ('tr', 'ar'));
  END IF;
END $$;
