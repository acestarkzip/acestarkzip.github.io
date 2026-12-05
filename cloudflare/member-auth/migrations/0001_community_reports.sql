CREATE TABLE IF NOT EXISTS community_reports (
 id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
 reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','dismissed')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(reporter_id,post_id)
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON community_reports(status,created_at);
