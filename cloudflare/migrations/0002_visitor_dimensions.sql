-- Run ONCE in Cloudflare D1 > sssrobotics-analytics > Console.
-- Adds coarse analytics dimensions and preserves existing records.
ALTER TABLE page_views ADD COLUMN country TEXT;
ALTER TABLE page_views ADD COLUMN continent TEXT;
ALTER TABLE page_views ADD COLUMN region TEXT;
ALTER TABLE page_views ADD COLUMN city TEXT;
ALTER TABLE page_views ADD COLUMN device_type TEXT;
ALTER TABLE page_views ADD COLUMN browser TEXT;
ALTER TABLE page_views ADD COLUMN operating_system TEXT;
ALTER TABLE page_views ADD COLUMN referrer_host TEXT;
ALTER TABLE page_views ADD COLUMN utm_source TEXT;
ALTER TABLE page_views ADD COLUMN utm_medium TEXT;
ALTER TABLE page_views ADD COLUMN utm_campaign TEXT;

CREATE INDEX IF NOT EXISTS idx_page_views_country ON page_views(country);
CREATE INDEX IF NOT EXISTS idx_page_views_city ON page_views(city);
CREATE INDEX IF NOT EXISTS idx_page_views_device ON page_views(device_type);
CREATE INDEX IF NOT EXISTS idx_page_views_referrer ON page_views(referrer_host);
CREATE INDEX IF NOT EXISTS idx_page_views_utm_source ON page_views(utm_source);
