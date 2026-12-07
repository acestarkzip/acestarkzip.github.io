import { hashRecoveryToken } from "./phone-recovery-token.js";

// Internal only: caller must enforce same-origin POST, rate limits and fresh session.
// Do not expose until Better Auth session/cache and verified-email login are tested.
export async function completeRecoveryEmail({env,session,token}) {
  const id=session?.user?.id;
  const now=Date.now();
  const age=now-new Date(session?.session?.createdAt).getTime();
  if(!id||!Number.isFinite(age)||age<0||age>300000) throw Error("recent_login_required");
  const hash=await hashRecoveryToken(token);
  const results=await env.DB.batch([
    env.DB.prepare("UPDATE user SET email=(SELECT email FROM member_phone_recovery_challenges WHERE user_id=? AND token_hash=? AND expires_at>?),emailVerified=1,updatedAt=? WHERE id=? AND lower(role) IN ('user','member') AND email LIKE 'phone-%@users.invalid' AND EXISTS (SELECT 1 FROM member_phone_identities WHERE user_id=?) AND EXISTS (SELECT 1 FROM member_phone_recovery_challenges c WHERE c.user_id=? AND c.token_hash=? AND c.expires_at>? AND NOT EXISTS (SELECT 1 FROM user other WHERE lower(other.email)=c.email AND other.id<>?))").bind(id,hash,now,now,id,id,id,hash,now,id),
    env.DB.prepare("DELETE FROM session WHERE userId=? AND changes()=1").bind(id),
    env.DB.prepare("DELETE FROM member_phone_recovery_challenges WHERE user_id=? AND token_hash=?").bind(id,hash)
  ]);
  if(results[0]?.meta?.changes!==1) throw Error("recovery_verification_failed");
  return {verified:true};
}
