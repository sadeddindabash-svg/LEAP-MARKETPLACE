-- patch-photo-backgrounds: every improved product photo is checked by an admin, who approves it with its own background or one from the library.
--   product_photo_jobs: own_bg_url (the photo improved with its own background, 1000 x 1000), cutout_url (the part alone), final_url (what the
--   product shows after the admin's decision), background_id (the library background chosen, if any), returned (a photo Leap had put live by itself
--   before this change, sent back to be checked).
--   photo_backgrounds: the backgrounds library (Admin > Settings > Product photos > Backgrounds).
ALTER TABLE product_photo_jobs ADD COLUMN IF NOT EXISTS own_bg_url TEXT;
ALTER TABLE product_photo_jobs ADD COLUMN IF NOT EXISTS cutout_url TEXT;
ALTER TABLE product_photo_jobs ADD COLUMN IF NOT EXISTS final_url TEXT;
ALTER TABLE product_photo_jobs ADD COLUMN IF NOT EXISTS background_id BIGINT;
ALTER TABLE product_photo_jobs ADD COLUMN IF NOT EXISTS returned BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS product_photo_jobs_final_idx ON product_photo_jobs (final_url);

CREATE TABLE IF NOT EXISTS photo_backgrounds (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  url         TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  sort        INT NOT NULL DEFAULT 0,
  used        INT NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photo_backgrounds_name_len') THEN ALTER TABLE photo_backgrounds ADD CONSTRAINT photo_backgrounds_name_len CHECK (char_length(name) BETWEEN 1 AND 60); END IF;
END $$;

-- Photos Leap put live by itself (status 'done' with no admin decision, and no admin decision for the same photo on another product): the product
-- shows the supplier's photo again, and the photo is improved once more (to make its own-background version and its cut-out), then waits in
-- Photos to check, marked "Was approved by Leap". Safe to run twice: the second time nothing matches.
UPDATE product_images pi SET url = j.original_url
FROM product_photo_jobs j
WHERE pi.id = j.image_id AND j.status = 'done' AND j.decided_by IS NULL AND pi.url = j.improved_url
  AND NOT EXISTS (SELECT 1 FROM product_photo_jobs k WHERE k.original_url = j.original_url AND k.decided_by IS NOT NULL);
UPDATE product_photo_jobs j SET status = 'waiting', returned = true, improved_url = NULL, framed_url = NULL, own_bg_url = NULL, cutout_url = NULL, final_url = NULL,
       notes = '[]'::jsonb, attempts = 0, error = NULL, urgent = true, updated_at = now()
WHERE j.status = 'done' AND j.decided_by IS NULL
  AND NOT EXISTS (SELECT 1 FROM product_photo_jobs k WHERE k.original_url = j.original_url AND k.decided_by IS NOT NULL);
-- what an admin already decided keeps showing: the address it shows is now in final_url
UPDATE product_photo_jobs SET final_url = improved_url WHERE status = 'done' AND final_url IS NULL AND improved_url IS NOT NULL;
UPDATE product_photo_jobs SET final_url = framed_url WHERE status = 'kept' AND final_url IS NULL AND framed_url IS NOT NULL;
-- photos already waiting in Photos to check were improved before own backgrounds existed: improved once more (the supplier's photo stays shown)
UPDATE product_photo_jobs SET status = 'waiting', improved_url = NULL, framed_url = NULL, attempts = 0, error = NULL, urgent = true, updated_at = now()
WHERE status = 'check' AND own_bg_url IS NULL;
