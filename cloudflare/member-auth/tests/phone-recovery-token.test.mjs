import test from "node:test";
import assert from "node:assert/strict";
import { createRecoveryChallenge, hashRecoveryToken, RECOVERY_TTL_MS } from "../phone-recovery-token.js";
test("challenge uses random 256-bit token and ten-minute expiry", async () => {
  const a = await createRecoveryChallenge(1000);
  const b = await createRecoveryChallenge(1000);
  assert.match(a.token, /^[a-f0-9]{64}$/);
  assert.notEqual(a.token,b.token);
  assert.notEqual(a.token,a.tokenHash);
  assert.equal(a.tokenHash,await hashRecoveryToken(a.token));
  assert.equal(a.expiresAt,1000+RECOVERY_TTL_MS);
});
test("invalid token formats are rejected", async () => {
  for (const token of [null,"","abc","g".repeat(64),"a".repeat(65)]) await assert.rejects(hashRecoveryToken(token),/invalid_recovery_token/);
});
