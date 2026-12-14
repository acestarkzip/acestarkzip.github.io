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

## Academy tab (unified Admin Center)
The existing Admin Worker now serves /admin/academy and /api/academy/analytics. Both use the same Cloudflare Access identity and ADMIN_EMAIL allowlist before any Google call. Existing D1 and visitor tracking routes remain unchanged. The public Academy repo and its PWA are not modified. The previous Academy Apps Script PR #89 remains available as a separate fallback; do not deploy it publicly.

### Production prerequisites (owner only)
1. In Google Cloud, enable Google Analytics Data API and create a dedicated service account. In GA4 property 569371648 grant it Viewer access to this property only. Verify web stream 16535027363 and Asia/Seoul property timezone. Do not grant account-wide access.
2. Create a service-account credential only if organizational policy permits. Store the complete JSON **as a Cloudflare Worker secret** named ACADEMY_GA_SERVICE_ACCOUNT, on sssrobotics-admin only (not the counter Worker, public repository, chat, or plain text vars). Rotate/revoke unused keys. Prefer managed short-lived credentials if available; this v1 uses a server-side signed assertion and the analytics.readonly scope.
3. Preserve existing DB, ADMIN_EMAIL and Access protection for every Worker hostname/route, including workers.dev. Confirm anonymous and non-allowlisted identity requests cannot access either HTML or API. No new DNS or D1 migration required for this change.
4. Deploy updated admin-worker.js to the existing sssrobotics-admin Worker. Verify existing visitor totals and Academy tab on desktop/mobile. Validate 7/30/90/all periods, missing configuration, API failure, realtime, device/source, event and cohort reports against GA4. Register event-scoped question_id, language, correct custom definitions if needed; actual compatibility requires live verification. Do not merge or deploy without review of test results and production access controls.
5. Rollback: redeploy prior Worker version. No public app cache, learning data, database schema or Notion automation changes required.

GA4 and D1 populations are not deduplicated across services, so do not sum them into a unique-user total. PWA install detection is not a verified install count. Reports may be delayed, thresholded or incompatible; null is distinct from an observed zero. No fabricated historical records. The cohort calculation only uses fully elapsed cohorts; D7/D30 can be unavailable during launch. Realtime is a 30-minute window regardless of selected period. The daily chart is limited to 90 days. This first integration does not implement community management, unified unique visitors, or system monitoring.
