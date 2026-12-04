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
