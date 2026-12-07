import test from "node:test";
import assert from "node:assert/strict";
import { linkPhoneAccount } from "../phone-account-link.js";
import { resolvePhoneSignIn } from "../phone-sign-in.js";

const id = { uid:"firebase-user-1", phoneNumber:"+821000000000" };
const verify = async () => id;
const freshSession = () => ({ user:{id:"user-1"}, session:{createdAt:new Date()} });

function db({ role="user", mappedUser=null, allowInsert=true, emailVerified=true }={}) {
  let mapping=mappedUser;
  return {
    async batch(statements) { return Promise.all(statements.map(s => s.run())); },
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async run() {
              if (sql.startsWith("INSERT INTO member_phone_identities") && allowInsert && emailVerified && role!=="admin" && !mapping) {
                mapping={firebase_uid:params[0], user_id:params[2],phone_number:params[1]};
              }
              return {success:true};
            },
            async first() {
              if (sql.includes("JOIN user u")) return mapping ? {id:mapping.user_id,role}:null;
              if (sql.includes("WHERE user_id=?") && mapping?.user_id !== params[0]) return null;
              return mapping;
            }
          };
        }
      };
    }
  };
}

test("fresh verified user can link a free phone number",async()=>{
  const result=await linkPhoneAccount({env:{DB:db()},session:freshSession(),idToken:"token",verify});
  assert.deepEqual(result,{linked:true});
});
test("stale session cannot link a phone number",async()=>{
  const session=freshSession();session.session.createdAt=new Date(Date.now()-301000);
  await assert.rejects(linkPhoneAccount({env:{DB:db()},session,idToken:"token",verify}),/recent_login_required/);
});
test("anonymous request cannot link a phone number",async()=>{
  await assert.rejects(linkPhoneAccount({env:{DB:db()},session:null,idToken:"token",verify}),/authentication_required/);
});
test("linked phone cannot silently switch accounts",async()=>{
  const taken={firebase_uid:id.uid, user_id:"other-user",phone_number:id.phoneNumber};
  await assert.rejects(linkPhoneAccount({env:{DB:db({mappedUser:taken})},session:freshSession(),idToken:"token",verify}),/phone_link_conflict_or_protected/);
});
test("unlinked phone requires separate registration",async()=>{
  assert.deepEqual(await resolvePhoneSignIn({env:{DB:db()},idToken:"token",verify}),{status:"registration_required"});
});
test("linked regular member resolves to existing ID",async()=>{
  const mappedUser={firebase_uid:id.uid,user_id:"user-1",phone_number:id.phoneNumber};
  assert.deepEqual(await resolvePhoneSignIn({env:{DB:db({mappedUser})},idToken:"token",verify}),{status:"linked",userId:"user-1"});
});
test("admin accounts remain blocked from phone sign-in",async()=>{
  const mappedUser={firebase_uid:id.uid,user_id:"admin-1",phone_number:id.phoneNumber};
  await assert.rejects(resolvePhoneSignIn({env:{DB:db({mappedUser,role:"admin"})},idToken:"token",verify}),/phone_sign_in_not_allowed/);
});

test("privileged session cannot link a phone number",async()=>{
  const session=freshSession();session.user.role="administrator";
  await assert.rejects(linkPhoneAccount({env:{DB:db()},session,idToken:"token",verify}),/phone_link_conflict_or_protected/);
});

test("unverified email member cannot link phone",async()=>{await assert.rejects(linkPhoneAccount({env:{DB:db({emailVerified:false})},session:freshSession(),idToken:"token",verify}),/phone_link_conflict_or_protected/);});
