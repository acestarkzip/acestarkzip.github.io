# Administrator bootstrap

Run from cloudflare/member-auth with Wrangler authenticated to the existing Cloudflare account. Do not run database setup again.

1. Read only: `npx wrangler d1 execute sssrobotics-members --remote --command "SELECT id,name,email,emailVerified,role FROM user ORDER BY createdAt;"`
2. Identify the operator's existing verified Google account. Keep email and ID private. Confirm exactly one matching row.
3. Before production rollout, review PR checks, export a secure database backup, test migrations locally, and apply the member migrations using `npx wrangler d1 migrations apply sssrobotics-members --remote`.
4. Only after approval and successful checks, replace VERIFIED_MEMBER_ID with the exact verified ID: `npx wrangler d1 execute sssrobotics-members --remote --command "UPDATE user SET role='admin' WHERE id='VERIFIED_MEMBER_ID' AND emailVerified=1 AND role='member';"`
5. Verify exactly one changed row and the expected role. Never grant privileges by name or to all users.
6. Keep MEMBER_SELF_DELETE_ENABLED unset until deletion tests and retention policy are approved.
7. Configure Cloudflare Access for the admin page and admin API paths; server-side JWT signature, issuer, audience, expiry and identity checks must be implemented and tested before claiming dual protection. Existing analytics Access settings remain separate.
8. Verify guest and member denial, admin access, moderation and audit persistence before rollout. Do not deploy the draft PR until these gates are satisfied.
