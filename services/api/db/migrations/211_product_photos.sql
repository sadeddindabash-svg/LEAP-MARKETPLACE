-- patch-product-photos: every product photo is put on light grey (1000 x 1000), on Leap's own server.
-- product_photo_rules: Admin > Settings > Product photos (one row). product_photo_jobs: one row per product photo (product_images row).
CREATE TABLE IF NOT EXISTS product_photo_rules (
  id              INT PRIMARY KEY DEFAULT 1,
  background      TEXT NOT NULL DEFAULT '#DDE1E6',
  fill_pct        INT NOT NULL DEFAULT 84,
  shadow          BOOLEAN NOT NULL DEFAULT true,
  night_only      BOOLEAN NOT NULL DEFAULT true,
  enlarge_check   NUMERIC(3,1) NOT NULL DEFAULT 2.5,
  tiny_px         INT NOT NULL DEFAULT 200,
  remind_days     INT NOT NULL DEFAULT 7,
  tell            TEXT NOT NULL DEFAULT 'weekly',
  backlog_mark    BIGINT,
  last_summary_at TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by      TEXT
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_one_row') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_one_row CHECK (id = 1); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_background') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_background CHECK (background ~ '^#[0-9A-Fa-f]{6}$'); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_fill') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_fill CHECK (fill_pct BETWEEN 70 AND 92); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_enlarge') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_enlarge CHECK (enlarge_check BETWEEN 1.5 AND 4); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_tiny') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_tiny CHECK (tiny_px BETWEEN 100 AND 400); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_remind') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_remind CHECK (remind_days BETWEEN 1 AND 30); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_rules_tell') THEN ALTER TABLE product_photo_rules ADD CONSTRAINT product_photo_rules_tell CHECK (tell IN ('every', 'weekly', 'fail')); END IF;
END $$;
INSERT INTO product_photo_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS product_photo_jobs (
  id            BIGSERIAL PRIMARY KEY,
  image_id      BIGINT NOT NULL UNIQUE,
  product_id    TEXT NOT NULL,
  supplier_id   TEXT,
  original_url  TEXT NOT NULL,
  improved_url  TEXT,
  framed_url    TEXT,
  status        TEXT NOT NULL DEFAULT 'waiting',
  notes         JSONB NOT NULL DEFAULT '[]'::jsonb,
  removed_text  INT NOT NULL DEFAULT 0,
  enlarged      NUMERIC(4,1),
  width         INT,
  height        INT,
  seconds       NUMERIC(6,1),
  attempts      INT NOT NULL DEFAULT 0,
  urgent        BOOLEAN NOT NULL DEFAULT false,
  error         TEXT,
  decided_by    TEXT,
  decided_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_photo_jobs_status') THEN
    ALTER TABLE product_photo_jobs ADD CONSTRAINT product_photo_jobs_status CHECK (status IN ('waiting', 'working', 'done', 'check', 'kept', 'tiny', 'asked', 'failed', 'gone'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS product_photo_jobs_status_idx ON product_photo_jobs (status, urgent, image_id);
CREATE INDEX IF NOT EXISTS product_photo_jobs_supplier_idx ON product_photo_jobs (supplier_id, status);
CREATE INDEX IF NOT EXISTS product_photo_jobs_original_idx ON product_photo_jobs (original_url);
CREATE INDEX IF NOT EXISTS product_photo_jobs_improved_idx ON product_photo_jobs (improved_url);
CREATE INDEX IF NOT EXISTS product_photo_jobs_framed_idx ON product_photo_jobs (framed_url);

CREATE TABLE IF NOT EXISTS product_photo_reminders (
  supplier_id  TEXT PRIMARY KEY,
  last_sent_at TIMESTAMPTZ NOT NULL
);
