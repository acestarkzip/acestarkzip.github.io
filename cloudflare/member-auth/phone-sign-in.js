import { verifyFirebasePhone } from "./firebase-phone.js";

// Internal only; no session issuance until Better Auth integration is tested.
export async function resolvePhoneSignIn({env,idToken,verify=verifyFirebasePhone}) {
  const identity = await verify(idToken,env);
  const row = await env.DB.prepare(
    "SELECT u.id, u.role FROM member_phone_identities p JOIN user u ON u.id=p.user_id WHERE p.firebase_uid=? AND p.phone_number=?"
  ).bind(identity.uid,identity.phoneNumber).first();
  if (!row) return {status:"registration_required"};
  if (!["user","member"].includes(String(row.role).toLowerCase())) throw new Error("phone_sign_in_not_allowed");
  return {status:"linked",userId:row.id};
}
