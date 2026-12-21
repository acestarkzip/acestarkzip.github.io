-- Administrator-curated project collection. Apply to the dedicated
-- sssrobotics-gallery D1 database after 0001 and 0002.
CREATE TABLE IF NOT EXISTS project_items (
 id TEXT PRIMARY KEY,
 type TEXT NOT NULL CHECK(type IN ('archive','gallery')),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS project_items_added_at
 ON project_items(added_at DESC);
