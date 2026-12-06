-- Read-only production preflight. Run against sssrobotics-analytics before deploying.
-- The range queries assume ISO UTC timestamps, e.g. 2026-12-06T00:00:00.000Z.
SELECT name, tbl_name, sql FROM sqlite_master
WHERE type = 'index' AND tbl_name IN ('page_views','visitors','daily_visitors')
ORDER BY tbl_name, name;

SELECT COUNT(*) AS total_rows,
       COALESCE(SUM(CASE WHEN visited_at IS NULL OR length(visited_at) <> 24
         OR visited_at NOT GLOB '????-??-??T??:??:??.???Z'
         OR strftime('%Y-%m-%dT%H:%M:%fZ',visited_at) IS NOT visited_at
         THEN 1 ELSE 0 END),0) AS noncanonical_rows
FROM page_views;

-- Use a completed Korean day for a stable comparison.
SELECT COUNT(*) AS legacy_count FROM page_views
WHERE date(visited_at,'+9 hours') = date('now','+9 hours','-1 day');

SELECT COUNT(*) AS indexed_count FROM page_views
WHERE visited_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','+9 hours','start of day','-1 day','-9 hours')
  AND visited_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','+9 hours','start of day','-9 hours');

EXPLAIN QUERY PLAN SELECT COUNT(*) FROM page_views
WHERE visited_at >= '2026-12-05T15:00:00.000Z'
  AND visited_at < '2026-12-06T15:00:00.000Z';
