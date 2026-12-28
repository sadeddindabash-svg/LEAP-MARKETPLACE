-- patch-side-twin: Moderation copies the English and Arabic names and descriptions of a Left (or Front) part to its other side waiting
-- in Moderation, with only the side words changed. The copy is marked so the list shows "Names copied from the Left side · check and approve".
ALTER TABLE products ADD COLUMN IF NOT EXISTS texts_copied_from TEXT;      -- the product the texts were copied from
ALTER TABLE products ADD COLUMN IF NOT EXISTS texts_copied_side TEXT;      -- its side: Left, Right, Front or Rear
