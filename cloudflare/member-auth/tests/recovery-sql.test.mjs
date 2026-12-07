import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {completeRecoveryEmail} from "../phone-recovery-complete.js";
import {hashRecoveryToken} from "../phone-recovery-token.js";
for(const valid of [true,false]){
 test("recovery SQL "+(valid?"revokes sessions":"preserves sessions on invalid token"),async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec("PRAGMA foreign_keys=ON; CREATE TABLE user(id TEXT PRIMARY KEY,email TEXT UNIQUE,role TEXT,emailVerified INTEGER,updatedAt INTEGER); CREATE TABLE session(id TEXT PRIMARY KEY,userId TEXT);");
 for(const file of ["firebase-phone-identities.sql","phone-recovery-challenges.sql"])db.exec(readFileSync(new URL("../migrations/"+file,import.meta.url),"utf8"));
 db.exec("INSERT INTO user VALUES ('u','phone-test@users.invalid','user',0,0); INSERT INTO member_phone_identities(firebase_uid,user_id,phone_number) VALUES ('f','u','+821012345678'); INSERT INTO session VALUES ('s','u'),('s2','u'),('other','v');");
 const token="a".repeat(64),now=Date.now();
 db.prepare("INSERT INTO member_phone_recovery_challenges VALUES (?,?,?,?,?)").run("u","test@example.com",await hashRecoveryToken(token),now,now+600000);
 const env={DB:{prepare(sql){return {bind(...args){return {sql,args}}}},async batch(stmts){db.exec("BEGIN");try{const out=stmts.map(({sql,args})=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}}));db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}}};
 const call=()=>completeRecoveryEmail({env,session:{user:{id:"u"},session:{createdAt:new Date(now)}},token:valid?token:"b".repeat(64)});
 if(valid)assert.deepEqual(await call(),{verified:true});else await assert.rejects(call);
 assert.equal(db.prepare("SELECT count(*) n FROM session WHERE userId='u'").get().n,valid?0:2);
 assert.equal(db.prepare("SELECT count(*) n FROM session WHERE userId='v'").get().n,1);
 assert.equal(db.prepare("SELECT emailVerified FROM user WHERE id='u'").get().emailVerified,valid?1:0);
 db.close();
 });
}
