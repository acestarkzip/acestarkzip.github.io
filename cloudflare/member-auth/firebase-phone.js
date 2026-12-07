// Server-only verification; no account or session mutation.
const PROJECT = "sssrobotics-auth";
export async function verifyFirebasePhone(idToken, env, fetcher = (...args) => fetch(...args)) {
  if (typeof idToken !== "string" || idToken.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(idToken)) throw new Error("invalid_token");
  if (!env.FIREBASE_WEB_API_KEY) throw new Error("firebase_not_configured");
  // Identity Toolkit validates the ID token and returns the current account.
  // Never follow redirects with Firebase ID tokens; Workers at this compatibility
  // date reject redirect:"error" before the request, so inspect manual redirects.
  let response;
  try { response = await fetcher("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_WEB_API_KEY), {
    method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({idToken}), redirect:"manual"
  }); } catch { throw new Error("firebase_network_error"); }
  if (response.status >= 300 && response.status < 400) throw new Error("firebase_redirect_rejected");
  if (!response.ok) throw new Error("firebase_verification_failed");
  let data;
  try { data = await response.json(); } catch { throw new Error("firebase_response_error"); }
  const user = data.users?.length === 1 ? data.users[0] : null;
  // Claims are inspected only after successful remote token validation.
  let claims;
  try { const p = idToken.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"); claims = JSON.parse(atob(p)); } catch { throw new Error("invalid_claims"); }
  const now = Math.floor(Date.now()/1000);
  if (!user || user.disabled || claims.aud !== PROJECT || claims.iss !== "https://securetoken.google.com/"+PROJECT ||
      !claims.sub || claims.sub !== user.localId || claims.firebase?.sign_in_provider !== "phone" ||
      !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.auth_time) ||
      claims.auth_time > now || now-claims.auth_time > 300 ||
      !/^\+8210\d{8}$/.test(user.phoneNumber || "") || claims.phone_number !== user.phoneNumber) throw new Error("invalid_phone_identity");
  return {uid:user.localId, phoneNumber:user.phoneNumber};
}
