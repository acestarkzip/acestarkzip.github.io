import { createRecoveryChallenge } from "./phone-recovery-token.js";

// Internal service. Caller must enforce origin, rate limits and recent authentication.
export async function requestRecoveryEmail({env,session,email,deliver}) {
  const id=session?.user?.id;
  const age=Date.now()-new Date(session?.session?.createdAt).getTime();
  if(!id||!Number.isFinite(age)||age<0||age>300000) throw Error("recent_login_required");
  if(typeof email!=="string") throw Error("invalid_email");
  email=email.trim().toLowerCase();
  if(email.length>254||! /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||email.endsWith(".invalid")) throw Error("invalid_email");
  const challenge=await createRecoveryChallenge();
  const result=await env.DB.prepare(
    "INSERT INTO member_phone_recovery_challenges(user_id,email,token_hash,created_at,expires_at) SELECT u.id,?,?,?,? FROM user u JOIN member_phone_identities p ON p.user_id=u.id WHERE u.id=? AND lower(u.role) IN ('user','member') AND u.email LIKE 'phone-%@users.invalid' AND NOT EXISTS (SELECT 1 FROM user WHERE lower(email)=?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,token_hash=excluded.token_hash,created_at=excluded.created_at,expires_at=excluded.expires_at WHERE member_phone_recovery_challenges.created_at<=excluded.created_at-60000"
  ).bind(email,challenge.tokenHash,challenge.createdAt,challenge.expiresAt,id,email).run();
  if(result.meta?.changes!==1) return {accepted:true};
  try {
    await deliver({email,token:challenge.token,expiresAt:challenge.expiresAt});
  } catch {
    await env.DB.prepare("DELETE FROM member_phone_recovery_challenges WHERE user_id=? AND token_hash=?").bind(id,challenge.tokenHash).run();
    throw Error("recovery_delivery_failed");
  }
  return {accepted:true};
}
