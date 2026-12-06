# SSS Robotics isolated staging — phase 1

This branch is not a production release. Never merge it into main as a whole.

Build and run locally:
```sh
python3 scripts/build_staging.py
npx wrangler dev --config cloudflare/staging/wrangler.toml --local --ip 127.0.0.1 --port 8788
```

Open http://127.0.0.1:8788/. Only tracked public website assets are copied. Production service bindings, secrets, source configuration, API endpoints and external network connections are excluded or blocked. The worker refuses remote hostnames. No live authentication, support submissions, visitor tracking or external API calls are supported in phase 1. Some remote images, embeds and dynamic archive fallback requests may not display. Never use real member data or credentials.

Next: configure a separate Cloudflare Access application for staging.sssrobotics.com; add a dedicated remote config with verified Access authorization, separate Worker/D1 and explicit test bindings. Do not enable remote access until tested. No production DNS, routes or databases should change.
