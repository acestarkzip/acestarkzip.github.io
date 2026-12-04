# SSS Robotics Admin Analytics

Dedicated private Cloudflare Worker. Keep it separate from the public `sssrobotics-counter` Worker so Access does not block public visitor tracking.

## Deploy

```bash
npx wrangler deploy --config cloudflare/admin-wrangler.toml
```

After deployment, open `https://sssrobotics-admin.<your-workers-dev-subdomain>.workers.dev/admin/analytics/`.

## Required Cloudflare configuration

1. Workers & Pages > `sssrobotics-admin` > Settings > Variables and Secrets: add a text variable named `ADMIN_EMAIL` containing the exact administrator email address.
2. Open the Worker's Access tab.
3. Select **Protect this Worker behind Access**, choose **All traffic**, and configure an Allow policy.
4. Under Include, choose **Emails** (exact email selector) and enter only the administrator email. Do not choose Everyone or Login Methods: One-time PIN as the Include rule.
5. Enable One-time PIN as an identity provider if email OTP is the desired login method, then apply the policy.

The Worker checks both `ctx.access` and the exact email configured in `ADMIN_EMAIL`. It fails closed if either check fails.

## Data displayed

The dashboard queries the existing D1 tables: `visitors(visitor_id, first_seen)`, `daily_visitors(visit_date, visitor_id)`, and `page_views(visitor_id, page_path, visited_at)`.

It displays total/today/yesterday unique browser counts, total/today page views, 7/30/90-day daily visitor trends, top page paths, and Korean/English page-view distribution (language inferred from `/en/` paths).

The current schema does not store device type, so this dashboard does not infer PC/mobile statistics. It does not collect IP addresses, user-agent strings, or referrers.

Do not attach this Worker to the public website and do not enable Access on the public `sssrobotics-counter` Worker.
