# Staging backend: phase 2A

This is a staging-only change. Never merge the whole staging branch into main.

Use the new empty D1 database named sssrobotics-staging-members. Do not import actual member data, use a production database ID, or reuse the existing phone-test database.

- Generate the private auth Wrangler configuration using prepare_backend.py with the newly created D1 ID. The generator rejects known production/phone-test IDs.
- Initialize staging_environment using identity.sql only after confirming the D1 name and ID from Wrangler.
- Create unique staging-only BETTER_AUTH_SECRET and temporary MEMBER_SETUP_TOKEN. Do not copy any production secrets.
- The backend has no public route or workers.dev/preview URLs. The gateway's existing Access JWT validation runs before a service-binding request is forwarded.
- First validate the backend with a dry run, then deploy it and bind it via wrangler.full.toml. The UI-only wrangler.remote.toml remains available as the rollback configuration (supply POLICY_AUD when deploying it).
- Call POST /api/members/setup-database using an authenticated same-origin request and the temporary setup token. Remove the setup secret immediately after successful setup.
- Read-only phase: config, session lookup, community feed, support capability. All mutations except setup are blocked. No real email or Google login is enabled. No analytics DB is bound.
- Next phase: synthetic test accounts and isolated mock email; do not use real accounts or contact details.

member-api.js is a staging adaptation of the existing production source snapshot, not a production replacement. Future production changes require a reviewed staging refresh before parity tests.
