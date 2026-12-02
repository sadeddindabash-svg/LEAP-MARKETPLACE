-- 179 (patch-buyer-video-muted): whether buyers see the product's video muted. On for every product (old and new); Leap unticks it in Moderation
-- or on the admin product page only where the sound helps the buyer.
ALTER TABLE products ADD COLUMN IF NOT EXISTS video_muted BOOLEAN NOT NULL DEFAULT true;
