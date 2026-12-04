# SSS Robotics — Cloudflare security headers

GitHub Pages does not provide a repository-level mechanism for setting arbitrary HTTP response headers. A `_headers` file is not interpreted by GitHub Pages. The HTML pages therefore include a Content Security Policy meta tag as a partial browser-side fallback, while headers such as HSTS, X-Frame-Options, X-Content-Type-Options and Permissions-Policy require a proxy or a host that supports response-header configuration.

This Worker is prepared for a Cloudflare proxy in front of the existing GitHub Pages origin. It is **not active merely because this file exists in the repository**.

## Deployment prerequisites

1. The `www.sssrobotics.com` DNS record must be present in the Cloudflare zone and set to Proxied (orange cloud).
2. Cloudflare SSL/TLS mode must be set to Full (strict), and the origin certificate must validate.
3. From the repository root, deploy the included configuration with `npx wrangler deploy --config cloudflare/wrangler.toml`.
4. Confirm the route `www.sssrobotics.com/*` is attached to the Worker in the `sssrobotics.com` zone.
5. Test the homepage, CSS, JavaScript, RSS and article pages over HTTPS.

Do not enable `includeSubDomains` or HSTS preload until all subdomains and hostnames have been inventoried and verified as HTTPS-only.

## Verification

After attaching the route, check the actual response headers:

```bash
curl -sSI https://www.sssrobotics.com/ | grep -Ei 'strict-transport-security|content-security-policy|x-frame-options|x-content-type-options|referrer-policy|permissions-policy'
```

Also check a static asset and an article URL. Confirm that the CSP does not block the Google Fonts stylesheet, jsDelivr resources used by the legacy post viewer, GitHub API/raw-content reads, or Web3Forms submissions.

## Why not add `_headers`?

The site is currently published from the GitHub Pages repository. GitHub Pages does not interpret Cloudflare Pages' `_headers` convention. This Worker must be deployed and attached to the proxied custom domain before response headers change.


## Anonymous visitor counter

The Worker also provides a small first-party visitor-counter API at:

- `GET /api/visitor-counter/stats`
- `POST /api/visitor-counter/visit`

The site footer displays cumulative unique browsers and today's unique browsers (Asia/Seoul). A random browser ID is kept in first-party local storage. The Worker stores only its SHA-256 hash and visit dates in D1. It does not store IP addresses, user-agent strings, referrers, or page URLs. A browser with cleared storage, another browser, or another device is counted separately.

### One-time D1 setup and deployment

Run these commands from the root of the cloned `acestarkzip.github.io` repository. You need to be authenticated to the Cloudflare account that owns the `sssrobotics.com` zone (`npx wrangler login`).

1. Create the D1 database and add its binding to the Wrangler configuration:

   ```bash
   npx wrangler d1 create sssrobotics-visitors --location apac --update-config --binding DB --config cloudflare/wrangler.toml
   ```

2. In the generated `[[d1_databases]]` block in `cloudflare/wrangler.toml`, confirm `binding = "DB"`, `database_name = "sssrobotics-visitors"`, and the generated `database_id`. Add `migrations_dir = "migrations"` to that block.

3. Create the tables in the remote database:

   ```bash
   npx wrangler d1 execute sssrobotics-visitors --remote --file=cloudflare/migrations/0001_visitor_counter.sql --config cloudflare/wrangler.toml
   ```

4. Deploy the existing security-header Worker with the visitor API:

   ```bash
   npx wrangler deploy --config cloudflare/wrangler.toml
   ```

The existing route `www.sssrobotics.com/*` must be attached to the Worker and the `www` DNS record must be proxied in Cloudflare. If the Worker is not yet deployed, complete the existing prerequisites above first.

### Verify

After deployment, open:

```text
https://www.sssrobotics.com/api/visitor-counter/stats
```

A successful response contains `totalVisitors`, `todayVisitors`, `date`, and `timeZone`. The footer counter appears after the first successful API response. Counts are deduplicated by browser and KST calendar date; they are not a count of page views or verified individual people.
