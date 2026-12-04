# SSS Robotics visitor analytics expansion

## Deployment order

The updated public counter Worker, admin Worker, D1 migrations, browser script, and site CSS work together. Apply the migrations before deploying the updated Workers.

### 1. Apply D1 migration 0002 (once)

Open Cloudflare Dashboard > Storage & databases > D1 SQL Database > `sssrobotics-analytics` > Console.

Run `cloudflare/migrations/0002_visitor_dimensions.sql` exactly once. It adds country, region/city, device, browser, operating-system and attribution columns to `page_views`.

### 2. Apply D1 migration 0003 (once)

In the same D1 Console, run `cloudflare/migrations/0003_12_month_retention.sql` exactly once, after 0002 succeeds.

It adds `visitors.last_seen`, backfills it from `first_seen`, and adds indexes needed for period queries and cleanup. Do not run either migration a second time.

### 3. Upgrade the public counter Worker

Open Workers & Pages > `sssrobotics-counter` > Edit code. Replace the complete source with `cloudflare/visitor-counter-worker.js`, then Deploy.

Keep the D1 binding named `DB`. Do not enable Access on this public Worker. The updated handler records `last_seen` for each tracked browser, uses a rolling 365-day window for total counters, and exposes a scheduled cleanup handler.

### 4. Enable the daily retention Cron Trigger

In `sssrobotics-counter`, open Settings > Triggers > Cron Triggers > Add Cron Trigger.

Use:

- Cron expression: `15 18 * * *`
- Time zone: UTC (this runs at 03:15 in Korea, Asia/Seoul)

This runs the cleanup once per day. It deletes page-view rows and daily visitor rows older than 365 days, then deletes visitor IDs whose last activity is older than 365 days and which no longer have retained activity. Deletes run in batches; if the cap is reached, the next daily run continues cleanup.

If using Wrangler instead of the dashboard editor, the schedule is already in `cloudflare/visitor-counter-wrangler.toml`.

### 5. Upgrade the private admin Worker

Open Workers & Pages > `sssrobotics-admin` > Edit code. Replace the complete source with `cloudflare/admin-worker.js`, then Deploy.

Keep the existing D1 binding `DB`, `ADMIN_EMAIL` secret, and Cloudflare Access protection. The updated dashboard now provides:

- 7/30/90-day filtered country, city/region, device, browser, OS, referrer and UTM breakdowns
- Mobile page-view share for the selected period
- Technical archive popularity by topic: NVIDIA DLI, OpenUSD, Isaac Sim, ROS 2, Physical AI, Deep Learning, Machine Learning, Python, Linux, LLM/AI, C++, Projects and Other
- Top technical article pages with page views and distinct browser counts
- Rolling 12-month visitor and page-view totals

The topic grouping is inferred from archive URL paths. A page may appear under only its first matching topic; unknown or newly added slugs may be categorized as Other until the mapping is updated.

### 6. Mobile content readability

The shared `css/style.css` now improves technical article reading on mobile:
- Code blocks use smaller mobile padding and font size with touch-friendly horizontal scrolling.
- Technical tables use horizontal scrolling and compact cells instead of squeezing columns into unreadable widths.

Check representative pages at 320px, 375px and 430px viewport widths after GitHub Pages deployment.

## Privacy and retention

The custom D1 system is designed to retain detailed rows for 365 days. The scheduled job deletes:
- `page_views` older than 365 days
- `daily_visitors` dates older than 365 days
- `visitors` whose `last_seen` is older than 365 days after related detail rows have expired

As a result, the public "total visitors" figure and the admin total are rolling 12-month distinct browser counts, not lifetime totals. The same browser returning after its identifier has expired may be counted as a new browser. This is an intentional trade-off to avoid retaining browser identifiers indefinitely.

The D1 retention job does not control Cloudflare Web Analytics' separate provider-side data retention. That product has its own dashboard and provider terms.

No raw IP, raw User-Agent, precise GPS, postal code, gender, name, email, phone number, full referrer URL or query string is stored in the custom D1 system. Country/city are approximate Cloudflare request metadata. Device/browser/OS are coarse categories derived from request headers.

The Korean and English privacy notices currently describe the custom analytics implementation. Review and publish the 365-day retention wording after the D1 migrations, public Worker, and Cron Trigger are deployed; do not claim automated deletion is active before that point.
