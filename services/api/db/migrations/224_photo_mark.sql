-- patch-photo-mark: the Leap mark on product photos (Admin > Photos > Rules). Starts OFF: nothing changes until the admin chooses a mark.
-- secret and feed_key are made by the API itself the first time it reads this row (never typed by anyone).
CREATE TABLE IF NOT EXISTS photo_mark (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  style TEXT NOT NULL DEFAULT 'off',
  with_url BOOLEAN NOT NULL DEFAULT false,
  strength INT NOT NULL DEFAULT 35,
  size TEXT NOT NULL DEFAULT 'm',
  corner TEXT NOT NULL DEFAULT 'br',
  on_lists BOOLEAN NOT NULL DEFAULT true,
  version INT NOT NULL DEFAULT 1,
  secret TEXT,
  feed_key TEXT,
  updated_at TIMESTAMPTZ,
  updated_by TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photo_mark_style_kind') THEN
    ALTER TABLE photo_mark ADD CONSTRAINT photo_mark_style_kind CHECK (style IN ('off', 'corner', 'centre', 'tile'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photo_mark_strength_range') THEN
    ALTER TABLE photo_mark ADD CONSTRAINT photo_mark_strength_range CHECK (strength BETWEEN 10 AND 70);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photo_mark_size_kind') THEN
    ALTER TABLE photo_mark ADD CONSTRAINT photo_mark_size_kind CHECK (size IN ('s', 'm', 'l'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photo_mark_corner_kind') THEN
    ALTER TABLE photo_mark ADD CONSTRAINT photo_mark_corner_kind CHECK (corner IN ('tl', 'tr', 'bl', 'br'));
  END IF;
END $$;
INSERT INTO photo_mark (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
