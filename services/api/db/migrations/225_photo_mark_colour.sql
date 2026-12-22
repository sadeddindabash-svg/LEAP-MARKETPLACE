-- patch-mark-colour: the colour of the Leap mark on photos (the middle and repeated marks): white, golden yellow, or golden yellow with a dark edge.
ALTER TABLE photo_mark ADD COLUMN IF NOT EXISTS colour TEXT NOT NULL DEFAULT 'white';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photo_mark_colour_kind') THEN
    ALTER TABLE photo_mark ADD CONSTRAINT photo_mark_colour_kind CHECK (colour IN ('white', 'gold', 'edge'));
  END IF;
END $$;
