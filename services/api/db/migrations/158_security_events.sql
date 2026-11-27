-- 158 (patch-security-baseline): the security log (services/api/src/modules/security/log.js). Never holds a password, code or token.
CREATE TABLE IF NOT EXISTS security_events (
  id          BIGSERIAL PRIMARY KEY,
  at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  kind        TEXT NOT NULL,
  user_id     TEXT,
  email       TEXT,
  ip          TEXT,
  user_agent  TEXT,
  path        TEXT,
  detail      JSONB
);
CREATE INDEX IF NOT EXISTS idx_security_events_at ON security_events (at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_user ON security_events (user_id, at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_kind ON security_events (kind, at DESC);
