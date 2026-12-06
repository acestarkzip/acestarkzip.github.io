# Firebase phone authentication rollout (draft; not production enabled)

## Current behavior

- Existing Google/email flows continue unchanged.
- Plugin endpoints are registered only when `PHONE_AUTH_ENABLED="true"` AND `FIREBASE_WEB_API_KEY` is set.
- `POST /api/auth/sss-phone/sign-in`: accepts JSON `{ "idToken": "<Firebase ID token>" }`; returns `registration_required` for an unlinked phone. For registration, submit `{ "idToken": "...", "register": true, "name": "..." }`. Uses Better Auth's native session cookie.
- `POST /api/auth/sss-phone/link`: accepts JSON `{ "idToken": "..." }` from a logged-in user with a session created in the last five minutes.
- Requests require Origin `https://www.sssrobotics.com` or `https://sssrobotics.com`.
- Admin/administrator accounts cannot use phone sign-in or link.
- An SMS-authenticated phone never implicitly matches an email or Google account.
- Users created via phone receive an unverified synthetic `@users.invalid` email. The account/profile UI MUST hide this address and support optional verified email linking before release.

## Staging release prerequisites

1. Confirm feature flag remains **disabled** on production Workers.
2. Validate Better Auth plugin creation, API body parsing, D1 transactions/uniqueness and cookie issuance against a separate staging D1 database. Automated unit tests and a Wrangler dry-run do not cover this.
3. Apply `migrations/firebase-phone-identities.sql` to staging only, then check `PRAGMA foreign_key_check`.
4. Confirm Firebase authorized-domain rules, reCAPTCHA, SMS regions, anti-abuse controls, quota and billing budget monitoring. A Google Cloud budget alert is not a spending cap.
5. Add frontend to Korean and English login/signup on desktop and mobile; include clear consent/privacy language about phone number collection, masking and deletion.
6. Confirm sign-in, sign-out, user deletion, linked account conflict, concurrent registration, session rotation, rate limits, and phone change/recovery paths.
7. Do not store Firebase ID tokens or SMS codes in logs, D1, local storage, or analytics. HTTPS only.
8. Do not deploy from this branch to the current production Worker until end-to-end checks and migration backup/recovery plan are complete.

## Non-deploying validation

```bash
cd cloudflare/member-auth
node --test tests/firebase-phone.test.mjs tests/phone-account-link.test.mjs
npm install
npx wrangler deploy --dry-run --outdir /tmp/sss-phone-auth-build
```
