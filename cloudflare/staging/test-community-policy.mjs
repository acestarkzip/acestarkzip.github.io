import {test} from "node:test";
import assert from "node:assert/strict";
import {communityRoute} from "./community-policy.js";
const p="/api/community/posts/12345678-1234-1234-1234-123456789abc";
test("only supported community routes",()=>{for(const [path,method] of [["/api/community/posts","POST"],[p,"GET"],[p+"/comments","POST"],[p+"/like","PUT"],[p+"/like","DELETE"],["/api/community/bookmarks","DELETE"],["/api/members/activity","GET"]])assert.ok(communityRoute(path,method));});
test("admin and unsupported mutations remain closed",()=>{for(const [path,method] of [[p,"DELETE"],[p,"PATCH"],[p+"/comments","DELETE"],["/api/members/admin-role","PATCH"],["/api/support/inquiries","POST"],["/api/community/posts/invalid","GET"],[p+"/like","POST"]])assert.ok(!communityRoute(path,method));});
