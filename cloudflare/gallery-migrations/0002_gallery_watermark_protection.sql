-- Gallery watermark & image protection (backward compatible).
-- Apply ONLY to the dedicated gallery D1 database (sssrobotics-gallery), after 0001.
-- Additive only: creates two new tables. gallery_assets / gallery_albums and the
-- original R2 objects are never modified, re-encoded or deleted by this feature.
-- Rollback: the previous Workers ignore these tables; DROP them only if the feature is abandoned.
CREATE TABLE IF NOT EXISTS gallery_settings (
 scope TEXT NOT NULL CHECK(scope IN ('global','album','asset')),
 scope_id TEXT NOT NULL,
 settings TEXT NOT NULL CHECK(json_valid(settings)),
 revision INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(scope, scope_id)
);
-- Watermarked public copies. r2_key always starts with "public/"; originals keep their own key (= asset id).
CREATE TABLE IF NOT EXISTS gallery_public_variants (
 asset_id TEXT NOT NULL,
 variant TEXT NOT NULL CHECK(variant IN ('display','thumb')),
 r2_key TEXT NOT NULL CHECK(r2_key LIKE 'public/%'),
 mime TEXT NOT NULL CHECK(mime IN ('image/webp','image/jpeg')),
 bytes INTEGER NOT NULL CHECK(bytes > 0),
 width INTEGER, height INTEGER,
 fingerprint TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(asset_id, variant)
);
