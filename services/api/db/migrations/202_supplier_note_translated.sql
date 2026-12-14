-- patch-supplier-note-translated: Leap's note to a supplier (ask for more information, reject, freeze) in the supplier's own language,
-- machine-translated (DeepL / Google); the original stays in review_message. Safe to run twice.
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS review_message_local text;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS review_message_lang text;
