-- patch-supplier-mass-ready: the launch rules for products (decided 2026-12-07): the video is optional, at least 2 photos (still at most 4).
-- Admins can change them again in All Products -> requirements; this only sets the starting values once.
UPDATE product_requirements SET min_photos = 2, photos_required = true, video_required = false, updated_at = now() WHERE id = 1;
