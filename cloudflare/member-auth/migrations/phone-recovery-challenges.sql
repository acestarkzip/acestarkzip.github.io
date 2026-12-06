-- Pending recovery email challenges; never store plaintext verification tokens.
CREATE TABLE IF NOT EXISTS member_phone_recovery_challenges (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at > created_at),
  CHECK(email=lower(trim(email)))
);
CREATE INDEX IF NOT EXISTS idx_phone_recovery_expiry ON member_phone_recovery_challenges(expires_at);
