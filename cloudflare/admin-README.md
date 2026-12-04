# SSS Robotics Admin Analytics

Private Cloudflare Worker for the administrator dashboard. Keep separate from the public `sssrobotics-counter` Worker so Access does not block public visitor tracking.

## Deploy

Open Workers & Pages > `sssrobotics-admin` > Edit code and replace the Worker source with this file, then Deploy.

Keep the existing D1 binding `DB`, the `ADMIN_EMAIL` secret, and Cloudflare Access protection.

## Required D1 schema

Before deploying the updated Workers, run these migrations exactly once, in order:

1. `cloudflare/migrations/0002_visitor_dimensions.sql`
2. `cloudflare/migrations/0003_12_month_retention.sql`

See `cloudflare/visitor-analytics-setup.md` for the full deployment sequence.

## Dashboard analytics

The dashboard displays:
- Rolling 12-month visitors and page views
- Today and yesterday unique browser counts
- Daily trend for selectable 7/30/90-day periods
- Language breakdown
- Country and city/region
- Mobile/desktop/tablet share
- Browser and operating system
- Referrer and UTM campaign sources
- Technical archive popularity by URL-based topic category
- Top technical article pages

All selectable-period breakdowns use the selected date window. The 12-month headline totals use a rolling 365-day window. Unique visitors means distinct browser identifiers, not verified individual people.

## Retention

The public `sssrobotics-counter` Worker handles the daily retention cleanup. Configure the Cron Trigger `15 18 * * *` UTC (03:15 KST) on that Worker after applying migration 0003 and deploying the updated Worker.

The cleanup deletes page views and daily visitor rows older than 365 days, then removes visitor IDs whose last activity is older than 365 days. Detailed data is removed in batches. The custom D1 system's visitor totals are therefore rolling 12-month counts, not lifetime totals.

## Privacy boundaries

Country and city are approximate Cloudflare IP-derived metadata. No raw IP, raw User-Agent, GPS coordinates, postal code, gender, names, emails, phone numbers, full referrer URLs or query strings are stored by the custom D1 system. Device, browser and OS are coarse categories derived from the request header.

Cloudflare Web Analytics is a separate service; its retention and processing are not controlled by this D1 cleanup.
