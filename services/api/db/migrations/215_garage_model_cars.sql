-- patch-garage-optional-year: a saved car can be just a brand and model (no year, no version). The year and version stay optional extras
-- for the exact fit check. A model-only car: generation_id, year and version_id are NULL and model_id says which model.
ALTER TABLE user_saved_generations ADD COLUMN IF NOT EXISTS model_id TEXT REFERENCES vehicle_models(id) ON DELETE CASCADE;
UPDATE user_saved_generations u SET model_id = g.model_id FROM vehicle_generations g WHERE g.id = u.generation_id AND u.model_id IS NULL;
ALTER TABLE user_saved_generations ALTER COLUMN generation_id DROP NOT NULL;
ALTER TABLE user_saved_generations ALTER COLUMN year DROP NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_saved_generations_car_or_model') THEN
    ALTER TABLE user_saved_generations ADD CONSTRAINT user_saved_generations_car_or_model CHECK (
      (generation_id IS NOT NULL AND year IS NOT NULL)
      OR (generation_id IS NULL AND year IS NULL AND version_id IS NULL AND model_id IS NOT NULL));
  END IF;
END $$;
-- one model-only car per model and buyer
CREATE UNIQUE INDEX IF NOT EXISTS user_saved_generations_model_only ON user_saved_generations (buyer_id, model_id) WHERE generation_id IS NULL;
