-- 0001_token_blacklist.sql
-- Durable revocation store for stateless JWTs (logout / password reset).
-- Apply once to any environment that issues JWTs:
--   psql "$DATABASE_URL" -f db/migrations/0001_token_blacklist.sql

CREATE TABLE IF NOT EXISTS token_blacklist (
  jti        TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Expired entries are useless; this index also lets a cleanup job find them.
CREATE INDEX IF NOT EXISTS idx_token_blacklist_expires_at
  ON token_blacklist (expires_at);

-- Optional housekeeping (run periodically):
--   DELETE FROM token_blacklist WHERE expires_at < NOW() - INTERVAL '1 day';
