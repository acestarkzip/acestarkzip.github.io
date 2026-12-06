CREATE TABLE IF NOT EXISTS staging_mailbox (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, email TEXT NOT NULL, link TEXT NOT NULL,
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_staging_mailbox_owner ON staging_mailbox(owner,created_at DESC);
