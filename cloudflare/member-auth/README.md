# SSS ROBOTICS Membership & Community API

This Worker is separate from the existing visitor-counter and admin Workers.

- Public site: GitHub Pages at www.sssrobotics.com
- Member API: www.sssrobotics.com/api/* routed to this Worker
- Member database: D1 sssrobotics-members
- Admin analytics: existing sssrobotics-admin Worker protected by Cloudflare Access
- Visitor analytics: existing counter Worker and D1 remain unchanged

## Foundation included

- Email/password registration and login using Better Auth (enabled only after Resend email delivery is configured)
- Google OAuth after Google credentials are configured
- Secure same-origin session cookies for desktop and mobile browsers
- Member profile fields: bio, interest areas, locale
- Guest/member session endpoint
- Public community feed at /community/ with member-only post creation and comments
- Private member bookmarks
- Password reset page at /account/reset-password/
- Korean/English account and community interfaces
- Updated Korean/English terms and privacy notices
- Separate administrator authentication remains under Cloudflare Access

The Worker route is same-origin with the static site. This avoids third-party cookies from a workers.dev origin, which is especially important for Safari and mobile browsers. The D1 database is the separate APAC database sssrobotics-members. The existing analytics database is not bound to this Worker.

## Install and deploy

Run these commands from cloudflare/member-auth:

    npm install
    npx wrangler secret put BETTER_AUTH_SECRET --config wrangler.toml
    npx wrangler secret put MEMBER_SETUP_TOKEN --config wrangler.toml

Use a different high-entropy random value for each secret. BETTER_AUTH_SECRET should be at least 32 random bytes.

For Google login, create a Google OAuth Web application and add this exact Authorized redirect URI:

    https://www.sssrobotics.com/api/auth/callback/google

Then add the credentials as Worker Secrets:

    npx wrangler secret put GOOGLE_CLIENT_ID --config wrangler.toml
    npx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.toml

For email verification and password-reset emails, verify a sender domain with Resend, then add:

    npx wrangler secret put RESEND_API_KEY --config wrangler.toml
    npx wrangler secret put RESEND_FROM_EMAIL --config wrangler.toml

Use a sender address on a domain verified in Resend. Email/password authentication stays disabled until both Resend values are configured. Once configured, all password accounts require email verification and can use password-reset email. This prevents unverified addresses from entering the public member system.

Deploy:

    npm run deploy

The route requires www.sssrobotics.com DNS to be proxied through this Cloudflare zone. The route is scoped to /api/*; static pages and the existing visitor counter do not go through this Worker.

## Initialize the new D1 database

After deployment, call the one-time setup endpoint with the setup token:

    curl -X POST https://www.sssrobotics.com/api/members/setup-database \
      -H "Authorization: Bearer YOUR_MEMBER_SETUP_TOKEN"

The endpoint runs Better Auth's D1 schema migrations (including the database-backed rate-limit table) and creates the community tables idempotently. It does not access or alter sssrobotics-analytics. Call it only once after a successful deployment; remove MEMBER_SETUP_TOKEN immediately after a successful response.

Immediately after a successful response, remove the one-time setup secret:

    npx wrangler secret delete MEMBER_SETUP_TOKEN --config wrangler.toml

Keep BETTER_AUTH_SECRET, Google credentials, and Resend credentials in Worker Secrets only. Never place secrets in GitHub Pages JavaScript or commit them to the repository.

## API

- Better Auth: /api/auth/*
- Current session: GET /api/members/me
- Update profile: PATCH /api/members/profile
- Community list: GET /api/community/posts
- Create post: POST /api/community/posts
- Post detail: GET /api/community/posts/:id
- Add comment: POST /api/community/posts/:id/comments
- Bookmarks: GET, POST, DELETE /api/community/bookmarks

Unauthenticated visitors are GUEST. Authenticated accounts are MEMBER. ADMIN access to private analytics continues to use the existing Cloudflare Access-protected admin Worker; a member account cannot grant itself administrator privileges. Public content remains readable without an account; posting, commenting, and bookmarking require sign-in. New account creation requires acceptance of the Terms of Use and Privacy Policy in the account interface.

## Rollout notes

1. Keep the existing analytics database and visitor-counter deployment unchanged.
2. Confirm the www.sssrobotics.com/api/* route is active before testing /account/ and /community/.
3. Configure Google OAuth and email delivery before public launch. The account page checks the member configuration endpoint and disables any login method whose credentials are not configured.
4. Use an email sender address verified with Resend. The Worker enables email/password authentication only when both Resend secrets are present.
5. Review the updated Korean/English Terms of Use and Privacy Policy before making registration available.
6. Add moderation, abuse reporting, and member-management screens before opening community posting to a broad public audience.
