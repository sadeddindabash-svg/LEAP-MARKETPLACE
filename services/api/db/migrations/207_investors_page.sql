-- patch-investors-page: when each investor last opened their investor account, shown to the warehouse on its Investors page. Safe to run twice.
ALTER TABLE investors ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
