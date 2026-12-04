# SSS Robotics Admin Analytics

Private Cloudflare Worker for the administrator dashboard. Keep separate from the public `sssrobotics-counter` Worker so Access does not block public visitor tracking.

## Deploy

From the repository root:

```bash
npx wrangler deploy --config cloudflare/admin-wrangler.toml
```

## Required D1 schema

Before deploying the upgraded admin and public counter Workers, run `cloudflare/migrations/0002_visitor_dimensions.sql` exactly once in the existing D1 database. See `cloudflare/visitor-analytics-setup.md` for the deployment order.

## Required Cloudflare configuration

1. Add the `ADMIN_EMAIL` secret with the exact administrator email.
2. Protect the `sssrobotics-admin` Worker with Cloudflare Access for all traffic.
3. Allow only the exact administrator email in Access.
4. Keep the existing D1 binding named `DB`.

The Worker checks both the Cloudflare Access identity and `ADMIN_EMAIL`, failing closed if either is missing or does not match.

## Dashboard data

The dashboard reads the existing D1 tables plus the new `page_views` columns created by migration 0002. It displays total/today/yesterday unique browser counts, total/today page views, 7/30/90-day trends, top paths, language breakdown, country/city/region, device, browser, OS, referrer source, and UTM campaigns.

Country and city are approximate Cloudflare IP-derived metadata. No raw IP, raw User-Agent, GPS coordinates, or postal code is stored. Device/browser/OS are coarse categories derived from User-Agent and the raw header is discarded.

The current D1 deployment does not have automated retention or expiry yet; the public privacy notice says so. Define and implement a retention schedule before treating the notice as a finalized policy.
