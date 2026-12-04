-- Run AFTER 0002_visitor_dimensions.sql, exactly once.
-- Adds last-activity tracking so inactive visitor IDs can expire after 365 days.
ALTER TABLE visitors ADD COLUMN last_seen TEXT;
UPDATE visitors SET last_seen = COALESCE((SELECT MAX(page_views.visited_at) FROM page_views WHERE page_views.visitor_id = visitors.visitor_id), first_seen) WHERE last_seen IS NULL;

CREATE INDEX IF NOT EXISTS idx_visitors_last_seen ON visitors(last_seen);
CREATE INDEX IF NOT EXISTS idx_page_views_visited_at ON page_views(visited_at);
CREATE INDEX IF NOT EXISTS idx_page_views_visitor_id ON page_views(visitor_id);
CREATE INDEX IF NOT EXISTS idx_daily_visitors_visit_date ON daily_visitors(visit_date);
CREATE INDEX IF NOT EXISTS idx_daily_visitors_visitor_id ON daily_visitors(visitor_id);
