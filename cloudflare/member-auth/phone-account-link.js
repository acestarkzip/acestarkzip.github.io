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
  await env.DB.prepare(
    "INSERT INTO member_phone_identities (firebase_uid,user_id,phone_number) SELECT ?,id,? FROM user WHERE id=? AND lower(role) IN ('user','member') ON CONFLICT DO NOTHING"
  ).bind(identity.uid, identity.phoneNumber, id).run();
  const row = await env.DB.prepare(
    "SELECT firebase_uid,user_id,phone_number FROM member_phone_identities WHERE user_id=?"
  ).bind(id).first();
  if (!row || row.firebase_uid !== identity.uid || row.phone_number !== identity.phoneNumber) throw new Error("phone_link_conflict_or_protected");
  return {linked:true};
}
