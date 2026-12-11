-- patch-visitors: Admin > Visitors. What visitors of the store website and the app do: pages, searches, products, cart, shares, orders.
-- One row per thing a visitor did. A visitor is a random id made on their device (no name, email or phone in it); user_id is set only for a
-- signed-in BUYER. Only the country and city are kept, looked up on our own server from the internet address; the address itself is never stored.
-- Counted only after the visitor accepted the notice ("We count visits..."). Rows older than 13 months are deleted every day (visitors/cleanup.js).
CREATE TABLE IF NOT EXISTS visitor_events (
  id          bigserial PRIMARY KEY,
  visitor_id  text NOT NULL,
  user_id     text REFERENCES users(id) ON DELETE SET NULL,
  kind        text NOT NULL,
  path        text,
  title       text,
  query       text,
  product_id  text,
  order_id    text,
  channel     text,
  quantity    integer,
  country     text,
  city        text,
  platform    text,
  device      text,
  source      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visitor_events_kind_check') THEN
    ALTER TABLE visitor_events ADD CONSTRAINT visitor_events_kind_check
      CHECK (kind IN ('page', 'search', 'product', 'cart', 'share', 'share_open', 'checkout', 'order'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visitor_events_platform_check') THEN
    ALTER TABLE visitor_events ADD CONSTRAINT visitor_events_platform_check CHECK (platform IS NULL OR platform IN ('web', 'android', 'ios'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS visitor_events_time_idx ON visitor_events (created_at);
CREATE INDEX IF NOT EXISTS visitor_events_visitor_idx ON visitor_events (visitor_id, created_at);
CREATE INDEX IF NOT EXISTS visitor_events_kind_idx ON visitor_events (kind, created_at);
CREATE INDEX IF NOT EXISTS visitor_events_product_idx ON visitor_events (product_id, created_at) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS visitor_events_user_idx ON visitor_events (user_id) WHERE user_id IS NOT NULL;

-- Two optional questions in the buyer's profile. Shown in Admin > Visitors only for buyers who answered; never guessed.
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS age_range text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_gender_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female', 'prefer_not'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_age_range_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_age_range_check CHECK (age_range IS NULL OR age_range IN ('18-24', '25-34', '35-44', '45-54', '55+'));
  END IF;
END $$;
