# SSS ROBOTICS Membership & Community API

This Worker is separate from the existing visitor-counter and admin Workers.

- Public site: GitHub Pages at www.sssrobotics.com
- Member API: www.sssrobotics.com/api/* routed to this Worker; public community HTML metadata: www.sssrobotics.com/community/*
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

### Google OAuth setup (Google Cloud Console)

Open the [Google Cloud Console](https://console.cloud.google.com/) and select an existing project or create a dedicated project named `SSS ROBOTICS`.

1. Open Google Auth Platform > Branding. Set the app name to `SSS ROBOTICS`, choose the account that will receive user-support messages, set the application homepage to `https://www.sssrobotics.com/`, the Privacy Policy URL to `https://www.sssrobotics.com/privacy/`, and the Terms of Service URL to `https://www.sssrobotics.com/terms/`. Add `sssrobotics.com` as the authorized domain. Google may require the domain to be verified in Search Console.
2. Open Google Auth Platform > Audience. Choose `External` so visitors can use personal Google accounts. During the initial test, leave the app in `Testing` and add the site operator's Google account under Test users. Google documents an exception for apps requesting only basic identity scopes (`openid`, `email`, and `profile`), so Testing should not be treated as a guaranteed access-control boundary for this sign-in configuration. Keep the member Worker and Google secrets undeployed until the site is ready for the intended test audience.
3. Open Google Auth Platform > Clients > Create client. Choose `Web application`; use a recognizable name such as `SSS ROBOTICS Production Web`.
4. Under Authorized JavaScript origins, add exactly:

       https://www.sssrobotics.com

5. Under Authorized redirect URIs, add exactly:

       https://www.sssrobotics.com/api/auth/callback/google

   The redirect URI must match the Better Auth callback exactly, including HTTPS, hostname, path, and trailing-slash behavior. Do not use a workers.dev URL or the apex hostname here.
6. Create the client. Copy the Client ID and Client Secret from the dialog and keep the secret private. Do not commit either value to GitHub or place them in browser JavaScript.

This member sign-in flow uses Google's basic identity scopes (OpenID Connect: `openid`, `email`, and `profile`) and does not require Drive, Gmail, Calendar, or other Google data APIs. Do not enable unrelated Google APIs or request extra scopes for this login feature.

Add the two values to the deployed Cloudflare Worker as secrets:

    npx wrangler secret put GOOGLE_CLIENT_ID --config wrangler.toml
    npx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.toml

For the first test, keep the Google app in Testing and use an account added under Test users. Before opening Google sign-in to all visitors, review the branding, domain ownership, consent-screen status, and Google's current verification requirements. Publish the app only when those details are complete.


For email verification and password-reset emails, verify a sender domain with Resend, then add:

    npx wrangler secret put RESEND_API_KEY --config wrangler.toml
    npx wrangler secret put RESEND_FROM_EMAIL --config wrangler.toml

Use a sender address on a domain verified in Resend. Email/password authentication stays disabled until both Resend values are configured. Once configured, all password accounts require email verification and can use password-reset email. This prevents unverified addresses from entering the public member system.

Deploy:

    npm run deploy

The route requires www.sssrobotics.com DNS to be proxied through this Cloudflare zone. The API route is scoped to /api/*; the additional /community/* route renders public share metadata and passes static assets through unchanged. Other static pages and the existing visitor counter remain separate.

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

## Community board API (2026-12-09)

Endpoints served by this Worker under `/api/community/*`:

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/community/posts?topic=&q=&sort=latest\|likes\|comments&page=` | everyone (20 per page, `has_more`, pinned block on page 0) |
| POST | `/api/community/posts` | MEMBER, ADMIN (Announcements: ADMIN only) |
| GET | `/api/community/posts/:id` | everyone (ADMIN also sees hidden posts) |
| PATCH | `/api/community/posts/:id` | author |
| DELETE | `/api/community/posts/:id` | author, ADMIN |
| POST | `/api/community/posts/:id/moderate` `{action: pin\|unpin\|hide\|unhide}` | ADMIN |
| PUT/DELETE | `/api/community/posts/:id/like` | MEMBER, ADMIN |
| POST | `/api/community/posts/:id/comments` | MEMBER, ADMIN |
| DELETE | `/api/community/posts/:id/comments/:commentId` | author, ADMIN |
| POST | `/api/community/reports` `{target_type, target_id, reason, detail}` | any signed-in account |
| GET/POST | `/api/community/moderation` | ADMIN (open reports, hidden posts, resolve) |

New tables `community_pins` and `community_reports` are created automatically on the first community request (`CREATE TABLE IF NOT EXISTS`), and are also included in `/api/members/setup-database`. No `ALTER TABLE` is needed; existing posts and comments are unchanged.

Deploy after merging:

    cd cloudflare/member-auth
    npx wrangler deploy --config wrangler.toml

## Member management (2026-12-09)

- **Membership requests:** new accounts start as researchers (`user`). They can request membership from My account (`/api/members/upgrade-request`); administrators approve or reject in Admin console → Members (`/api/members/admin-upgrade-requests`). Rejected users can re-apply after 3 days.
- **Multiple devices:** each account keeps its newest 5 sessions (previously 1). Members can list and sign out devices in Account settings (`/api/members/sessions`); session tokens are never returned.
- **Reserved display names:** names that impersonate the site or operators (관리자, 운영자, admin, S급로봇연구소, SSS ROBOTICS…) are rejected for non-admins, including direct `/api/auth/update-user` calls; Google sign-ups with such names get `Member-xxxx`. Admin posts and comments show an admin badge.
- **Sanctions:** administrators can suspend accounts for 1/7/30 days or permanently (`/api/members/admin-sanction`); suspended accounts can read but cannot post, comment or like. Admin accounts cannot be suspended.
- **Remove account:** administrators can remove an account and all its content after typing its email (`/api/members/admin-remove`).
- **Admin log:** role changes, approvals, suspensions and removals are recorded in `admin_audit` (`/api/members/admin-audit`).

New tables (`member_upgrade_requests`, `member_sanctions`, `admin_audit`) are created automatically on the first API request. Deploy the Worker before publishing the matching site files.

## Contact form limits and admin mail

- Each visitor can send 5 feedbacks and 5 inquiries an hour. All feedback together is limited to 200 an hour.
- Feedback sends no mail when it arrives. The daily cron sends administrators one summary, only on days with something to report.
- An inquiry notifies administrators at once, up to 20 times a day (UTC). The summary covers the rest.
- Sign-in links share the same Resend quota, so keep these caps below the plan's daily limit.

Test with `node --test cloudflare/member-auth/support.test.mjs` from the repository root.


### External news and resources

`News` (뉴스·동향) and `Resources` (기술자료) accept a required `source_url` (absolute HTTP/S URL, no credentials, max 2048 characters) and `source_name` (publisher, max 120 characters) alongside the existing post fields. List and detail responses include the source metadata; search includes source name and URL. All other categories keep their existing behavior. No external page is fetched by the Worker.

`community_sources` is created idempotently with the existing community schema. Its foreign key cascades on deletion; explicit post and admin account removal also clean it up. Source metadata is written together with the post using a D1 batch. No existing posts need migration.

Deploy the member-auth Worker **before** the matching site files (preserve all existing routes, bindings, variables and secrets). Verify guest list/detail, signed-in creation/editing, invalid URL rejection and private bookmarks after deployment. Do not seed public posts automatically.

Example for a signed-in author (based on the supplied article screenshot; article image and body are not imported):

- Category: News
- Title: 2026 로보월드: 레인보우로보틱스 RBQ의 1m 단상 등반 시연
- Source: 로봇신문 · 김준배 기자 · 2026-11-06
- Original URL: https://www.irobotnews.com/news/articleView.html?idxno=49418
- Body: 레인보우로보틱스가 2026 로보월드에서 사족보행 로봇 RBQ의 높이 1m 단상 등반을 시연했다. 백구 프로젝트에서 장애물 극복과 고급 보행 행동을 연구할 때 참고할 만한 사례다.


### Community attachments
The composer supports one cover photo (JPEG after browser optimization; 220 KiB, max 1600 px per side) and one YouTube URL. New photos require a credit and permission confirmation; alt text and video title/channel are optional. POST/PATCH accepts a media object with photo_mode (keep, replace, remove), image_data (base64 JPEG for replace), image_credit, image_alt, photo_permission, video_url, video_title and video_credit. Older PATCH clients omit media and preserve attachments. Metadata is returned in feed/detail; image bytes are served separately at GET /api/community/posts/:id/image (published posts or admins only). The D1 community_media table is created automatically and uses the existing DB binding. The legacy Jumper photo remains available on its original static path. Deploy the member Worker preserving existing dashboard bindings before enabling attachment writes.


### Social link previews

The static Korean community page has a brand-image fallback. The member Worker also serves the original community HTML with request-specific Open Graph/Twitter metadata on `/community/?post=UUID&lang=en` (or Korean without the language parameter). For published posts the cover is the uploaded photo, legacy Jumper photo, YouTube thumbnail, or the default brand JPEG. The route does not fetch arbitrary publisher images, access sessions, or cache post HTML; hidden/deleted posts receive only the community fallback. CSS/JS requests are passed to the existing origin unchanged.

**Production rollout:** deploy the existing member Worker with all current DB bindings, variables, secrets, API route and cron preserved, and add `www.sssrobotics.com/community/*` to its routes (do not replace the API route). Then publish the static community page. Verify direct guest and logged-in navigation, both languages, existing post links, static asset requests, public photo response, and that hidden/deleted posts do not expose their title or body. Check the original HTML with a crawler user-agent, not just the JS-rendered browser DOM. Existing third-party link preview caches may require refreshing in the platform's sharing debugger.

Run `node --test cloudflare/member-auth/community-social.test.mjs` before deploying.

## Sign-up welcome and withdrawal

- Every new account starts as `연구원-xxxx`; the Google account name is not stored as the display name. `member_welcome` (created automatically) marks accounts that have not chosen a nickname. `/api/members/me` returns `user.welcome_pending`, `js/member-welcome.js` shows the welcome screen, and saving a name through `/api/members/profile` removes the mark.
- `POST /api/auth/delete-user` with the header `X-Community-Content: keep` moves the member's posts and comments to the shared `withdrawn-member` row before the account is deleted. Without the header everything is deleted, so older clients keep the behaviour they describe. Removal by an administrator always deletes everything.
- API posts and comments carry `author_withdrawn`. The shared row is left out of member counts, lists and alerts, and cannot be removed or suspended.
