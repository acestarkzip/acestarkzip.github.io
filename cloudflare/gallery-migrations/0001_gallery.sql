-- Apply ONLY to the new dedicated gallery D1 database.
CREATE TABLE IF NOT EXISTS gallery_assets (
 id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS gallery_albums (
 id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('draft','published')),
 payload TEXT NOT NULL CHECK(json_valid(payload)), revision INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS gallery_albums_status ON gallery_albums(status, updated_at);
