# SSS Robotics visitor analytics expansion

## Deployment order (important)

The browser script, public counter Worker, and admin Worker must be upgraded together. The new Worker expects the added D1 columns.

### 1. Apply the D1 migration exactly once

Open Cloudflare Dashboard > Storage & databases > D1 SQL Database > `sssrobotics-analytics` > Console.

Run the SQL in `cloudflare/migrations/0002_visitor_dimensions.sql` once. Do not run it a second time; SQLite will report duplicate-column errors.

### 2. Upgrade the public counter Worker

Open Workers & Pages > `sssrobotics-counter` > Edit code. Replace the full Worker source with `cloudflare/visitor-counter-worker.js`, then Deploy.

Keep its existing D1 binding named `DB`. Do not enable Cloudflare Access on this public Worker.

### 3. Upgrade the private admin Worker

Open Workers & Pages > `sssrobotics-admin` > Edit code. Replace the full source with `cloudflare/admin-worker.js`, then Deploy.

Keep the existing `DB` binding and `ADMIN_EMAIL` secret. Keep its existing Cloudflare Access protection.

### 4. Website code

The shared browser script `js/visitor-counter.js` now sends first-touch attribution metadata (external referrer hostname and UTM source/medium/campaign). All 60 public home/archive/post-template HTML files were changed to load it as `visitor-counter.js?v=20261204-v3`.

The script does not send full referrer URLs, query strings, GPS, or raw User-Agent. The public Worker derives country/region/city from `request.cf` and derives device/browser/OS categories from the request User-Agent; it does not store the raw IP or raw User-Agent.

## Analytics dimensions

The private dashboard adds:

- Country and city/region ranking (approximate, IP-derived)
- Desktop/mobile/tablet distribution
- Browser and operating system
- Referrer hostname / UTM acquisition source and campaign
- Existing top pages, language distribution, page views, and daily visitor trend

Visitor totals are distinct browser IDs, not a count of verified people. Country/city values can be inaccurate for VPNs, mobile carriers, and corporate networks. The schema does not collect gender, GPS coordinates, postal codes, names, email addresses, raw IP addresses, or raw User-Agent strings.

## Cloudflare Web Analytics (separate service)

Cloudflare Web Analytics is an optional, separate dashboard for web performance and additional aggregate dimensions. It is not automatically merged into the custom D1 dashboard.

1. In Cloudflare Dashboard, open Web Analytics and choose Add a site.
2. Add `www.sssrobotics.com`.
3. If Cloudflare detects that the hostname is proxied through Cloudflare, use the automatic setup when offered.
4. If the site is not proxied, choose the manual JavaScript snippet, copy the complete snippet, and install it before the closing `</body>` tag. The site's CSP must also allow the Cloudflare beacon host(s).

If a manual snippet is generated, its site token is a public beacon identifier (not an API secret). Add the snippet to the bilingual pages only after reviewing the displayed token and CSP requirements. Cloudflare Web Analytics provides its own dashboard; use it as the complementary source for country, referrer, device type, browser, OS, and performance metrics.

## Privacy notice

Bilingual notices were added at `/privacy/` and `/en/privacy/` and linked from the shared visitor counter footer. The notice explicitly says that the current D1 deployment has no automated expiry job yet. The site operator should set an actual retention period and configure deletion before treating this as a finalized privacy policy. This technical notice is not legal advice.
