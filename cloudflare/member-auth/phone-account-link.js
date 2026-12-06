import { verifyFirebasePhone } from "./firebase-phone.js";

// Internal service only. Caller must supply a freshly authenticated Better Auth session.
export async function linkPhoneAccount({env, session, idToken, verify = verifyFirebasePhone}) {
  if (!session?.user?.id || !session?.session?.createdAt) throw new Error("authentication_required");
  const age = Date.now() - new Date(session.session.createdAt).getTime();
  if (!Number.isFinite(age) || age < 0 || age > 300000) throw new Error("recent_login_required");
  if (!["user", "member"].includes(String(session.user.role ?? "user").toLowerCase())) throw new Error("phone_link_conflict_or_protected");
  const id = session.user.id;
  const identity = await verify(idToken, env);
  // Atomic insert: uniqueness constraints prevent concurrent claims or replacement.
  await env.DB.batch([
    env.DB.prepare(
    "INSERT INTO member_phone_identities (firebase_uid,user_id,phone_number) SELECT ?,id,? FROM user WHERE id=? AND lower(role) IN ('user','member') AND emailVerified=1 ON CONFLICT DO NOTHING"
  ).bind(identity.uid, identity.phoneNumber, id),
    env.DB.prepare(
      "INSERT INTO member_phone_consents(user_id,policy_version) SELECT p.user_id,? FROM member_phone_identities p JOIN user u ON u.id=p.user_id WHERE p.user_id=? AND p.firebase_uid=? AND p.phone_number=? AND lower(u.role) IN ('user','member') AND u.emailVerified=1 ON CONFLICT(user_id) DO NOTHING"
    ).bind(env.PHONE_TEST_ORIGIN ? "staging-link-v1" : "phone-link-v1", id, identity.uid, identity.phoneNumber)
  ]);
  const row = await env.DB.prepare(
    "SELECT firebase_uid,user_id,phone_number FROM member_phone_identities WHERE user_id=?"
  ).bind(id).first();
  if (!row || row.firebase_uid !== identity.uid || row.phone_number !== identity.phoneNumber) throw new Error("phone_link_conflict_or_protected");
  return {linked:true};
}
