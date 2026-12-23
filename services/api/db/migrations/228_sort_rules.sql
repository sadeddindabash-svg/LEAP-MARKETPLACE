-- patch-best-match: how "Best match" sorts products (Products > Sorting). One row: the points of each thing.
CREATE TABLE IF NOT EXISTS product_sort_rules (
  id           INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  w_oe         INT NOT NULL DEFAULT 1000,
  w_exact      INT NOT NULL DEFAULT 400,
  w_start      INT NOT NULL DEFAULT 300,
  w_words      INT NOT NULL DEFAULT 200,
  w_near       INT NOT NULL DEFAULT 50,
  w_car        INT NOT NULL DEFAULT 300,
  w_model      INT NOT NULL DEFAULT 100,
  out_of_stock TEXT NOT NULL DEFAULT 'bottom',
  w_stock      INT NOT NULL DEFAULT 80,
  w_fast       INT NOT NULL DEFAULT 5,
  w_photo      INT NOT NULL DEFAULT 15,
  w_video      INT NOT NULL DEFAULT 25,
  w_star       INT NOT NULL DEFAULT 30,
  w_sold       INT NOT NULL DEFAULT 6,
  w_verified   INT NOT NULL DEFAULT 20,
  w_new        INT NOT NULL DEFAULT 60,
  new_days     INT NOT NULL DEFAULT 30,
  bonus_mode   TEXT NOT NULL DEFAULT 'points',
  w_bonus      INT NOT NULL DEFAULT 150,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by   TEXT
);
INSERT INTO product_sort_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_sort_rules_oos_check') THEN
    ALTER TABLE product_sort_rules ADD CONSTRAINT product_sort_rules_oos_check CHECK (out_of_stock IN ('bottom', 'hide', 'normal'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_sort_rules_bonus_check') THEN
    ALTER TABLE product_sort_rules ADD CONSTRAINT product_sort_rules_bonus_check CHECK (bonus_mode IN ('first', 'points'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_sort_rules_new_days_check') THEN
    ALTER TABLE product_sort_rules ADD CONSTRAINT product_sort_rules_new_days_check CHECK (new_days BETWEEN 1 AND 365);
  END IF;
END $$;
