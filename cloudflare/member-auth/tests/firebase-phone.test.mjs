import test from "node:test";
import assert from "node:assert/strict";
import { verifyFirebasePhone } from "../firebase-phone.js";
import { resolvePhoneSignIn } from "../phone-sign-in.js";
const now=Math.floor(Date.now()/1000);
const claims={aud:"sssrobotics-auth",iss:"https://securetoken.google.com/sssrobotics-auth",sub:"test-uid",exp:now+3600,auth_time:now,phone_number:"+821000000000",firebase:{sign_in_provider:"phone"}};
const token=(overrides={})=>"e30."+Buffer.from(JSON.stringify({...claims,...overrides})).toString("base64url")+".signature";
const env={FIREBASE_WEB_API_KEY:"test"};
const lookup=async()=>Response.json({users:[{localId:"test-uid",phoneNumber:claims.phone_number}]});
test("accepts matching remotely validated identity",async()=>assert.deepEqual(await verifyFirebasePhone(token(),env,lookup),{uid:"test-uid",phoneNumber:claims.phone_number}));
for(const [name,overrides] of Object.entries({wrongProject:{aud:"other"},expired:{exp:now-1},stale:{auth_time:now-301},wrongProvider:{firebase:{sign_in_provider:"password"}},wrongPhone:{phone_number:"+821011111111"}})){
 test("rejects "+name,async()=>assert.rejects(verifyFirebasePhone(token(overrides),env,lookup)));
}
test("rejects failed remote validation",async()=>assert.rejects(verifyFirebasePhone(token(),env,async()=>new Response("",{status:401}))));
for(const role of ["admin","administrator"]){
 test("blocks "+role,async()=>assert.rejects(resolvePhoneSignIn({env:{DB:{prepare:()=>({bind:()=>({first:async()=>({id:"u",role})})})}},idToken:"test",verify:async()=>({uid:"test-uid",phoneNumber:claims.phone_number})})));
}

test("uses manual redirects to avoid forwarding the Firebase ID token", async () => {
  let redirectMode;
  const fakeFetch = async (_url, options) => {
    redirectMode = options.redirect;
    return new Response(null, {status: 302, headers: {Location: "https://example.invalid"}});
  };
  await assert.rejects(verifyFirebasePhone(token(), env, fakeFetch), /firebase_redirect_rejected/);
  assert.equal(redirectMode, "manual");
});
test("classifies upstream network errors without revealing token", async () => {
  await assert.rejects(verifyFirebasePhone(token(), env, async () => {throw new TypeError("network disconnected")}), /firebase_network_error/);
});
