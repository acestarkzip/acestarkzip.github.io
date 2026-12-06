# Firebase phone authentication rollout (draft; not production enabled)

## Current behavior

- Existing Google/email flows continue unchanged.
- Plugin endpoints are registered only when `PHONE_AUTH_ENABLED="true"` AND `FIREBASE_WEB_API_KEY` is set.
- `POST /api/auth/sss-phone/sign-in`: accepts JSON `{ "idToken": "<Firebase ID token>" }`; returns `registration_required` for an unlinked phone. For registration, submit `{ "idToken": "...", "register": true, "consent": true, "name": "..." }`. Uses Better Auth's native session cookie.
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

## Staging smoke verification (after Firebase binding confirmed)

1. On the staging Worker only, verify `GET /api/members/config` shows `"phoneEnabled":true`. The Firebase web API key is client configuration; never print or share server-side secrets.
2. Verify `POST /api/auth/sss-phone/sign-in` without `Origin` fails with a forbidden status.
3. Verify a correctly originated request carrying an invalid `idToken` fails with an authentication error; a `404` or `500` means endpoint registration/body parsing must be fixed.
4. Verify the staging-only `/api/community/posts` restriction still returns `staging_endpoint_unavailable` (404).
5. A valid Firebase phone ID token must be obtained from a Firebase-authorized HTTPS page on the SAME origin as the staging Worker for same-origin cookie testing. The existing Worker has no HTML test page yet. Do not test via the production account screen.
6. Run actual SMS -> registration_required -> explicit consent -> user and mapping creation -> session cookie -> get-session -> sign-out -> sign-in. Before release, validate duplicate/race behavior and retention/deletion requirements in PHONE_PRIVACY_DRAFT.md.

**Never merge this branch to main or deploy the production Worker based solely on unit tests or a config response.**

## Staging acceptance evidence and remaining release gates

Manual staging evidence supplied by operator: Korean SMS, new registration, session lookup, logout, no session after logout, and repeat sign-in with the same member ID for a second phone number. Firebase also returned too-many-requests during repeated testing. The 18 automated tests passed before the UI cooldown change. Do not repeat real SMS until necessary.

Release blockers:
- Verify existing Google/email sign-in and explicit fresh-session phone linking in isolated staging; no automatic account merging.
- Verify account deletion cascades to phone mapping and define Firebase identity deletion/recovery, number reassignment and number change policy. Do not enable unsupported self-service number changes.
- Resolve non-atomic user creation and phone mapping writes, including concurrent registration and orphan recovery.
- Persist required consent evidence and approve actual Korean/English privacy disclosures, retention and transfer details before public registration.
- Verify mobile/desktop UI, cooldown and error handling; client cooldown is not a security boundary.
- Protect staging access, remove diagnostic routes and setup credentials when no longer needed, and review Firebase SMS quota and billing controls.
- Keep production feature disabled until all gates pass; do not merge staging data into production.

## Recovery and number-change release policy (proposed, not implemented)

- Keep self-service number changes disabled until a separately verified recovery factor is available. A fresh session issued by SMS alone is not sufficient to authorize changing the phone identity.
- Require a fresh verified Google or email authentication for an existing account, followed by verification of the new phone. Never merge accounts or transfer a mapping based on SMS possession alone.
- Phone-only accounts must enroll a verified independent recovery factor before public launch; otherwise provide an assisted recovery process without promising recovery based on a phone number alone.
- Number recycling remains a risk even for ordinary SMS login. Require an independent factor for sensitive operations and establish a risk-based reauthentication policy before launch.
- Reject a new phone already mapped to another member. Preserve member ID and content; atomically replace the mapping only after all checks, revoke existing sessions, and notify verified recovery channels.
- Deletion must coordinate Firebase identity revocation/deletion with D1 cleanup, retry safely on partial failure, and follow the approved retention policy. Do not silently delete or reassign Firebase identities.
- Acceptance tests: stolen SMS-only session, stale session, duplicate number, recycled number, concurrent change, revoked session, partial upstream failure, and recovery without old phone. No production enablement until these pass.


## 2026-12-06 staging browser evidence
- Independent email magic-link signup succeeded; existing member linked a real Korean mobile number and retained the same member ID after logout and phone-only sign-in.
- Existing-session sign-in conflict returned HTTP 409; link denial observed before test data cleanup (exact cause not isolated).
- Firebase throttling observed; avoid repeated real SMS requests.
- Isolated D1 cleanup verified one remaining email member and zero mappings before successful linking.
- Production remains disabled. Google linking, actual account UI regression, recovery/reassignment and deletion policy, privacy review and final security checks remain release gates.
- Remove PHONE_TEST_SIGNUP_EMAIL from staging after fixture creation.
