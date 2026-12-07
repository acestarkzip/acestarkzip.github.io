// Internal helpers; no public endpoint or account mutation.
export const RECOVERY_TTL_MS = 10 * 60 * 1000;
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
export async function hashRecoveryToken(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new Error("invalid_recovery_token");
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
}
export async function createRecoveryChallenge(now = Date.now()) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  return { token, tokenHash: await hashRecoveryToken(token), createdAt: now, expiresAt: now + RECOVERY_TTL_MS };
}
