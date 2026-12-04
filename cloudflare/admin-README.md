# SSS Robotics Admin Analytics

Dedicated private Cloudflare Worker. Keep it separate from the public `sssrobotics-counter` Worker so Access does not block public visitor tracking.

## Deploy

From the repository root:

```bash
npx wrangler deploy --config cloudflare/admin-wrangler.toml
```

After deployment, the admin app host is expected to be:

```text
sssrobotics-admin.acestark-zip.workers.dev
```

Open `https://sssrobotics-admin.acestark-zip.workers.dev/admin/analytics/`.

## Required Cloudflare configuration

1. Workers & Pages > `sssrobotics-admin` > Settings > Variables and Secrets: add a text variable named `ADMIN_EMAIL` containing the exact administrator email address.
2. In Cloudflare Zero Trust, open Access controls > Applications > Add an application > Self-hosted.
3. Add the public hostname `sssrobotics-admin.acestark-zip.workers.dev` (use the exact workers.dev hostname created for your account).
4. Create an Allow policy. Under Include, choose **Emails** and enter only the exact administrator email address.
5. Enable **One-time PIN** as an identity provider if email OTP is the desired login method. Do not use Everyone or One-time PIN alone as the Include rule.
6. Save the application and test it in a private/incognito browser.

This is a hostname-based Access application for the dedicated admin Worker only. Do not apply Access to the public `sssrobotics-counter` Worker.

The Worker independently checks both `ctx.access` and the exact email configured in `ADMIN_EMAIL`. It fails closed if either check fails, so the Access policy and Worker variable must contain the same exact email.

## Data displayed

The dashboard queries the existing D1 tables: `visitors(visitor_id, first_seen)`, `daily_visitors(visit_date, visitor_id)`, and `page_views(visitor_id, page_path, visited_at)`.

It displays total/today/yesterday unique browser counts, total/today page views, 7/30/90-day daily visitor trends, top page paths, and Korean/English page-view distribution (language inferred from `/en/` paths).

The current schema does not store device type, so this dashboard does not infer PC/mobile statistics. It does not collect IP addresses, user-agent strings, or referrers.
