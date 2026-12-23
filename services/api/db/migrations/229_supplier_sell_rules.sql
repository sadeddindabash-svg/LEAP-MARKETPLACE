-- patch-sell-rules: where suppliers sell (Delivery Rules > Where suppliers sell). One rule per supplier country: the buyer countries its
-- suppliers' products are shown and sold to. A supplier country with no rule sells as before (every country its prices reach).
CREATE TABLE IF NOT EXISTS supplier_sell_rules (
  from_country TEXT PRIMARY KEY,
  to_isos      TEXT[] NOT NULL DEFAULT '{}',
  sort         INT NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by   TEXT
);
