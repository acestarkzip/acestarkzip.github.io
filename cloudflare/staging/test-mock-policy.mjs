import {test} from "node:test";
import assert from "node:assert/strict";
import {mockPrefix,validMockEmail,checkVerificationLink} from "./mock-policy.js";
test("synthetic addresses scoped to Access identity",async()=>{
 const a=await mockPrefix("tester-a"),b=await mockPrefix("tester-b");
 assert.notEqual(a,b);
 assert.ok(validMockEmail(a+"-01@example.invalid",a));
 assert.ok(!validMockEmail(b+"-01@example.invalid",a));
 assert.ok(!validMockEmail("real@gmail.com",a));
 assert.ok(!validMockEmail(a+"-01@example.invalid.evil",a));
 assert.equal(await mockPrefix(null),null);
});
test("verification token must match owner mailbox and origin",()=>{
 const url=new URL("https://staging.sssrobotics.com/api/auth/verify-email?token=abc");
 assert.ok(checkVerificationLink(url,[{link:url.href}]));
 assert.ok(!checkVerificationLink(url,[{link:url.href.replace("abc","xyz")}]));
 assert.ok(!checkVerificationLink(url,[{link:url.href.replace("staging.","www.")}]));
});
