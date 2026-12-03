-- 181 (patch-returns-translate): translations of return messages, made once and kept (the messages themselves are not changed).
-- text_key = sha1 of the original text; target = the reader's language (zh, en, tr, ar).
CREATE TABLE IF NOT EXISTS return_translations (
  text_key   TEXT NOT NULL,
  target     TEXT NOT NULL,
  source     TEXT NOT NULL,
  translated TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (text_key, target)
);
