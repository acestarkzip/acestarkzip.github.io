import { createAuthEndpoint, APIError, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { verifyFirebasePhone } from "./firebase-phone.js";
import { linkPhoneAccount } from "./phone-account-link.js";

import { requestRecoveryEmail } from "./phone-recovery-request.js";
import { completeRecoveryEmail } from "./phone-recovery-complete.js";

const ALLOWED_ORIGINS = new Set(["https://www.sssrobotics.com", "https://sssrobotics.com"]);
const failure = (code, status = "BAD_REQUEST") => { throw new APIError(status, { message: code }); };

async function requirePhoneIdentity(ctx, env) {
  const token = ctx.body?.idToken;
  if (typeof token !== "string" || token.length > 8192) failure("invalid_token");
  try { return await verifyFirebasePhone(token, env); }
  catch (error) {
    const known = new Set(["invalid_token","firebase_not_configured","firebase_verification_failed","invalid_claims","invalid_phone_identity","firebase_network_error","firebase_response_error","firebase_redirect_rejected"]);
    const reason = known.has(error?.message) ? error.message : "unexpected_verification_error";
    failure(env.PHONE_TEST_ORIGIN ? "phone_verification_failed:" + reason : "phone_verification_failed", "UNAUTHORIZED");
  }
}

function requireOrigin(ctx, env) {
  if (!(env.PHONE_TEST_ORIGIN ? ctx.headers?.get("origin") === env.PHONE_TEST_ORIGIN : ALLOWED_ORIGINS.has(ctx.headers?.get("origin")))) failure("origin_not_allowed", "FORBIDDEN");
}

async function syntheticEmail(uid) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(uid));
  const hex = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("");
  return "phone-" + hex + "@users.invalid";
}

async function mappedUser(ctx, env, identity) {
  const row = await env.DB.prepare(
    "SELECT user_id FROM member_phone_identities WHERE firebase_uid=? AND phone_number=?"
  ).bind(identity.uid, identity.phoneNumber).first();
  if (!row) return null;
  const user = await ctx.context.internalAdapter.findUserById(row.user_id);
  if (!user || !["user", "member"].includes(String(user.role ?? "user").toLowerCase())) {
    failure("phone_login_unavailable", "FORBIDDEN");
  }
  return user;
}

async function registerPhoneUser(ctx, env, identity, name) {
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
    failure("invalid_name");
  }
  const existingPhone = await env.DB.prepare(
    "SELECT user_id FROM member_phone_identities WHERE phone_number=? OR firebase_uid=? LIMIT 1"
  ).bind(identity.phoneNumber, identity.uid).first();
  if (existingPhone) failure("phone_identity_already_linked", "CONFLICT");

  // Domain .invalid is reserved and cannot receive password reset or magic-link mail.
  // A synthetic email must never be considered verified or used to link other accounts.
  const email = await syntheticEmail(identity.uid);
  // Never reuse a pre-existing synthetic email account: it might have been
  // registered through a different sign-in provider and must not be taken over.
  // Concurrent sign-ups for the same phone are retried as sign-in instead.
  if ((await ctx.context.internalAdapter.findUserByEmail(email))?.user) {
    failure("phone_identity_conflict", "CONFLICT");
  }
  // D1 batch is transactional: either both rows are inserted or neither is.
  // Explicitly populate the Better Auth user schema and its additional fields.
  const id = crypto.randomUUID();
  const now = Date.now();
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO "user" (id,name,email,emailVerified,createdAt,updatedAt,role,locale,bio,interests) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .bind(id,name.trim(),email,0,now,now,"user","ko","","[]"),
      env.DB.prepare("INSERT INTO member_phone_identities(firebase_uid,user_id,phone_number) VALUES (?,?,?)")
        .bind(identity.uid,id,identity.phoneNumber),
      env.DB.prepare("INSERT INTO member_phone_consents(user_id,policy_version) VALUES (?,?)")
        .bind(id,env.PHONE_TEST_ORIGIN ? "staging-test-v1" : "phone-registration-v1")
    ]);
  } catch {
    failure("phone_registration_failed", "CONFLICT");
  }
  const user = await ctx.context.internalAdapter.findUserById(id);
  if (!user || user.email !== email || String(user.role).toLowerCase() !== "user") {
    failure("phone_registration_failed", "CONFLICT");
  }
  return user;
}

/**
 * Opt-in Better Auth server plugin. Never enable in production until staging E2E
 * validation, migration deployment, SMS quota checks and consent/UI review.
 */
export function firebasePhonePlugin(env, deliverRecovery) {
  return {
    id: "sss-firebase-phone",
    endpoints: {
      phoneSignIn: createAuthEndpoint("/sss-phone/sign-in", {
        method: "POST", requireHeaders: true
      }, async ctx => {
        requireOrigin(ctx, env);
        const identity = await requirePhoneIdentity(ctx, env);
        let user = await mappedUser(ctx, env, identity);
        const current = await getSessionFromCtx(ctx);
        if (current?.user && (!user || current.user.id !== user.id)) {
          failure("sign_out_or_link_phone_first", "CONFLICT");
        }
        let newUser = false;
        if (!user) {
          if (ctx.body?.register !== true) {
            return ctx.json({ status: "registration_required" });
          }
          if (ctx.body?.consent !== true) failure("consent_required");
          user = await registerPhoneUser(ctx, env, identity, ctx.body?.name);
          newUser = true;
        }
        const session = await ctx.context.internalAdapter.createSession(user.id);
        if (!session) failure("session_creation_failed", "INTERNAL_SERVER_ERROR");
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ status: "authenticated", newUser, user: { id: user.id, name: user.name } });
      }),
      phoneStatus: createAuthEndpoint("/sss-phone/status", {
        method: "POST", requireHeaders: true
      }, async ctx => {
        requireOrigin(ctx, env);
        const current = await getSessionFromCtx(ctx);
        if (!current?.user) failure("authentication_required", "UNAUTHORIZED");
        const row = await env.DB.prepare(
          "SELECT p.phone_number,u.role,u.email,u.emailVerified FROM user u LEFT JOIN member_phone_identities p ON p.user_id=u.id WHERE u.id=?"
        ).bind(current.user.id).first();
        if (!row) failure("authentication_required", "UNAUTHORIZED");
        const linked = Boolean(row.phone_number);
        const maskedPhone = linked ? "010-****-" + row.phone_number.slice(-4) : null;
        return ctx.json({ linked, maskedPhone, canRecover: linked && env.PHONE_RECOVERY_ENABLED === "true" && Boolean(env.PHONE_TEST_ORIGIN) && typeof deliverRecovery === "function" && ["user","member"].includes(String(row.role).toLowerCase()) && /^phone-[a-f0-9]{64}@users\.invalid$/.test(row.email || "") && !row.emailVerified, canLink: !linked && Boolean(row.emailVerified) && env.PHONE_LINK_ENABLED === "true" && ["user","member"].includes(String(row.role).toLowerCase()) });
      }),
      recoveryRequest: createAuthEndpoint("/sss-phone/recovery/request", {
        method: "POST", requireHeaders: true
      }, async ctx => {
        requireOrigin(ctx, env);
        if (env.PHONE_RECOVERY_ENABLED !== "true" || !env.PHONE_TEST_ORIGIN || typeof deliverRecovery !== "function") failure("recovery_unavailable","FORBIDDEN");
        const current = await getSessionFromCtx(ctx);
        if (!current?.user) failure("authentication_required","UNAUTHORIZED");
        try {
          return ctx.json(await requestRecoveryEmail({env,session:current,email:ctx.body?.email,deliver:deliverRecovery}));
        } catch { failure("recovery_request_failed"); }
      }),
      recoveryComplete: createAuthEndpoint("/sss-phone/recovery/complete", {
        method: "POST", requireHeaders: true
      }, async ctx => {
        requireOrigin(ctx, env);
        if (env.PHONE_RECOVERY_ENABLED !== "true" || !env.PHONE_TEST_ORIGIN || typeof deliverRecovery !== "function") failure("recovery_unavailable","FORBIDDEN");
        const current = await getSessionFromCtx(ctx);
        if (!current?.user) failure("authentication_required","UNAUTHORIZED");
        try {
          return ctx.json(await completeRecoveryEmail({env,session:current,token:ctx.body?.token}));
        } catch { failure("recovery_verification_failed"); }
      }),
      phoneLink: createAuthEndpoint("/sss-phone/link", {
        method: "POST", requireHeaders: true
      }, async ctx => {
        requireOrigin(ctx, env);
        // Linking existing accounts is a separate release gate; never enable implicitly.
        if (env.PHONE_LINK_ENABLED !== "true") failure("phone_link_unavailable", "FORBIDDEN");
        const current = await getSessionFromCtx(ctx);
        if (!current?.user) failure("authentication_required", "UNAUTHORIZED");
        if (ctx.body?.consent !== true) failure("consent_required");
        const identity = await requirePhoneIdentity(ctx, env);
        try {
          await linkPhoneAccount({
            env, session: current, idToken: ctx.body.idToken,
            verify: async () => identity
          });
        } catch {
          failure("phone_link_denied", "CONFLICT");
        }
        return ctx.json({ linked: true });
      })
    },
    rateLimit: [
      { pathMatcher: path => path === "/sss-phone/recovery/request", window: 60, max: 2 },
      { pathMatcher: path => path === "/sss-phone/recovery/complete", window: 60, max: 5 },
      { pathMatcher: path => path === "/sss-phone/status", window: 60, max: 20 },
      { pathMatcher: path => path === "/sss-phone/sign-in", window: 60, max: 6 },
      { pathMatcher: path => path === "/sss-phone/link", window: 60, max: 4 }
    ]
  };
}
